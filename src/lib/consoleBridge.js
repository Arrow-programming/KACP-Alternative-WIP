/**
 * Console forwarding for the sandboxed preview. `consoleBridgeScript` is injected into the preview page; it sends output to the editor and runs typed commands inside the sandbox.
 * @module lib/consoleBridge
 */
// Runs inside the sandboxed preview and forwards console output to the editor.
export const consoleBridgeScript = `<script>
(() => {
  if (parent === window) return;
  const later = window.setTimeout.bind(window);
  let queue = [];
  let scheduled = false;
  const show = value => {
    try {
      if (value instanceof Error) return value.name + ': ' + value.message;
      if (typeof value === 'function') return Function.prototype.toString.call(value);
      if (value instanceof Map) return 'Map(' + value.size + ') ' + show(Array.from(value));
      if (value instanceof Set) return 'Set(' + value.size + ') ' + show(Array.from(value));
      if (value instanceof Element) return value.outerHTML.slice(0, 300);
      if (value !== null && typeof value === 'object') {
        // Shorten long lists first, so logging a big array stays cheap.
        const short = (key, item) => Array.isArray(item) && item.length > 100 ? item.slice(0, 100).concat('…') : item;
        return JSON.stringify(value, short) ?? String(value);
      }
      return String(value);
    } catch { return '[unprintable value]'; }
  };
  let indent = '';
  // Handles %s, %d, %i, %f and %o, like the browser console.
  const format = args => {
    const rest = Array.from(args);
    if (typeof rest[0] !== 'string' || !rest[0].includes('%')) return rest.map(show).join(' ');
    let used = 1;
    const first = rest[0].replace(/%([sdifo%])/g, (match, kind) => {
      if (kind === '%') return '%';
      if (used >= rest.length) return match;
      const value = rest[used++];
      if (kind === 'd' || kind === 'i') return String(parseInt(value, 10));
      return kind === 'f' ? String(Number(value)) : show(value);
    });
    return [first, ...rest.slice(used).map(show)].join(' ');
  };
  const add = (level, args, line) => {
    // Past 100 messages per tenth of a second, skip the work of formatting them.
    if (queue.length > 100) return;
    if (queue.length === 100) { queue.push({ level: 'warn', text: 'Too many messages; some were skipped.' }); return; }
    queue.push({ level, text: (indent + format(args)).slice(0, 8000), line });
    if (scheduled) return;
    scheduled = true;
    later(() => {
      scheduled = false;
      parent.postMessage({ type: 'kacl:console', entries: queue.splice(0) }, '*');
    }, 100);
  };
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    const original = console[level].bind(console);
    console[level] = (...args) => { original(...args); add(level, args); };
  }
  const counts = new Map();
  const timers = new Map();
  const table = data => {
    if (data === null || typeof data !== 'object') return add('log', [data]);
    const rows = Object.entries(data).slice(0, 50);
    const columns = [...new Set(rows.flatMap(([, row]) => (row && typeof row === 'object' ? Object.keys(row) : ['value'])))];
    const cells = [['(index)', ...columns], ...rows.map(([key, row]) => [key,
      ...columns.map(column => {
        if (row && typeof row === 'object') return column in row ? show(row[column]) : '';
        return column === 'value' ? show(row) : '';
      })])];
    const widths = cells[0].map((_, i) => Math.max(...cells.map(row => row[i].length)));
    add('log', [cells.map(row => row.map((cell, i) => cell.padEnd(widths[i])).join(' | ')).join('\\n')]);
  };
  const elapsed = label => (timers.has(label)
    ? label + ': ' + (performance.now() - timers.get(label)).toFixed(1) + ' ms'
    : 'Timer “' + label + '” does not exist');
  Object.assign(console, {
    table,
    dir: value => add('log', [value]),
    assert: (test, ...args) => { if (!test) add('error', ['Assertion failed:', ...args]); },
    count: (label = 'default') => { counts.set(label, (counts.get(label) || 0) + 1); add('log', [label + ': ' + counts.get(label)]); },
    countReset: (label = 'default') => { counts.delete(label); },
    time: (label = 'default') => { timers.set(label, performance.now()); },
    timeLog: (label = 'default') => add('log', [elapsed(label)]),
    timeEnd: (label = 'default') => { add('log', [elapsed(label)]); timers.delete(label); },
    group: (...args) => { if (args.length) add('log', args); indent += '  '; },
    groupEnd: () => { indent = indent.slice(2); },
    clear: () => { queue = []; parent.postMessage({ type: 'kacl:console', reset: true, entries: [] }, '*'); },
  });
  console.groupCollapsed = console.group;
  const basic = [
    'Basics:',
    '  console.log("score", 10)    print values (println also works)',
    '  console.warn("careful")     print a warning',
    '  console.error("broken")     print an error',
    '  Type a variable name to see its value, then press Enter.',
    '  help("advanced")            more tools',
  ].join('\\n');
  const advanced = [
    'Advanced:',
    '  console.table([{a: 1}, {a: 2}])            show data as a table',
    '  console.count("clicks")                    count how often a line runs',
    '  console.time("t"); console.timeEnd("t")    time some code',
    '  console.group("name"); console.groupEnd()  indent related messages',
    '  console.assert(x > 0, "x too small")       complain when a test fails',
    '  console.clear()                            empty the console',
    '  draw                                       read a function’s code',
    '  Shift+Enter adds a line. Up and Down bring back commands.',
  ].join('\\n');
  window.help = topic => add('info', [topic === 'advanced' ? advanced : basic]);
  // Commands typed in the editor run here, inside the sandbox, never on the site itself.
  window.addEventListener('message', event => {
    if (event.source !== parent || event.data?.type !== 'kacl:eval' || typeof event.data.code !== 'string') return;
    const code = event.data.code.trim() === 'help' ? 'help()' : event.data.code;
    add('input', ['> ' + code]);
    try {
      if (/^\\s*(let|const|class)\\b/.test(code)) {
        // A script tag keeps these names for later commands; eval would forget them.
        new Function(code); // syntax check, so mistakes are reported below
        const script = document.createElement('script');
        script.textContent = code;
        document.head.appendChild(script).remove();
        return;
      }
      const result = (0, eval)(code);
      add('result', ['← ' + (typeof result === 'string' ? JSON.stringify(result) : show(result))]);
    } catch (error) {
      add('repl-error', [error]);
    }
  });
  window.addEventListener('error', event => { if (event.message) add('error', [event.message], event.filename === 'about:srcdoc' ? event.lineno : undefined); });
  window.addEventListener('unhandledrejection', event => add('error', ['Unhandled rejection:', event.reason]));
  parent.postMessage({ type: 'kacl:console', reset: true, entries: [] }, '*');
  add('info', ['Welcome to the console! Type help() for the basics or help("advanced") for more.']);
  // Processing.js draws println on top of the canvas; send it here instead.
  const hookProcessing = () => {
    if (!window.Processing) return;
    window.Processing.logger = { log: message => console.log(message), clear: () => console.clear() };
    document.removeEventListener('load', hookProcessing, true);
  };
  document.addEventListener('load', hookProcessing, true);
})();
</script>`;

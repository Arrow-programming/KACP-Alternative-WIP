/**
 * Console, JSHint problems and the help tip.
 * @module components/CodeEditor/ConsolePanel
 */
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { getBuddyTip } from '../../lib/errorBuddy';

const MAX_LINES = 200;
// When the graphic is ready, import it and set it here.
const BUDDY_IMAGE = null;

/**
 * The ref exposes `push(entries, reset)`. Repeated lines are counted, and only the last 200 are kept.
 * JSHint runs 400 ms after `lintSource` changes; pass null to turn it off.
 * @param {Object} props `lintSource`, `onJump(line, column)` and `onCommand(code)`.
 * @function ConsolePanel
 * @memberof module:components/CodeEditor/ConsolePanel~
 */
const ConsolePanel = forwardRef(function ConsolePanel({ lintSource, onJump, onCommand }, ref) {
  const [command, setCommand] = useState('');
  const history = useRef({ items: [], index: 0 });
  const [tab, setTab] = useState('console');
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState([]);
  const [lint, setLint] = useState(null);
  const listRef = useRef(null);

  useImperativeHandle(ref, () => ({
    push(entries, reset) {
      setLines(current => {
        const next = reset ? [] : [...current];
        for (const entry of entries) {
          const last = next[next.length - 1];
          // Repeats (such as logging inside draw) collapse into one counted line.
          if (last?.level === entry.level && last.text === entry.text && last.line === entry.line) {
            next[next.length - 1] = { ...last, count: last.count + 1 };
          } else next.push({ ...entry, count: 1 });
        }
        return next.slice(-MAX_LINES);
      });
    },
  }), []);

  useLayoutEffect(() => {
    if (tab === 'console' && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [lines, tab, open]);

  // Ctrl+` opens and closes the panel, as in VS Code.
  useEffect(() => {
    const onKey = event => {
      if (!event.ctrlKey || event.code !== 'Backquote') return;
      event.preventDefault();
      setOpen(value => !value);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Runs even while closed, so the problem count in the bar stays current.
  useEffect(() => {
    if (lintSource === null) return undefined;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const module = await import('jshint/dist/jshint.js');
        const JSHINT = module.JSHINT ?? module.default.JSHINT;
        JSHINT(lintSource, {
          esversion: 11,
          module: /^\s*(import|export)\s/m.test(lintSource),
          browser: true,
          devel: true,
          sub: true,
          undef: false, // p5 and Processing.js define many globals
        });
        if (!cancelled) setLint({ errors: JSHINT.data().errors ?? [] });
      } catch {
        if (!cancelled) setLint({ failed: true });
      }
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lintSource]);

  const problems = useMemo(() => (lintSource === null ? [] : lint?.errors ?? []), [lint, lintSource]);
  let lintRows;
  if (lintSource === null) lintRows = <li>Open a .js file to check it.</li>;
  else if (!lint) lintRows = <li>Checking…</li>;
  else if (lint.failed) lintRows = <li>JSHint could not be loaded.</li>;
  else if (!problems.length) lintRows = <li>No problems found.</li>;
  else {
    lintRows = problems.map((error, index) => (
      <li key={index} className={error.code?.startsWith('E') ? 'is-error' : 'is-warn'}>
        <button type="button" title="Go to this line" onClick={() => onJump(error.line, error.character)}>
          {error.reason} <small>Ln {error.line}, Col {error.character}</small>
        </button>
      </li>
    ));
  }

  const total = level => lines.reduce((sum, line) => sum + (line.level === level ? line.count : 0), 0);
  const errors = total('error');
  const warnings = total('warn');

  // Only work out a new tip when the code or the first error changes, not on every log.
  const error = lines.find(line => line.level === 'error');
  const firstError = error?.text;
  const errorLine = error?.line;
  const tip = useMemo(
    () => getBuddyTip(problems, firstError ? [{ level: 'error', text: firstError, line: errorLine }] : [], lintSource ?? ''),
    [problems, firstError, errorLine, lintSource],
  );
  const face = BUDDY_IMAGE ? <img src={BUDDY_IMAGE} alt="" className="buddy-image" /> : null;

  /**
   * Enter runs the command; Up and Down browse earlier commands.
   * @param {Object} event
   * @function onCommandKey
   * @memberof module:components/CodeEditor/ConsolePanel~
   */
  function onCommandKey(event) {
    const past = history.current;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!command.trim()) return;
      past.items.push(command);
      past.index = past.items.length;
      onCommand(command);
      setCommand('');
    } else if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && !command.includes('\n')) {
      event.preventDefault();
      past.index = Math.min(Math.max(past.index + (event.key === 'ArrowUp' ? -1 : 1), 0), past.items.length);
      setCommand(past.items[past.index] ?? '');
    }
  }

  /**
   * Opens a tab, or closes the panel if that tab is already open.
   * @param {'console'|'lint'|'buddy'} id
   * @function toggle
   * @memberof module:components/CodeEditor/ConsolePanel~
   */
  function toggle(id) {
    setOpen(!(open && tab === id));
    setTab(id);
  }

  return (
    <section
      className="workspace-panel console-panel"
      aria-label="Console"
      onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}
    >
      <div className="console-bar">
        <button type="button" className="console-tab" aria-expanded={open && tab === 'console'} onClick={() => toggle('console')}>
          Console
          {errors > 0 && <span className="console-badge is-error" title="Errors">✕ {errors}</span>}
          {warnings > 0 && <span className="console-badge is-warn" title="Warnings">⚠ {warnings}</span>}
        </button>
        <button type="button" className="console-tab" aria-expanded={open && tab === 'lint'} onClick={() => toggle('lint')}>
          Problems
          {problems.length > 0 && <span className="console-badge">{problems.length}</span>}
        </button>
        {tip && (
          <button type="button" className="console-tab buddy-button" aria-expanded={open && tab === 'buddy'} onClick={() => toggle('buddy')}>
            {face}Need help?
          </button>
        )}
        {open && (
          <span className="console-actions">
            {tab === 'console' && <button type="button" className="console-tab" onClick={() => setLines([])}>Clear</button>}
            <button type="button" className="console-tab" aria-label="Close panel" title="Close (Esc)" onClick={() => setOpen(false)}>×</button>
          </span>
        )}
      </div>
      {open && tab === 'buddy' && (
        <div className="buddy-card" role="status">
          {face && <div className="buddy-face">{face}</div>}
          <div>
            <p>{tip ? tip.message : 'Everything looks good now.'}</p>
            {tip?.detail && <small>{tip.detail}</small>}
            {tip?.line && <button type="button" className="console-tab" onClick={() => onJump(tip.line, tip.column)}>Show me line {tip.line}</button>}
          </div>
        </div>
      )}
      {open && tab !== 'buddy' && (
        <ul ref={listRef} className="console-lines">
          {tab === 'lint' ? lintRows : lines.length === 0 ? <li>Nothing logged yet.</li> : lines.map((line, index) => (
            <li key={index} className={`is-${line.level}`}>
              {line.line && <small>Ln {line.line} </small>}
              {line.count > 1 && <span className="console-badge">{line.count}</span>} {line.text}
            </li>
          ))}
        </ul>
      )}
      {open && tab === 'console' && (
        <textarea
          className="console-input"
          aria-label="Console command"
          placeholder="> Type JavaScript and press Enter"
          rows={command.split('\n').length}
          spellCheck={false}
          autoCapitalize="off"
          value={command}
          onChange={event => setCommand(event.target.value)}
          onKeyDown={onCommandKey}
        />
      )}
    </section>
  );
});

export default ConsolePanel;

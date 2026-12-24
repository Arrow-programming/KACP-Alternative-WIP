import { parse } from 'espree';

const drawingCalls = new Set([
  'background', 'fill', 'stroke', 'strokeWeight', 'ellipse', 'circle', 'rect',
  'square', 'line', 'point', 'triangle', 'quad', 'arc', 'textSize', 'textLeading',
  'translate', 'rotate', 'scale', 'bezier', 'vertex', 'curveVertex', 'bezierVertex',
]);

export function prepareLiveValues(source) {
  try {
    const tree = parse(source, { ecmaVersion: 'latest', sourceType: 'script', range: true });
    let name = '__cloverLiveValues';
    while (source.includes(name)) name += '_';
    const slots = [];
    const replayCalls = new Set([...drawingCalls, 'noStroke', 'noFill', 'smooth']);
    const replayStatements = tree.body.filter(statement => {
      const call = statement.type === 'ExpressionStatement' ? statement.expression : null;
      return call?.type === 'CallExpression' && call.callee.type === 'Identifier'
        && replayCalls.has(call.callee.name)
        && !['translate', 'rotate', 'scale'].includes(call.callee.name)
        && call.arguments.every(arg => arg.type === 'Literal'
          || (arg.type === 'UnaryExpression' && ['-', '+'].includes(arg.operator) && arg.argument.type === 'Literal'));
    });
    const replayNodes = new Set(replayStatements.map(statement => statement.expression));
    let dynamic = false;
    function visit(node, inFunction = false) {
      if (!node || typeof node !== 'object' || !node.type) return;
      if (node.type === 'WithStatement' || (node.type === 'CallExpression' && node.callee.name === 'eval')) dynamic = true;
      const nested = inFunction || /Function/.test(node.type);
      if ((inFunction || replayNodes.has(node)) && node.type === 'CallExpression' && node.callee.type === 'Identifier' && drawingCalls.has(node.callee.name)) {
        for (const arg of node.arguments) {
          const literal = arg.type === 'UnaryExpression' && ['-', '+'].includes(arg.operator) ? arg.argument : arg;
          if (literal.type !== 'Literal' || typeof literal.value !== 'number') continue;
          const value = Number(source.slice(arg.start, arg.end).replace(/\s/g, ''));
          if (Number.isFinite(value)) slots.push({ from: arg.start, to: arg.end, value, replay: replayNodes.has(node) });
        }
      }
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(child => visit(child, nested));
        else if (value && typeof value === 'object') visit(value, nested);
      }
    }
    visit(tree);
    if (dynamic || !slots.length) return null;
    slots.sort((a, b) => a.from - b.from);
    let instrumented = '', offset = 0;
    const parts = [];
    slots.forEach((slot, index) => {
      const part = source.slice(offset, slot.from);
      parts.push(part);
      instrumented += part + `${name}[${index}]`;
      offset = slot.to;
    });
    instrumented += source.slice(offset);
    parts.push(source.slice(offset));
    if (slots.some(slot => slot.replay)) {
      const replay = replayStatements.map(statement => {
        let text = source.slice(statement.start, statement.end);
        for (let index = slots.length - 1; index >= 0; index--) {
          const slot = slots[index];
          if (slot.from < statement.start || slot.to > statement.end) continue;
          text = text.slice(0, slot.from - statement.start) + `${name}[${index}]` + text.slice(slot.to - statement.start);
        }
        return text;
      }).join('\n');
      instrumented += `\nwindow[${JSON.stringify(name + 'Replay')}] = function() {\n${replay}\n};`;
    }
    return { source: instrumented, name, parts, values: slots.map(slot => slot.value), replaySlots: slots.map(slot => slot.replay) };
  } catch {
    return null;
  }
}

// match only existing numeric slots; all surrounding code must stay identical
export function matchLiveValues(plan, source) {
  if (!plan?.parts) return null;
  const number = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
  const values = [];
  let offset = 0;
  for (let index = 0; index < plan.parts.length; index++) {
    const part = plan.parts[index];
    if (!source.startsWith(part, offset)) return null;
    offset += part.length;
    if (index === plan.parts.length - 1) break;
    number.lastIndex = offset;
    const match = number.exec(source);
    if (!match || !Number.isFinite(Number(match[0]))) return null;
    values.push(Number(match[0]));
    offset = number.lastIndex;
  }
  return offset === source.length ? { ...plan, values } : null;
}

export function liveValuesScript(plan) {
  if (!plan) return '';
  return `<script>(() => {
    const name = ${JSON.stringify(plan.name)};
    const values = window[name] = ${JSON.stringify(plan.values)};
    window.addEventListener('message', event => {
      if (event.source !== parent || event.data?.type !== 'clover:live-values' || event.data.name !== name) return;
      const next = event.data.values;
      if (!Array.isArray(next) || next.length !== values.length || !next.every(value => typeof value === 'number' && Number.isFinite(value))) return;
      const replaySlots = ${JSON.stringify(plan.replaySlots ?? [])};
      const replay = next.some((value, index) => replaySlots[index] && value !== values[index]);
      next.forEach((value, index) => { values[index] = value; });
      if (replay && typeof window[name + 'Replay'] === 'function') window[name + 'Replay']();
      parent.postMessage({ type: 'clover:live-values-applied', requestId: event.data.requestId }, '*');
    });
  })();</script>`;
}
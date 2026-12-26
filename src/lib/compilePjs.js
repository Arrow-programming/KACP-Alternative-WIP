/**
 * Processing.js sketch compiler.
 * @module lib/compilePjs
 */
import { parse } from 'espree';
import { analyze } from 'eslint-scope';

const callbacks = [
  'draw', 'mouseClicked', 'mousePressed', 'mouseReleased', 'mouseMoved',
  'mouseDragged', 'mouseOver', 'mouseOut', 'mouseScrolled', 'keyPressed',
  'keyReleased', 'keyTyped', 'touchStart', 'touchEnd', 'touchMove', 'touchCancel',
];

/**
 * Rewrites a Processing.js (PJS) sketch into the source of a function
 * `(processing, globals)`. Each undeclared name is looked up on the Processing
 * instance if it exists there, otherwise on `globals`. Event handlers declared by
 * the sketch (draw, mousePressed, ...) are attached to the instance.
 *
 * @param {string} source The user's sketch code.
 * @returns {string|null} Function source, or null if the sketch uses `eval` or
 *   `with`, or cannot be parsed. On null the caller keeps the original executor.
 */
export function compilePjs(source) {
  const prefix = '(function() {\n';
  try {
    const tree = parse(`${prefix}${source}\n})`, { ecmaVersion: 2022, range: true });
    const parents = new Map();
    const identifiers = new Set();
    let dynamic = false;
    function visit(node, parent) {
      if (!node || typeof node !== 'object' || !node.type) return;
      parents.set(node, parent);
      if (node.type === 'Identifier') identifiers.add(node.name);
      if (node.type === 'WithStatement'
        || (node.type === 'CallExpression' && node.callee.name === 'eval')) dynamic = true;
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(child => visit(child, node));
        else if (value && typeof value === 'object') visit(value, node);
      }
    }
    visit(tree, null);
    if (dynamic) return null;

    const scopes = analyze(tree, { ecmaVersion: 2022, sourceType: 'script' });
    let name = '__clover';
    while ([...identifiers].some(identifier => identifier.startsWith(name))) name += '_';
    const processing = `${name}Processing`;
    const globals = `${name}Globals`;
    const owners = new Map();
    const edits = new Map();
    for (const reference of scopes.globalScope.through) {
      const id = reference.identifier;
      if (!owners.has(id.name)) owners.set(id.name, `${name}Owner${owners.size}`);
      let replacement = `${owners.get(id.name)}.${id.name}`;
      const parent = parents.get(id);
      if (parent?.type === 'Property' && parent.shorthand) replacement = `${id.name}: ${replacement}`;
      edits.set(id.start, { from: id.start - prefix.length, to: id.end - prefix.length, replacement });
    }
    // Build the result in one pass. Splicing the whole string once per edit copies
    // a large sketch thousands of times and froze the page for seconds.
    const parts = [];
    let offset = 0;
    for (const { from, to, replacement } of [...edits.values()].sort((a, b) => a.from - b.from)) {
      parts.push(source.slice(offset, from), replacement);
      offset = to;
    }
    parts.push(source.slice(offset));
    const code = parts.join('');
    const bindings = [...owners].map(([id, owner]) =>
      `var ${owner} = ${JSON.stringify(id)} in ${processing} ? ${processing} : ${globals};`);
    const sketchScope = scopes.acquire(tree.body[0].expression);
    const handlers = callbacks.filter(id => sketchScope.set.has(id)).map(id =>
      `if (typeof ${id} === "function") ${processing}.${id} = ${id};`);
    return `function(${processing}, ${globals}) {\n${bindings.join('\n')}\n${code}\n${handlers.join('\n')}\n}`;
  } catch {
    // retain the original executor for syntax the compiler cannot handle
    return null;
  }
}
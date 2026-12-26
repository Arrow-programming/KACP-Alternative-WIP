/**
 * Color and number helpers for the inline editor tools.
 * @module lib/editorValueTools
 */
import { syntaxTree } from '@codemirror/language';

/**
 * @param {number[]} values Red, green and blue, 0 to 255.
 * @returns {string} `#rrggbb`.
 */
export function rgbHex(values) {
  return '#' + values.map(value => Math.round(value).toString(16).padStart(2, '0')).join('');
}

/**
 * @param {string} value Six-digit hex, with or without `#`.
 * @returns {?number[]} Null if invalid.
 */
export function hexRgb(value) {
  const match = /^#?([\da-f]{6})$/i.exec(value.trim());
  return match ? [0, 2, 4].map(offset => parseInt(match[1].slice(offset, offset + 2), 16)) : null;
}

/**
 * @param {number[]} rgb 0 to 255.
 * @returns {number[]} Hue in degrees, then saturation and value from 0 to 1.
 */
export function rgbHsv([r, g, b]) {
  const channels = [r, g, b].map(value => value / 255);
  const max = Math.max(...channels);
  const min = Math.min(...channels);
  const delta = max - min;
  let hue = 0;
  if (delta) {
    const index = channels.indexOf(max);
    hue = ((channels[(index + 1) % 3] - channels[(index + 2) % 3]) / delta + index * 2) * 60;
  }
  return [(hue + 360) % 360, max ? delta / max : 0, max];
}

/**
 * @param {number[]} hsv
 * @returns {number[]} 0 to 255.
 */
export function hsvRgb([h, s, v]) {
  const f = n => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
}

/**
 * New number text after dragging. Every 3 pixels is one step, sized by the original's decimals.
 * @param {string} original
 * @param {number} pixels
 * @param {number} [multiplier]
 * @returns {string}
 */
export function scrubNumber(original, pixels, multiplier = 1) {
  const value = Number(original);
  const decimals = (original.split('.')[1] ?? '').length;
  const step = decimals ? 10 ** -Math.min(decimals, 4) : 1;
  const next = value + Math.round(pixels / 3) * step * multiplier;
  if (!Number.isFinite(next)) return original;
  return String(Number(next.toFixed(Math.min(decimals + (multiplier < 1 ? 1 : 0), 8))));
}

/**
 * Decides which inline tool fits the cursor position.
 * @param {Object} state CodeMirror EditorState.
 * @returns {?Object} `kind` (image, sound, music, color or number) and the range to replace.
 */
export function valueToolTarget(state) {
  const selection = state.selection.main;
  if (!selection.empty) return null;
  const tree = syntaxTree(state);
  let node = tree.resolveInner(selection.head, -1);
  const right = tree.resolveInner(selection.head, 1);
  if (right.name === 'Number' && right.from === selection.head) {
    node = right;
  } else if (right.parent?.name === 'UnaryExpression' && right.parent.from === selection.head
    && /^-\s*\d/.test(state.sliceDoc(right.parent.from, right.parent.to))) {
    node = right.parent.getChild('Number') ?? node;
  }
  const ancestors = [];
  for (let current = node; current; current = current.parent) ancestors.push(current);
  if (node.name === 'String') {
    const args = node.parent;
    const call = args?.parent;
    const callee = call?.firstChild;
    const text = state.sliceDoc(node.from, node.to);
    if (args?.name === 'ArgList' && call?.name === 'CallExpression'
      && ['getImage', 'loadImage', 'getSound', 'getMusic'].includes(state.sliceDoc(callee.from, callee.to))
      && args.getChildren('String').length === 1
      && state.sliceDoc(args.from + 1, args.to - 1).trim() === text
      && /^(['"])[^\\\r\n]*\1$/.test(text)) {
      const name = state.sliceDoc(callee.from, callee.to);
      const kind = name === 'getMusic' ? 'music' : name === 'getSound' ? 'sound' : 'image';
      return { kind, from: node.from + 1, to: node.to - 1, name: text.slice(1, -1) };
    }
  }
  if (ancestors.some(item => /Comment|String|Template|RegExp/.test(item.name))) return null;

  for (const call of ancestors.filter(item => item.name === 'CallExpression')) {
    const name = call.firstChild;
    const args = call.getChild('ArgList');
    if (!name || !args || !['fill', 'stroke', 'background', 'color'].includes(state.sliceDoc(name.from, name.to))) continue;
    const text = state.sliceDoc(args.from + 1, args.to - 1);
    const parts = text.split(',');
    if (parts.length !== 3 && parts.length !== 4) continue;
    if (!parts.every(part => /^\s*\d+(?:\.\d+)?\s*$/.test(part))) continue;
    const rgb = parts.slice(0, 3).map(Number);
    if (rgb.some(value => value < 0 || value > 255)) continue;
    // leave alpha unchanged
    const rgbText = parts.slice(0, 3).join(',');
    return { kind: 'color', from: args.from + 1, to: args.from + 1 + rgbText.length, rgb };
  }

  if (node.name !== 'Number') return null;
  if (node.parent?.name === 'UnaryExpression' && /^-\s*\d/.test(state.sliceDoc(node.parent.from, node.parent.to))) {
    node = node.parent;
  }
  const text = state.sliceDoc(node.from, node.to);
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null;
  return { kind: 'number', from: node.from, to: node.to, text };
}
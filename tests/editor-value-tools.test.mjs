import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EditorState } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { rgbHex, hexRgb, rgbHsv, hsvRgb, scrubNumber, valueToolTarget } from '../src/lib/editorValueTools.js';
import { readFile } from 'node:fs/promises';

test('hex and HSV conversions preserve colors and reject incomplete hex input', () => {
  for (const rgb of [[0, 0, 0], [255, 255, 255], [255, 0, 0], [108, 172, 149], [0, 128, 255]]) {
    assert.deepEqual(hexRgb(rgbHex(rgb)), rgb);
    assert.deepEqual(hsvRgb(rgbHsv(rgb)), rgb);
  }
  assert.deepEqual(hexRgb('AABBCC'), [170, 187, 204]);
  assert.equal(hexRgb('#123'), null);
  assert.equal(hexRgb('#gg0000'), null);
});

test('controls use an inline hex picker and a drag-only number tool without close buttons', async () => {
  const source = await readFile(new URL('../src/lib/editorValueToolsExtension.js', import.meta.url), 'utf8');
  assert.ok(source.includes("hex.type = 'text'"));
  assert.ok(source.includes("hue.type = 'range'"));
  assert.ok(source.includes("plane.className = 'editor-color-plane'"));
  assert.ok(!source.includes("type = 'number'"));
  assert.ok(!source.includes("type = 'color'"));
  assert.ok(source.includes("select.setAttribute('aria-label', 'Pick color from screen')"));
  assert.ok(source.includes('new window.EyeDropper().open({ signal: controller.signal })'));
  assert.ok(source.includes('this.eyedropperAbort?.abort()'));
  assert.ok(source.includes('this.dom !== dom || controller.signal.aborted'));
  assert.ok(!source.includes('Close value controls'));
});

function target(doc, token, extensions = [javascript()]) {
  return valueToolTarget(EditorState.create({ doc, selection: { anchor: doc.indexOf(token) + 1 }, extensions }));
}

test('selecting an image updates the selection without dismissing the chooser', async () => {
  const source = await readFile(new URL('../src/lib/editorValueToolsExtension.js', import.meta.url), 'utf8');
  const imageHandler = source.match(/button\.addEventListener\('click', \(\) => \{([\s\S]*?)\n          \}\);/)[1];
  assert.ok(imageHandler.includes('this.replace(image.name, true)'));
  assert.ok(imageHandler.includes('this.target.name = image.name'));
  assert.ok(imageHandler.includes("choice.setAttribute('aria-pressed'"));
  assert.ok(!imageHandler.includes('this.close()'));
  assert.ok(!imageHandler.includes('this.view.focus()'));
});

test('number controls target decimal literals, negatives and ordinary JavaScript values', () => {
  assert.equal(target('var x = 25;', '25').text, '25');
  assert.equal(target('var x = -12.5;', '12').text, '-12.5');
  assert.equal(target('rect(20, 30, 40, 50);', '30').text, '30');
});

test('number controls exclude strings, comments, regexes, selections and nondecimal formats', () => {
  for (const doc of ['// 25', 'var x = "25";', 'var x = `25`;', 'var x = /25/;', 'var x = 0xff;', 'var x = 1e3;']) {
    assert.equal(target(doc, doc.includes('25') ? '25' : doc.includes('0xff') ? 'xff' : '1e3'), null, doc);
  }
  assert.equal(valueToolTarget(EditorState.create({ doc: '25', selection: { anchor: 0, head: 2 }, extensions: [javascript()] })), null);
});

test('color controls recognize RGB literals and preserve alpha suffixes', () => {
  for (const name of ['fill', 'stroke', 'background', 'color']) {
    const doc = `${name}(20, 40, 60, 0.5);`;
    const result = target(doc, '40');
    assert.equal(result.kind, 'color');
    assert.deepEqual(result.rgb, [20, 40, 60]);
    assert.equal(doc.slice(result.from, result.to), '20, 40, 60');
    assert.equal(doc.slice(result.to), ', 0.5);');
  }
  assert.equal(rgbHex([0, 128, 255]), '#0080ff');
});

test('calculated, invalid and unrelated calls do not produce RGB pickers', () => {
  for (const doc of ['fill(x, 40, 60);', 'fill(256, 40, 60);', 'fill(1 + 2, 40, 60);', 'ellipse(20, 40, 60);']) {
    assert.notEqual(target(doc, '40')?.kind, 'color', doc);
  }
  assert.equal(target('// fill(20, 40, 60)', '40'), null);
  assert.equal(target('var s = "fill(20, 40, 60)"', '40'), null);
});

test('HTML script blocks use embedded JavaScript syntax', () => {
  assert.equal(target('<script>fill(20, 40, 60);</script>', '40', [html()]).kind, 'color');
});

test('image chooser targets only a literal image argument and preserves quotes', () => {
  for (const fn of ['getImage', 'loadImage']) {
    for (const quote of ['"', "'"]) {
      const doc = `image(${fn}(${quote}avatars/cloverGreen${quote}), 100, 100);`;
      const result = target(doc, 'cloverGreen');
      assert.equal(result.kind, 'image');
      assert.equal(doc.slice(result.from, result.to), 'avatars/cloverGreen');
      assert.equal(doc[result.from - 1], quote);
      assert.equal(doc[result.to], quote);
    }
  }
  for (const doc of ['// getImage("avatars/cloverGreen")', 'other("avatars/cloverGreen")', 'getImage("avatars/" + "cloverGreen")']) {
    assert.equal(target(doc, 'cloverGreen'), null);
  }
});

test('dragging supports integers, decimals, negative values and modifier sensitivity', () => {
  assert.equal(scrubNumber('10', 30), '20');
  assert.equal(scrubNumber('-10', -9), '-13');
  assert.equal(scrubNumber('1.25', 6), '1.27');
  assert.equal(scrubNumber('10', 3, 10), '20');
  assert.equal(scrubNumber('10', 3, .1), '10.1');
  assert.equal(scrubNumber('10', Infinity), '10');
});
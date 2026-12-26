import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { compilePjs } from '../src/lib/compilePjs.js';
import { processingEntries, processingExampleSource } from '../src/lib/processingDocs.js';

function execute(source, processing = {}, globals = {}) {
  const compiled = compilePjs(source);
  assert.ok(compiled);
  runInNewContext(`(${compiled}).call(p, p, globals)`, { p: processing, globals });
  return processing;
}

test('compiled sketches keep local scope, live properties, and Processing method receivers', () => {
  const calls = [];
  const p = { width: 400, frameCount: 1, draw() {}, fill(value) { assert.equal(this, p); calls.push(value); } };
  execute('var width = 10; var x = 0; draw = function() { x += frameCount; fill(width + x); };', p);
  p.draw();
  p.frameCount = 5;
  p.draw();
  assert.deepEqual(calls, [11, 16]);
  assert.equal(p.width, 400);
});

test('var/function callbacks attach to the instance and retain their closures', () => {
  const p = { mouseX: 20, mouseClicked() {} };
  execute('var x = 2; var draw = function() { return x + mouseX; }; function mouseClicked() { x++; }', p);
  assert.equal(p.draw(), 22);
  p.mouseClicked();
  p.mouseX = 40;
  assert.equal(p.draw(), 43);
});

test('shorthand properties, destructuring, classes, computed keys and shadowed names retain meaning', () => {
  const p = { width: 400, draw() {} };
  const globals = { result: null };
  execute(`
    const {value: offset = width} = {};
    class Box { constructor(width) { this.width = width; } }
    function value(width) { return width + 1; }
    result = {width, offset, box: new Box(3), local: value(9), [width]: 1};
  `, p, globals);
  assert.equal(globals.result.width, 400);
  assert.equal(globals.result.offset, 400);
  assert.equal(globals.result.box.width, 3);
  assert.equal(globals.result.local, 10);
  assert.equal(globals.result[400], 1);
});

test('sketches do not collide with generated identifiers or change strings and comments', () => {
  const p = { width: 400, draw() {} };
  const globals = {};
  execute('var __cloverProcessing = 3; // width\nresult = "width" + width + __cloverProcessing;', p, globals);
  assert.equal(globals.result, 'width4003');
});

test('dynamic scope and unsupported syntax use the legacy executor', () => {
  assert.equal(compilePjs('eval("fill(0)");'), null);
  assert.equal(compilePjs('with ({x: 1}) { draw = function() { return x; }; }'), null);
  assert.equal(compilePjs('var = ;'), null);
});

test('all bundled examples compile without the with executor', () => {
  for (const entry of processingEntries) {
    assert.ok(compilePjs(processingExampleSource(entry)), entry.id);
  }
});
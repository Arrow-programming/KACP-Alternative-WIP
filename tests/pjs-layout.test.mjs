import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const exporter = await readFile(new URL('../public/exporter.js', import.meta.url), 'utf8');

function setup({ observe = true } = {}) {
  const events = new Map();
  const observers = [];
  let reads = 0;
  let writes = 0;
  let bounds = { width: 480, height: 400 };
  const parent = { getBoundingClientRect() { reads++; return bounds; } };
  const canvas = {
    width: 480,
    height: 400,
    parentElement: parent,
    style: new Proxy({}, { set(target, key, value) { writes++; target[key] = value; return true; } }),
    getContext() { return {}; },
  };
  const window = {
    location: { href: 'about:srcdoc', reload() {} },
    addEventListener(name, callback) { events.set(name, callback); },
  };
  class ResizeObserver {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe(element) { this.element = element; }
    disconnect() { this.disconnected = true; }
  }
  runInNewContext(exporter, {
    window, screen: {}, navigator: { userAgent: 'test' }, console,
    ...(observe ? { ResizeObserver } : {}),
  });
  const noop = () => {};
  const processing = {
    size(width, height) { this.width = width; this.height = height; },
    get: noop, image: noop, loadImage: noop, background: noop,
    resetMatrix: noop, filter: noop, cursor: noop,
  };
  window.importerKA(processing, canvas);
  return {
    canvas, processing, events, observers,
    counts: () => ({ reads, writes }),
    resize(width, height) { bounds = { width, height }; },
  };
}

test('PJS canvas layout updates on resize without repeating unchanged style writes', () => {
  const runtime = setup();
  assert.equal(runtime.observers[0].element, runtime.canvas.parentElement);
  assert.equal(runtime.canvas.style.scale, 1);
  const before = runtime.counts();
  runtime.processing.updateLayout();
  assert.equal(runtime.counts().writes, before.writes);
  runtime.resize(240, 200);
  runtime.observers[0].callback();
  assert.equal(runtime.canvas.style.scale, .5);
  assert.equal(runtime.processing.width, 480);
  assert.equal(runtime.processing.height, 400);
  assert.equal(runtime.canvas.width, 480);
  assert.equal(runtime.canvas.height, 400);
  runtime.events.get('pagehide')();
  assert.equal(runtime.observers[0].disconnected, true);
});

test('PJS layout keeps resize fallback and explicit size updates', () => {
  const runtime = setup({ observe: false });
  runtime.resize(960, 800);
  runtime.events.get('resize')();
  assert.equal(runtime.canvas.style.scale, 2);
  runtime.processing.size(100, 100);
  assert.equal(runtime.processing.width, 480);
  assert.equal(runtime.processing.height, 400);
});

test('the PJS draw wrapper does not measure or rewrite canvas layout each frame', () => {
  const wrapper = exporter.slice(exporter.indexOf('__processing.draw = function()'), exporter.indexOf('console.log("---Processing sketch'));
  assert.ok(wrapper.includes('old.call(__processing)'));
  assert.ok(!wrapper.includes('updateLayout'));
  assert.ok(!wrapper.includes('getBoundingClientRect'));
});
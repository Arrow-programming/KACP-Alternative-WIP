import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let vite;
let buildJs;
let canvasDimensions;

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, entries: [] },
  });
  ({ default: buildJs } = await vite.ssrLoadModule('/src/lib/JSCodeBuilder.js'));
  canvasDimensions = await vite.ssrLoadModule('/src/lib/canvasDimensions.js');
});

test('canvas dimensions enforce the 300px minimum and 900px maximum', () => {
  assert.equal(canvasDimensions.isValidCanvasDimension(299), false);
  assert.equal(canvasDimensions.isValidCanvasDimension(300), true);
  assert.equal(canvasDimensions.isValidCanvasDimension(900), true);
  assert.equal(canvasDimensions.isValidCanvasDimension(901), false);
  assert.equal(canvasDimensions.getCanvasDimension(299), 400);
});

after(async () => { await vite?.close(); });

test('PJS wrapper preserves non-square configured canvas dimensions without viewport stretching', () => {
  const originalWindow = globalThis.window;
  globalThis.window = { location: { origin: 'https://example.test' } };
  try {
    const source = buildJs(400, 600, 'Canvas', '///renderer:pjs\nbackground(0);');
    assert.match(source, /<canvas class="sketch" width="400" height="600">/);
    assert.doesNotMatch(source, /\.sketch\s*\{[^}]*width:\s*100vw/s);
    assert.doesNotMatch(source, /\.sketch\s*\{[^}]*height:\s*100vh/s);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});

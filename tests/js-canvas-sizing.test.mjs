import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let vite;
let buildJs;

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, entries: [] },
  });
  ({ default: buildJs } = await vite.ssrLoadModule('/src/lib/JSCodeBuilder.js'));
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

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { createServer } from 'vite';
import { findProcessingEntry } from '../src/lib/processingDocs.js';

let vite;
let programImages;
let programImageSources;
let buildJs;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true, entries: [] } });
  ({ programImages, programImageSources } = await vite.ssrLoadModule('/src/lib/programImages.js'));
  ({ default: buildJs } = await vite.ssrLoadModule('/src/lib/JSCodeBuilder.js'));
});
after(async () => { await vite?.close(); });

test('every profile avatar is included in the inline sketch image library', async () => {
  const { avatarPresets } = await vite.ssrLoadModule('/src/lib/avatars.js');
  assert.ok(programImages.length >= avatarPresets.length);
  assert.equal(new Set(programImages.map(item => item.name)).size, programImages.length);
  for (const avatar of avatarPresets) {
    assert.ok(programImageSources[`avatars/${avatar.id}`], avatar.id);
  }
  for (const image of programImages) {
    assert.match(image.src, /^data:image\//, image.name);
    assert.ok(!/["'\\\r\n]/.test(image.name), `${image.name}: safe to insert in either quote style`);
  }
});

test('the ProcessingJS wrapper supplies the exact picker library before loading the runtime', () => {
  const previous = globalThis.window;
  globalThis.window = { location: { origin: 'https://example.test' } };
  try {
    const html = buildJs(400, 400, 'Image example', '///renderer:pjs\ngetImage("avatars/cloverGreen");');
    assert.ok(html.includes('avatars/cloverGreen'));
    assert.ok(html.indexOf('window.__cloverImages') < html.indexOf('/exporter.js'));
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});

test('getImage avatar artwork is self-contained and preloaded before sketch startup', async () => {
  const source = await readFile(new URL('../public/exporter.js', import.meta.url), 'utf8');
  const requests = [];
  const scripts = [];
  let finishImage;
  const window = { location: { href: 'about:srcdoc' }, Processing() {}, __cloverImages: programImageSources };
  const document = {
    createElement: () => ({}),
    body: { appendChild: script => scripts.push(script) },
  };
  class Image {
    set src(value) {
      requests.push(value);
      assert.equal(this.crossOrigin, 'anonymous');
      finishImage = () => this.onload();
    }
  }
  runInNewContext(source, { window, document, Image, navigator: { userAgent: 'test' }, console });
  const program = new Function(findProcessingEntry('image').example);
  const startup = window.runPJS(program);
  assert.equal(requests.length, 1);
  assert.equal(requests[0], programImageSources['avatars/cloverGreen']);
  assert.match(requests[0], /^data:image\//);
  assert.equal(scripts.length, 0, 'sketch waits for artwork');
  finishImage();
  await startup;
  assert.equal(scripts.length, 1);
  assert.match(scripts[0].innerHTML, /getImage\("avatars\/cloverGreen"\)/);
  assert.ok(!requests.some(url => url.startsWith('/images/')));
});
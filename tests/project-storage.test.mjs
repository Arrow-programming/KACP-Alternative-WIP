import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let vite;
let saveProgram;
let storage;

before(async () => {
  vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true, entries: [] } });
  ({ default: saveProgram } = await vite.ssrLoadModule('/src/components/CodeEditor/save-program.jsx'));
  storage = await vite.ssrLoadModule('/src/lib/project-storage.js');
});

after(async () => { await vite?.close(); });

function setup(project, insertError = null) {
  const insertResult = { id: '11111111-1111-4111-8111-111111111111' };
  const calls = [];
  const navigate = (...args) => calls.push(['navigate', ...args]);
  const supabase = {
    from(table) {
      assert.equal(table, 'projects');
      const query = {
        insert(value) { calls.push(['insert', value]); return query; },
        update(value) { calls.push(['update', value]); return query; },
        select() { return query; },
        eq() { return query; },
        async single() { return { data: insertError ? null : insertResult, error: insertError }; },
        async maybeSingle() { return { data: { id: insertResult.id }, error: null }; },
      };
      return query;
    },
  };
  const values = {
    session: { user: { id: '22222222-2222-4222-8222-222222222222' }, access_token: 'token' },
    project, supabase, editorReady: true,
    previewRef: { current: { captureThumbnail: async () => 'data:image/png;base64,AA==' } },
    editorTitle: 'Example', liveCode: { format: 'single', source: '<h1>New</h1>' },
    editedSource: '<h1>New</h1>', shouldSaveAsSpinOff: false,
    setSavingProject() {}, setSaveProjectError(message) { if (message) calls.push(['error', message]); }, setSaveProjectStatus() {},
    setProject() {}, uploadThumbnail: async () => 'https://example.test/thumb.webp',
    navigate, setEditorTitle() {},
  };
  return { calls, values };
}

test('new projects upload code before writing metadata to Supabase', async () => {
  const { calls, values } = setup({ newly_made: true, type: 'html', title: 'Example' });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push(['fetch', url, options]);
    return { ok: true };
  };
  try { await saveProgram(values); } finally { globalThis.fetch = originalFetch; }
  assert.equal(calls[0][0], 'fetch');
  assert.equal(calls[0][2].method, 'PUT');
  assert.equal(JSON.parse(calls[0][2].body).source, '<h1>New</h1>');
  assert.equal(calls[1][0], 'insert');
  assert.deepEqual(calls[1][1].code, {
    _code_storage: 'spektor-v1', thumbnail: 'https://example.test/thumb.webp',
  });
  assert.equal(calls[2][0], 'navigate');
});

test('a failed upload does not create a Supabase project', async () => {
  const { calls, values } = setup({ newly_made: true, type: 'html', title: 'Example' });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('offline'); };
  const originalWarn = console.warn;
  console.warn = () => {};
  try { await saveProgram(values); } finally {
    globalThis.fetch = originalFetch;
    console.warn = originalWarn;
  }
  assert.equal(calls.filter(call => ['insert', 'update', 'navigate'].includes(call[0])).length, 0);
  assert.match(calls.at(-1)[1], /offline/);
});

test('saving a legacy project moves its code to storage', async () => {
  const { calls, values } = setup({ id: '11111111-1111-4111-8111-111111111111', type: 'html', code_storage: 'supabase' });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => { calls.push(['fetch', url, options]); return { ok: true }; };
  try { await saveProgram(values); } finally { globalThis.fetch = originalFetch; }
  assert.equal(calls[0][2].method, 'PUT');
  assert.equal(calls[1][0], 'update');
  assert.equal(calls[1][1].code._code_storage, 'spektor-v1');
  assert.equal(calls[1][1].code.source, undefined);
});

test('a failed thumbnail upload does not save code or metadata', async () => {
  const { calls, values } = setup({ newly_made: true, type: 'html', title: 'Example' });
  values.uploadThumbnail = async () => { throw new Error('thumbnail offline'); };
  await saveProgram(values);
  assert.equal(calls.filter(call => ['insert', 'update', 'navigate'].includes(call[0])).length, 0);
  assert.match(calls.at(-1)[1], /thumbnail offline/);
});

test('a rejected project insert removes the uploaded code', async () => {
  const { calls, values } = setup({ newly_made: true, type: 'html', title: 'Example' }, { message: 'insert denied' });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => { calls.push(['fetch', url, options]); return { ok: true }; };
  try { await saveProgram(values); } finally { globalThis.fetch = originalFetch; }
  assert.equal(calls[0][2].method, 'PUT');
  assert.equal(calls[1][0], 'insert');
  assert.equal(calls[2][2].method, 'DELETE');
  assert.match(calls[3][1], /insert denied/);
});

test('spin-offs create only a storage marker in Supabase', async () => {
  const { calls, values } = setup({ id: 'parent', title: 'Original', type: 'html' });
  values.shouldSaveAsSpinOff = true;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => { calls.push(['fetch', url, options]); return { ok: true }; };
  try { await saveProgram(values); } finally { globalThis.fetch = originalFetch; }
  const insert = calls.find(call => call[0] === 'insert')[1];
  assert.equal(insert.parent_project_id, 'parent');
  assert.equal(insert.code.source, undefined);
  assert.equal(insert.code._code_storage, 'spektor-v1');
});

test('a failed upload leaves an existing Supabase project unchanged', async () => {
  const { calls, values } = setup({ id: '11111111-1111-4111-8111-111111111111', type: 'html', code_storage: 'supabase' });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('offline'); };
  try { await saveProgram(values); } finally { globalThis.fetch = originalFetch; }
  assert.equal(calls.filter(call => call[0] === 'update').length, 0);
  assert.match(calls.at(-1)[1], /offline/);
});

test('stored projects use authenticated and public read paths', async () => {
  const marker = storage.storedCodeMetadata({ thumbnail: 'thumb' });
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push([url, options]);
    return { ok: true, json: async () => ({ format: 'single', source: 'code' }) };
  };
  try {
    await storage.getProjectCode({ id: 'project', code: marker, is_published: true });
    await storage.getProjectCode({ id: 'project', code: marker, is_published: false }, { access_token: 'token' });
  } finally { globalThis.fetch = originalFetch; }
  assert.match(calls[0][0], /\/public\/projects\/project\/code$/);
  assert.equal(calls[0][1].headers.Authorization, undefined);
  assert.match(calls[1][0], /\/objects\/projects\/project\/code.json$/);
  assert.equal(calls[1][1].headers.Authorization, 'Bearer token');
});

test('legacy project reads use Supabase code without a storage request', async () => {
  const code = { format: 'single', source: 'legacy' };
  assert.equal(await storage.getProjectCode({ code, is_published: false }), code);
});

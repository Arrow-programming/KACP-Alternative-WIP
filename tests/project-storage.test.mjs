import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let vite;
let saveProgram;
let storage;

async function withFetch(fetchImplementation, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fetchImplementation;
  try {
    return await callback();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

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
    setProject() {},
    navigate, setEditorTitle() {},
  };
  return { calls, values };
}

test('new projects save their complete code in Supabase', async () => {
  const { calls, values } = setup({ newly_made: true, type: 'html', title: 'Example' });
  await saveProgram(values);
  const insert = calls.find(call => call[0] === 'insert')[1];
  assert.equal(insert.code.source, '<h1>New</h1>');
  assert.equal(insert.code.thumbnail, 'data:image/png;base64,AA==');
  assert.equal(insert.code._code_storage, undefined);
  assert.equal(calls.at(-1)[0], 'navigate');
});

test('a rejected Supabase insert does not call project storage', async () => {
  const { calls, values } = setup({ newly_made: true, type: 'html', title: 'Example' }, { message: 'insert denied' });
  await saveProgram(values);
  assert.equal(calls.filter(call => call[0] === 'insert').length, 1);
  assert.equal(calls.filter(call => ['update', 'navigate'].includes(call[0])).length, 0);
  assert.match(calls.at(-1)[1], /insert denied/);
});

test('saving a legacy inline project keeps its complete code in Supabase', async () => {
  const { calls, values } = setup({ id: '11111111-1111-4111-8111-111111111111', type: 'html', code_storage: 'supabase' });
  await saveProgram(values);
  const update = calls.find(call => call[0] === 'update')[1];
  assert.equal(update.code.source, '<h1>New</h1>');
  assert.equal(update.code.thumbnail, 'data:image/png;base64,AA==');
  assert.equal(update.code._code_storage, undefined);
});

test('a failed thumbnail capture does not save code or metadata', async () => {
  const { calls, values } = setup({ newly_made: true, type: 'html', title: 'Example' });
  values.previewRef.current.captureThumbnail = async () => { throw new Error('thumbnail capture failed'); };
  await saveProgram(values);
  assert.equal(calls.filter(call => ['insert', 'update', 'navigate'].includes(call[0])).length, 0);
  assert.match(calls.at(-1)[1], /thumbnail capture failed/);
});

test('spin-offs save their complete code in Supabase', async () => {
  const { calls, values } = setup({ id: 'parent', title: 'Original', type: 'html' });
  values.shouldSaveAsSpinOff = true;
  await saveProgram(values);
  const insert = calls.find(call => call[0] === 'insert')[1];
  assert.equal(insert.parent_project_id, 'parent');
  assert.equal(insert.code.source, '<h1>New</h1>');
  assert.equal(insert.code.thumbnail, 'data:image/png;base64,AA==');
  assert.equal(insert.code._code_storage, undefined);
});

test('a failed thumbnail capture leaves an existing Supabase project unchanged', async () => {
  const { calls, values } = setup({ id: '11111111-1111-4111-8111-111111111111', type: 'html', code_storage: 'supabase' });
  values.previewRef.current.captureThumbnail = async () => { throw new Error('thumbnail capture failed'); };
  await saveProgram(values);
  assert.equal(calls.filter(call => call[0] === 'update').length, 0);
  assert.match(calls.at(-1)[1], /thumbnail capture failed/);
});

test('stored projects use authenticated and public read paths', async () => {
  const marker = storage.storedCodeMetadata({ thumbnail: 'thumb' });
  const calls = [];
  await withFetch(async (url, options) => {
    calls.push([url, options]);
    return { ok: true, json: async () => ({ format: 'single', source: 'code' }) };
  }, async () => {
    await storage.getProjectCode(
      { id: '11111111-1111-4111-8111-111111111111', code: marker, is_published: true },
    );
    await storage.getProjectCode(
      { id: '11111111-1111-4111-8111-111111111111', code: marker, is_published: false },
      { access_token: 'token' },
    );
  });
  assert.match(calls[0][0], /\/api\/v1\/storage\/public\/projects\/11111111-1111-4111-8111-111111111111\/code$/);
  assert.equal(calls[0][1].headers.Authorization, undefined);
  assert.match(calls[1][0], /\/api\/v1\/storage\/objects\/projects\/11111111-1111-4111-8111-111111111111\/code\.json$/);
  assert.equal(calls[1][1].headers.Authorization, 'Bearer token');
});

test('legacy project reads use Supabase code without a storage request', async () => {
  const code = { format: 'single', source: 'legacy' };
  assert.equal(await storage.getProjectCode({ code, is_published: false }), code);
});

test('stored code uploads use the authenticated storage endpoint', async () => {
  const calls = [];
  await withFetch(async (url, options) => {
    calls.push([url, options]);
    return { ok: true };
  }, () => storage.putProjectCode(
    '11111111-1111-4111-8111-111111111111',
    { format: 'single', source: 'code' },
    { access_token: 'token' },
  ));
  assert.match(calls[0][0], /\/api\/v1\/storage\/objects\/projects\/11111111-1111-4111-8111-111111111111\/code\.json$/);
  assert.equal(calls[0][1].method, 'PUT');
  assert.equal(calls[0][1].headers.Authorization, 'Bearer token');
});

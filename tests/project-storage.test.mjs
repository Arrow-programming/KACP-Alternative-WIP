import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let vite;
let saveProgram;
let storage;
let saveProjectSettings;
let imageStorage;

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
  ({ saveProjectSettings } = await vite.ssrLoadModule('/src/lib/projectSettings.js'));
  imageStorage = await vite.ssrLoadModule('/src/lib/storage.js');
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
    uploadThumbnail: async (...args) => {
      calls.push(['thumbnail', ...args]);
      return 'https://example.test/thumb.webp';
    },
    navigate, setEditorTitle() {},
  };
  return { calls, values };
}

test('new projects upload code and save only storage metadata in Supabase', async () => {
  const { calls, values } = setup({ newly_made: true, type: 'html', title: 'Example' });
  await withFetch(async (url, options) => {
    calls.push(['fetch', url, options]);
    return { ok: true };
  }, () => saveProgram(values));
  const thumbnailUpload = calls.find(call => call[0] === 'thumbnail');
  assert.deepEqual(thumbnailUpload, ['thumbnail', 'thumbnails', 'data:image/png;base64,AA==']);
  const codeUpload = calls.find(call => call[0] === 'fetch');
  assert.equal(codeUpload[2].method, 'PUT');
  const uploadedCode = JSON.parse(codeUpload[2].body);
  assert.equal(uploadedCode.source, '<h1>New</h1>');
  assert.equal(uploadedCode.thumbnail, 'https://example.test/thumb.webp');
  assert.equal(uploadedCode.canvasWidth, 400);
  assert.equal(uploadedCode.canvasHeight, 400);
  const insert = calls.find(call => call[0] === 'insert')[1];
  assert.deepEqual(insert.code, {
    _code_storage: 'spektor-v1',
    thumbnail: 'https://example.test/thumb.webp',
  });
  assert.equal(insert.canvas_width, undefined);
  assert.equal(insert.canvas_height, undefined);
  assert.equal(calls.at(-1)[0], 'navigate');
});

test('a failed code upload does not create a Supabase project', async () => {
  const { calls, values } = setup({ newly_made: true, type: 'html', title: 'Example' });
  await withFetch(async () => { throw new Error('storage offline'); }, () => saveProgram(values));
  assert.equal(calls.filter(call => call[0] === 'insert').length, 0);
  assert.match(calls.at(-1)[1], /storage offline/);
});

test('a rejected project insert cleans up the uploaded code', async () => {
  const { calls, values } = setup({ newly_made: true, type: 'html', title: 'Example' }, { message: 'insert denied' });
  await withFetch(async (url, options) => {
    calls.push(['fetch', url, options]);
    return { ok: true };
  }, () => saveProgram(values));
  assert.equal(calls.find(call => call[0] === 'fetch')[2].method, 'PUT');
  assert.equal(calls.filter(call => call[0] === 'insert').length, 1);
  assert.equal(calls.at(-2)[2].method, 'DELETE');
  assert.equal(calls.filter(call => ['update', 'navigate'].includes(call[0])).length, 0);
  assert.match(calls.at(-1)[1], /insert denied/);
});

test('saving an existing project updates Spektor code and Supabase metadata', async () => {
  const { calls, values } = setup({ id: '11111111-1111-4111-8111-111111111111', type: 'html', code_storage: 'supabase' });
  await withFetch(async (url, options) => {
    calls.push(['fetch', url, options]);
    return { ok: true };
  }, () => saveProgram(values));
  assert.equal(calls.find(call => call[0] === 'fetch')[2].method, 'PUT');
  const update = calls.find(call => call[0] === 'update')[1];
  assert.deepEqual(update.code, {
    _code_storage: 'spektor-v1',
    thumbnail: 'https://example.test/thumb.webp',
  });
  assert.equal(update.canvas_width, undefined);
  assert.equal(update.canvas_height, undefined);
  assert.equal(update.code.source, undefined);
});

test('a failed thumbnail capture does not save code or metadata', async () => {
  const { calls, values } = setup({ newly_made: true, type: 'html', title: 'Example' });
  values.previewRef.current.captureThumbnail = async () => { throw new Error('thumbnail capture failed'); };
  await saveProgram(values);
  assert.equal(calls.filter(call => ['insert', 'update', 'navigate'].includes(call[0])).length, 0);
  assert.match(calls.at(-1)[1], /thumbnail capture failed/);
});

test('spin-offs upload their code and save only storage metadata in Supabase', async () => {
  const { calls, values } = setup({ id: 'parent', title: 'Original', type: 'html' });
  values.shouldSaveAsSpinOff = true;
  await withFetch(async (url, options) => {
    calls.push(['fetch', url, options]);
    return { ok: true };
  }, () => saveProgram(values));
  const insert = calls.find(call => call[0] === 'insert')[1];
  assert.equal(insert.parent_project_id, 'parent');
  assert.deepEqual(insert.code, {
    _code_storage: 'spektor-v1',
    thumbnail: 'https://example.test/thumb.webp',
  });
  assert.equal(insert.canvas_width, undefined);
  assert.equal(insert.canvas_height, undefined);
});

test('a failed image upload leaves project data unchanged', async () => {
  const { calls, values } = setup({ id: '11111111-1111-4111-8111-111111111111', type: 'html', code_storage: 'supabase' });
  values.uploadThumbnail = async () => { throw new Error('thumbnail upload failed'); };
  await saveProgram(values);
  assert.equal(calls.filter(call => call[0] === 'update').length, 0);
  assert.match(calls.at(-1)[1], /thumbnail upload failed/);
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

test('image upload rejects the stale presigned-URL response that triggers browser CORS', () => {
  assert.throws(
    () => imageStorage.getUploadedImageUrl({
      uploadUrl: 'https://storage.example.test/presigned',
      publicUrl: 'https://storage.example.test/image.jpg',
    }),
    /image upload function is outdated/,
  );
  assert.equal(
    imageStorage.getUploadedImageUrl({ publicUrl: 'https://storage.example.test/image.jpg' }),
    'https://storage.example.test/image.jpg',
  );
});

test('settings save canvas dimensions without writing or replacing project code', async () => {
  let updatePayload;
  const fetchCalls = [];
  const client = {
    from(table) {
      assert.equal(table, 'projects');
      const query = {
        update(payload) { updatePayload = payload; return query; },
        eq() { return query; },
        select() { return query; },
        async maybeSingle() {
          return {
            data: {
              id: '11111111-1111-4111-8111-111111111111',
              title: 'Updated',
              is_published: true,
            },
            error: null,
          };
        },
      };
      return query;
    },
  };
  const code = {
    format: 'single',
    source: 'previously saved source',
    thumbnail: 'https://example.test/thumb.webp',
  };
  const saved = await withFetch(async (url, options) => {
    fetchCalls.push([url, options]);
    return { ok: true };
  }, () => saveProjectSettings(
    client,
    { id: '11111111-1111-4111-8111-111111111111', code },
    { user: { id: '22222222-2222-4222-8222-222222222222' }, access_token: 'token' },
    { title: 'Updated', is_published: true, canvas_width: 640, canvas_height: 480 },
  ));
  assert.deepEqual(updatePayload, {
    title: 'Updated',
    is_published: true,
    code: {
      _code_storage: 'spektor-v1',
      thumbnail: 'https://example.test/thumb.webp',
    },
  });
  assert.equal(JSON.parse(fetchCalls[0][1].body).source, 'previously saved source');
  assert.equal(JSON.parse(fetchCalls[0][1].body).canvasWidth, 640);
  assert.equal(JSON.parse(fetchCalls[0][1].body).canvasHeight, 480);
  assert.equal(code.source, 'previously saved source');
  assert.deepEqual(saved, {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'Updated',
    is_published: true,
    canvas_width: 640,
    canvas_height: 480,
    code_storage: 'spektor',
  });
});

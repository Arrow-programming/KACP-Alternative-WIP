import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let vite;
let saveProgram;
let storage;
let saveProjectSettings;
let signedImageUpload;
let withCurrentVoteCounts;
let loadProfile;
let testEnvDir;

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
  testEnvDir = await mkdtemp(join(tmpdir(), 'clovercode-test-env-'));
  vite = await createServer({
    envDir: testEnvDir,
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, entries: [] },
  });
  ({ default: saveProgram } = await vite.ssrLoadModule('/src/components/CodeEditor/save-program.jsx'));
  storage = await vite.ssrLoadModule('/src/lib/project-storage.js');
  ({ saveProjectSettings } = await vite.ssrLoadModule('/src/lib/projectSettings.js'));
  signedImageUpload = await vite.ssrLoadModule('/src/lib/signedImageUpload.js');
  ({ withCurrentVoteCounts } = await vite.ssrLoadModule('/src/lib/content-api.js'));
  ({ default: loadProfile } = await vite.ssrLoadModule('/src/lib/load-profile.ts'));
});

after(async () => {
  await vite?.close();
  if (testEnvDir) await rm(testEnvDir, { recursive: true, force: true });
});

test('profile project counts include V2 votes without exposing unpublished projects', async () => {
  const publicId = '11111111-1111-4111-8111-111111111111';
  const draftId = '22222222-2222-4222-8222-222222222222';
  const requests = [];
  const result = await withFetch(async url => {
    requests.push(url);
    return { ok: true, status: 200, json: async () => ({ additions: { [publicId]: 2 } }) };
  }, () => withCurrentVoteCounts([
    { id: publicId, is_published: true, vote_count: 3 },
    { id: draftId, is_published: false, vote_count: 0 },
  ]));
  assert.equal(result[0].vote_count, 5);
  assert.equal(result[1].vote_count, 0);
  assert.equal(requests.length, 1);
  assert.match(requests[0], /vote-additions/);
  assert.ok(!requests[0].includes(draftId));
});

test('profile remains readable while V2 profile lookups are unavailable', async () => {
  const profileId = '33333333-3333-4333-8333-333333333333';
  const profile = { id: profileId, username: 'Creator', bio: 'Existing bio' };
  const supabase = {
    from(table) {
      const query = {
        select() { return query; },
        eq() { return query; },
        order() { return query; },
        range() { return query; },
        maybeSingle: async () => ({ data: profile, error: null }),
        then(resolve) {
          return Promise.resolve({ data: [], error: null }).then(resolve);
        },
      };
      assert.ok(['profiles', 'profile_posts', 'projects', 'project_contributors'].includes(table));
      return query;
    },
  };
  const result = await withFetch(async () => ({
    ok: false, status: 503,
    json: async () => ({ error: { message: 'Permission lookup unavailable' } }),
  }), () => loadProfile(profileId, null, supabase));
  assert.equal(result.username, 'Creator');
  assert.equal(result.bio, 'Existing bio');
  assert.equal(result.subscribers, null);
  assert.equal(result.subscribed, null);
});

test('profile header and cards are published while optional API requests are still pending', async () => {
  const profileId = '33333333-3333-4333-8333-333333333333';
  const profile = { id: profileId, username: 'Creator', bio: 'Existing bio' };
  const project = { id: 'published', is_published: true, vote_count: 3 };
  const started = [];
  const snapshots = [];
  const supabase = {
    from(table) {
      started.push(table);
      const query = {
        select() { return this; }, eq() { return this; }, or() { return this; }, order() { return this; }, range() { return this; },
        maybeSingle: async () => ({ data: profile }),
        then(resolve) { return Promise.resolve({ data: table === 'projects' ? [project] : [] }).then(resolve); },
      };
      return query;
    },
  };
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  const result = await withFetch(async () => {
    await waiting;
    return { ok: true, status: 200, json: async () => ({ additions: {}, subscriberCount: 10, viewerSubscribed: false, hasContent: false }) };
  }, async () => {
    const pending = loadProfile(profileId, null, supabase, { onUpdate: data => snapshots.push(data) });
    await new Promise(resolve => setImmediate(resolve));
    try {
      assert.equal(snapshots[0].username, 'Creator');
      assert.ok(started.includes('profile_posts'));
      assert.ok(started.includes('projects'));
      assert.ok(!started.includes('project_contributors'), 'hidden owner-only tabs do not fetch for visitors');
      assert.ok(snapshots.some(data => data.loadedSections.projects && data.projectData.length === 1));
    } finally {
      release();
    }
    return pending;
  });
  assert.equal(result.subscribers, 10);
  assert.equal(result.projectData.length, 1);
});

test('a stalled optional API request cannot keep profile sections loading indefinitely', async () => {
  const profileId = '33333333-3333-4333-8333-333333333333';
  const supabase = {
    from() {
      return {
        select() { return this; }, eq() { return this; }, or() { return this; }, order() { return this; }, range() { return this; },
        maybeSingle: async () => ({ data: { id: profileId, username: 'Creator' } }),
        then(resolve) { return Promise.resolve({ data: [] }).then(resolve); },
      };
    },
  };
  const result = await withFetch(() => new Promise(() => {}), () =>
    loadProfile(profileId, null, supabase, { timeoutMs: 15 }));
  assert.equal(result.username, 'Creator');
  assert.equal(result.loadedSections.projects, true);
  assert.equal(result.loadedSections.content, true);
  assert.equal(result.loadedSections.subscription, true);
});

function setup(project, insertError = null) {
  const insertResult = { id: '11111111-1111-4111-8111-111111111111' };
  const calls = [];
  const navigate = (...args) => calls.push(['navigate', ...args]);
  const supabase = {
    auth: { getSession: async () => ({ data: { session: { user: { id: '22222222-2222-4222-8222-222222222222' }, access_token: 'token' } }, error: null }) },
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

test('saving an existing project updates stored code and Supabase metadata', async () => {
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

test('image uploads use the local proxy in development and the signed URL in production', async () => {
  const signedUrl = 'https://storage.clovercode.org/clovercode/thumbnails/image.jpg?X-Amz-Signature=abc&X-Amz-Date=20261220';
  const localUrl = '/__s3-upload/clovercode/thumbnails/image.jpg?X-Amz-Signature=abc&X-Amz-Date=20261220';
  assert.equal(signedImageUpload.imageUploadTarget(signedUrl, true), localUrl);
  assert.equal(signedImageUpload.imageUploadTarget(signedUrl, false), signedUrl);
  assert.equal(signedImageUpload.imageUploadTarget(signedUrl), localUrl);
  const legacySignedUrl = 'https://storage.64-130-34-143.sslip.io/clovercode/thumbnails/image.jpg?X-Amz-Signature=abc&X-Amz-Date=20261220';
  assert.equal(signedImageUpload.imageUploadTarget(legacySignedUrl, true), '/__s3-upload-legacy/clovercode/thumbnails/image.jpg?X-Amz-Signature=abc&X-Amz-Date=20261220');
  assert.equal(signedImageUpload.imageUploadTarget(legacySignedUrl, false), legacySignedUrl);
  assert.equal(signedImageUpload.imageUploadTarget('https://other.example.test/image.jpg', true), 'https://other.example.test/image.jpg');

  const blob = new Blob(['image bytes'], { type: 'image/jpeg' });
  const response = { uploadUrl: signedUrl, publicUrl: 'https://example.test/image.jpg' };
  const requests = [];
  const request = async (url, options) => {
    requests.push([url, options]);
    return { ok: true };
  };
  assert.equal(await signedImageUpload.putSignedImage(response, blob, { isDev: true, request }), response.publicUrl);
  assert.equal(await signedImageUpload.putSignedImage(response, blob, { isDev: false, request }), response.publicUrl);
  assert.equal(requests[0][0], localUrl);
  assert.equal(requests[1][0], signedUrl);
  for (const [, options] of requests) {
    assert.equal(options.method, 'PUT');
    assert.equal(options.headers['Content-Type'], 'image/jpeg');
    assert.equal(options.body, blob);
  }
});

test('settings save updates stored code dimensions and does not upload code for metadata-only changes', async () => {
  let updatePayload;
  const uploaded = [];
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
              tags: 'game',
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
    canvasWidth: 400,
    canvasHeight: 400,
  };
  const session = { user: { id: '22222222-2222-4222-8222-222222222222' }, access_token: 'token' };
  const saved = await withFetch(async (url, options) => {
    uploaded.push([url, options]);
    return { ok: true };
  }, () => saveProjectSettings(
    client,
    { id: '11111111-1111-4111-8111-111111111111', code, code_storage: 'spektor' },
    session,
    { title: 'Updated', is_published: true, tags: 'game', canvas_width: 640, canvas_height: 480 },
  ));
  assert.deepEqual(
      Object.fromEntries(Object.entries(updatePayload).filter(([key]) => key !== 'updated_at')),
      {
        title: 'Updated',
        is_published: true,
        tags: 'game',
      }
  );
  assert.ok(updatePayload.updated_at);
  assert.equal(uploaded.length, 1);
  assert.equal(uploaded[0][1].method, 'PUT');
  assert.deepEqual(JSON.parse(uploaded[0][1].body), {
    ...code,
    canvasWidth: 640,
    canvasHeight: 480,
  });
  assert.equal(code.source, 'previously saved source');
  assert.equal(code.canvasWidth, 400);
  assert.deepEqual(saved, {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'Updated',
    is_published: true,
    tags: 'game',
    canvas_width: 640,
    canvas_height: 480,
  });

  updatePayload = null;
  uploaded.length = 0;
  await withFetch(async (url, options) => {
    uploaded.push([url, options]);
    return { ok: true };
  }, () => saveProjectSettings(
    client,
    { id: '11111111-1111-4111-8111-111111111111', code, code_storage: 'spektor', canvas_width: 640, canvas_height: 480 },
    session,
    { title: 'Renamed', is_published: true, tags: 'animation', canvas_width: 640, canvas_height: 480 },
  ));
  assert.deepEqual(
    Object.fromEntries(Object.entries(updatePayload).filter(([key]) => key !== 'updated_at')),
    { title: 'Renamed', is_published: true, tags: 'animation' }
  );
  assert.ok(updatePayload.updated_at);
  assert.equal(uploaded.length, 0);
});

test('settings save migrates legacy Supabase code to storage and replaces it with the pointer', async () => {
  let updatePayload;
  const uploaded = [];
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
    source: 'legacy source',
    thumbnail: 'https://example.test/legacy.webp',
    canvasWidth: 400,
    canvasHeight: 400,
  };

  const saved = await withFetch(async (url, options) => {
    uploaded.push([url, options]);
    return { ok: true };
  }, () => saveProjectSettings(
      client,
      { id: '11111111-1111-4111-8111-111111111111', code, code_storage: 'supabase' },
      { user: { id: '22222222-2222-4222-8222-222222222222' }, access_token: 'token' },
      { title: 'Updated', is_published: true, canvas_width: 640, canvas_height: 480 },
  ));

  assert.equal(uploaded.length, 1);
  assert.deepEqual(JSON.parse(uploaded[0][1].body), {
    ...code,
    canvasWidth: 640,
    canvasHeight: 480,
  });
  assert.deepEqual(
    Object.fromEntries(Object.entries(updatePayload).filter(([key]) => key !== 'updated_at')),
    {
      title: 'Updated',
      is_published: true,
      code: {
        _code_storage: 'spektor-v1',
        thumbnail: 'https://example.test/legacy.webp',
      },
    }
  );
  assert.ok(updatePayload.updated_at);
  assert.deepEqual(saved, {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'Updated',
    is_published: true,
    canvas_width: 640,
    canvas_height: 480,
    code_storage: 'spektor',
  });
  assert.equal(code.source, 'legacy source');
  assert.equal(code.canvasWidth, 400);
});

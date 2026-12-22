import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

const projectId = '11111111-1111-4111-8111-111111111111';
const userId = '22222222-2222-4222-8222-222222222222';
const source = '<h1>PROJECT_SOURCE_SENTINEL</h1>';
const thumbnailUrl = 'https://example.test/thumbnail.jpg';

let vite;
let saveProgram;
let isStoredProject;

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, entries: [] },
  });
  ({ default: saveProgram } = await vite.ssrLoadModule('/src/components/CodeEditor/save-program.jsx'));
  ({ isStoredProject } = await vite.ssrLoadModule('/src/lib/project-storage.js'));
});

after(async () => { await vite?.close(); });

async function inspectSave(project, shouldSaveAsSpinOff = false) {
  const databaseWrites = [];
  const storageWrites = [];
  const errors = [];
  let imageUploads = 0;
  const query = {
    insert(payload) { databaseWrites.push(payload); return this; },
    update(payload) { databaseWrites.push(payload); return this; },
    eq() { return this; },
    select() { return this; },
    async single() { return { data: { id: projectId }, error: null }; },
    async maybeSingle() { return { data: { id: projectId }, error: null }; },
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    storageWrites.push({ url, options });
    return { ok: true };
  };

  try {
    await saveProgram({
      project,
      shouldSaveAsSpinOff,
      session: { user: { id: userId }, access_token: 'test-token' },
      supabase: {
        auth: { getSession: async () => ({ data: { session: { user: { id: userId }, access_token: 'test-token' } }, error: null }) },
        from(table) {
          assert.equal(table, 'projects');
          return query;
        },
      },
      editorReady: true,
      previewRef: { current: { captureThumbnail: async () => 'data:image/jpeg;base64,AA==' } },
      editorTitle: 'Example',
      liveCode: { format: 'single', source },
      editedSource: source,
      editedFiles: [{ name: 'index.html', content: source }],
      entryFile: 'index.html',
      uploadThumbnail: async () => {
        imageUploads += 1;
        return thumbnailUrl;
      },
      setSavingProject() {},
      setSaveProjectError(message) { if (message) errors.push(message); },
      setSaveProjectStatus() {},
      setProject() {},
      navigate() {},
      setEditorTitle() {},
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.deepEqual(errors, []);
  assert.equal(databaseWrites.length, 1);
  const databasePayload = databaseWrites[0];
  assert.ok(isStoredProject(databasePayload.code), 'Supabase must receive a storage marker');
  assert.equal(databasePayload.code.thumbnail, thumbnailUrl);
  assert.ok(!JSON.stringify(databasePayload).includes('PROJECT_SOURCE_SENTINEL'),
    'Supabase must not receive project source');
  assert.ok(!JSON.stringify(databasePayload).includes('data:image/'),
    'Supabase must not receive an inline thumbnail');

  assert.equal(imageUploads, 1, 'the thumbnail must be uploaded outside Supabase');
  assert.equal(storageWrites.filter(write => write.options?.method === 'PUT').length, 1,
    'project code must be uploaded outside Supabase');

  const storedCode = JSON.parse(storageWrites.find(write => write.options?.method === 'PUT').options.body);
  if (project.type === 'js') assert.equal(storedCode.source, source);
  else assert.equal(storedCode.files[0].content, source);
  assert.equal(storedCode.thumbnail, thumbnailUrl);
}

test('new projects keep source and thumbnails out of Supabase', async () => {
  await inspectSave({ newly_made: true, type: 'html', title: 'Example' });
});

test('JavaScript projects keep source and thumbnails out of Supabase', async () => {
  await inspectSave({ newly_made: true, type: 'js', title: 'Example' });
});

test('spin-offs keep source and thumbnails out of Supabase', async () => {
  await inspectSave({ id: projectId, type: 'html', title: 'Parent' }, true);
});

test('saving an inline project migrates its source out of Supabase', async () => {
  await inspectSave({ id: projectId, type: 'html', title: 'Example', code_storage: 'supabase' });
});

test('updates to stored projects keep source and thumbnails out of Supabase', async () => {
  await inspectSave({ id: projectId, type: 'html', title: 'Example', code_storage: 'external' });
});

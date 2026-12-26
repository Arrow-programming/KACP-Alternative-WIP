import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { loadProject, ProjectNotFoundError } from '../src/lib/loadProject.js';
import { previewLoadingScript } from '../src/lib/previewLoading.js';

const code = { format: 'pjs', source: 'background(0);' };
const project = { id: 'project-1', title: 'Example', author_id: 'owner', is_published: false, code };

function clientFor(result) {
  const query = {
    select() { return this; },
    eq() { return this; },
    async maybeSingle() { return result; },
  };
  return {
    from: () => query,
    auth: { getSession: async () => ({ data: { session: { access_token: 'test' } } }) },
  };
}

test('missing and unpublished projects return not found without fetching code', async () => {
  const neverLoad = () => { throw new Error('must not fetch private code'); };
  for (const data of [null, project]) {
    await assert.rejects(loadProject(clientFor({ data }), 'project-1', 'other-user', neverLoad), ProjectNotFoundError);
    await assert.rejects(loadProject(clientFor({ data }), 'project-1', null, neverLoad), ProjectNotFoundError);
  }
});

test('owners, contributors and public visitors can load the intended projects', async () => {
  const owner = await loadProject(clientFor({ data: project }), project.id, 'owner');
  assert.equal(owner.code, code);
  const contributor = await loadProject(clientFor({ data: { ...project, project_contributors: [{ user_id: 'friend' }] } }), project.id, 'friend');
  assert.equal(contributor.id, project.id);
  const published = await loadProject(clientFor({ data: { ...project, is_published: true } }), project.id, null);
  assert.equal(published.id, project.id);
});

test('permission and malformed-ID responses are not found; service errors stay errors', async () => {
  for (const error of [{ code: '42501' }, { code: '22P02' }, { status: 403 }, { status: 404 }]) {
    await assert.rejects(loadProject(clientFor({ error }), 'bad', 'viewer'), ProjectNotFoundError);
  }
  await assert.rejects(loadProject(clientFor({ error: { message: 'Service unavailable' }, status: 503 }), project.id, null), /Service unavailable/);
  const client = clientFor({});
  client.from = () => { throw new Error('Network disconnected'); };
  await assert.rejects(loadProject(client, project.id, null), /Network disconnected/);
});

test('private code checks the session and maps storage denials to not found', async () => {
  const stored = { ...project, code: { _code_storage: 'spektor-v1' } };
  const client = clientFor({ data: stored });
  await assert.rejects(loadProject(client, project.id, 'owner', async () => {
    throw Object.assign(new Error('Forbidden'), { status: 403 });
  }), ProjectNotFoundError);
  client.auth.getSession = async () => ({ data: { session: null } });
  await assert.rejects(loadProject(client, project.id, 'owner'), ProjectNotFoundError);
});

function previewRuntime({ runtime = false, canvas = false } = {}) {
  const events = new Map();
  const messages = [];
  const window = { addEventListener: (name, handler) => events.set(name, handler) };
  const document = {
    querySelector: selector => selector.includes('meta') ? runtime : canvas,
    getElementById: () => false,
  };
  const script = previewLoadingScript('test-channel').replace(/^<script>\n|\n<\/script>$/g, '');
  runInNewContext(script, { window, document, parent: { postMessage: message => messages.push(message) } });
  return { window, events, messages };
}

test('preview loading waits for runtime startup, not just iframe load', () => {
  const pjs = previewRuntime({ runtime: true });
  pjs.events.get('load')();
  assert.equal(pjs.messages.length, 0);
  pjs.window.__cloverPreviewReady();
  pjs.window.__cloverPreviewReady();
  assert.equal(pjs.messages.length, 1);
  assert.equal(pjs.messages[0].channel, 'test-channel');
  const html = previewRuntime();
  html.events.get('load')();
  assert.equal(html.messages.length, 1);
  const legacy = previewRuntime({ canvas: true });
  legacy.events.get('load')();
  assert.equal(legacy.messages.length, 0);
});

test('startup errors finish preview loading rather than leaving a spinner', () => {
  const preview = previewRuntime({ runtime: true });
  preview.events.get('error')({ message: 'SyntaxError' });
  assert.equal(preview.messages.length, 1);
  assert.ok(preview.messages[0].error);
});

let vite;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, entries: [] } });
});
after(async () => { await vite?.close(); });

test('unknown routes show a Clover loader during initialization and 404 afterwards', async () => {
  const { default: Fallback } = await vite.ssrLoadModule('/src/components/RouteFallback.jsx');
  const render = loading => renderToString(createElement(MemoryRouter, { initialEntries: ['/missing'] }, createElement(Fallback, { loading })));
  assert.match(render(true), /Loading Clover/);
  assert.ok(!render(true).includes('404'));
  assert.match(render(false), /404/);
});
test('published code requested early is used once, and ignored for unpublished projects', async () => {
  const data = { ...project, code: { _code_storage: 'spektor-v1' } };
  const prefetchCode = async () => code;
  const published = await loadProject(clientFor({ data: { ...data, is_published: true } }), project.id, null,
    () => { throw new Error('must not fetch twice'); }, { prefetchCode });
  assert.equal(published.code, code);
  const own = { format: 'pjs', source: 'private' };
  const draft = await loadProject(clientFor({ data }), project.id, 'owner', async () => own, { prefetchCode });
  assert.equal(draft.code, own);
});

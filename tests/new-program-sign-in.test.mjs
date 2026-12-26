import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

let vite;
let NewProgramGate;
let NewProgramGateView;
let SaveButton;

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, entries: [] },
  });
  ({ default: NewProgramGate, NewProgramGateView } = await vite.ssrLoadModule('/src/components/NewProgramGate.jsx'));
  ({ default: SaveButton } = await vite.ssrLoadModule('/src/components/CodeEditor/Buttons/SaveButton.jsx'));
});

after(async () => { await vite?.close(); });

function renderGate(session, loading = false) {
  return renderToString(createElement(MemoryRouter, null,
    createElement(NewProgramGate, { session, loading, returnTo: '/new/html' },
      createElement('div', null, 'Program editor'))));
}

test('signed-out and loading visitors cannot reach a new-program editor', () => {
  const signedOut = renderGate(null);
  assert.match(signedOut, /Log in to create a program/);
  assert.doesNotMatch(signedOut, /Program editor/);

  const loading = renderGate(null, true);
  assert.match(loading, /Checking sign-in/);
  assert.doesNotMatch(loading, /Program editor/);
});

test('signed-in visitors can reach a new-program editor', () => {
  assert.match(renderGate({ user: { id: 'user-1' } }), /Program editor/);
});

test('losing a session keeps an open editor mounted and offers sign-in in another tab', () => {
  const html = renderToString(createElement(MemoryRouter, null,
    createElement(NewProgramGateView, {
      session: null, loading: false, wasSignedIn: true, returnTo: '/new/html',
    }, createElement('div', null, 'Unsaved code'))));
  assert.match(html, /Unsaved code/);
  assert.match(html, /log in in another tab/);
});

test('missing user IDs never show Save as an owner action', () => {
  const project = { author_id: undefined };
  const renderSave = userId => renderToString(createElement(SaveButton, {
    userId, project, savingProject: false, editorReady: true, saveProgram() {},
  }));
  assert.doesNotMatch(renderSave(undefined), /Save/);
  assert.match(renderToString(createElement(SaveButton, {
    userId: 'user-1', project: { author_id: 'user-1' },
    savingProject: false, editorReady: true, saveProgram() {},
  })), /Save/);
});

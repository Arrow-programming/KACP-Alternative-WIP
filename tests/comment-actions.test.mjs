import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createComment, removeComment, updateComment, setCommentPin } from '../src/lib/comment-actions.js';

const session = { user: { id: 'author' } };

function clients() {
  const calls = [];
  const query = {
    insert(value) { calls.push(['insert', value]); return Promise.resolve({ error: null }); },
    delete() { calls.push(['delete']); return query; },
    update(value) { calls.push(['update', value]); return query; },
    eq(column, value) { calls.push(['eq', column, value]); return query; },
    then(resolve) { resolve({ error: null }); },
  };
  return {
    calls,
    supabase: {
      from(table) { calls.push(['from', table]); return query; },
      async rpc(name, args) { calls.push(['rpc', name, args]); return { error: null }; },
    },
    async contentRequest(...args) { calls.push(['v2', ...args]); },
  };
}

test('older comments retain edit, delete and pin actions', async () => {
  const { calls, supabase, contentRequest } = clients();
  const comment = { id: 'old', is_pinned: false };
  await updateComment(comment, 'changed', session, supabase, contentRequest);
  await removeComment(comment, session, supabase, contentRequest);
  await setCommentPin(comment, session, supabase, contentRequest);
  assert.deepEqual(calls, [
    ['from', 'project_comments'], ['update', { body: 'changed' }], ['eq', 'id', 'old'],
    ['from', 'project_comments'], ['delete'], ['eq', 'id', 'old'],
    ['rpc', 'set_project_comment_pin', { p_comment_id: 'old', p_is_pinned: true }],
  ]);
});

test('replies to older comments stay with their parent', async () => {
  const { calls, supabase, contentRequest } = clients();
  await createComment({ projectId: 'project', parent: { id: 'old' }, category: 'tips',
    body: 'reply', session, supabase, contentRequest });
  assert.deepEqual(calls, [
    ['from', 'project_comments'],
    ['insert', { project_id: 'project', author_id: 'author', parent_id: 'old', category: 'tips', body: 'reply' }],
  ]);
});

test('newer comments keep their V2 actions', async () => {
  const { calls, supabase, contentRequest } = clients();
  const comment = { id: 'new', source: 'v2', is_pinned: false };
  await createComment({ projectId: 'project', parent: comment, category: 'tips',
    body: 'reply', session, supabase, contentRequest });
  await updateComment(comment, 'changed', session, supabase, contentRequest);
  await removeComment(comment, session, supabase, contentRequest);
  await setCommentPin(comment, session, supabase, contentRequest);
  assert.deepEqual(calls, [
    ['v2', '/api/v2/projects/project/comments', { method: 'POST', session,
      body: { parentId: 'new', category: 'tips', body: 'reply' } }],
    ['v2', '/api/v2/comments/new', { method: 'PATCH', session, body: { body: 'changed' } }],
    ['v2', '/api/v2/comments/new', { method: 'DELETE', session }],
    ['v2', '/api/v2/comments/new/pin', { method: 'PUT', session, body: { pinned: true } }],
  ]);
});

test('legacy write errors reach the UI caller', async () => {
  const failing = { from: () => ({ update: () => ({ eq: async () => ({ error: { message: 'not allowed' } }) }) }) };
  await assert.rejects(updateComment({ id: 'old' }, 'body', session, failing, () => {}), /not allowed/);
});

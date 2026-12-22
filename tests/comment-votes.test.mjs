import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saveCommentVote } from '../src/lib/comment-votes.js';

const session = { user: { id: 'viewer' } };

function legacyClient() {
  const calls = [];
  const query = {
    delete() { calls.push(['delete']); return query; },
    update(value) { calls.push(['update', value]); return query; },
    insert(value) { calls.push(['insert', value]); return Promise.resolve({ error: null }); },
    eq(column, value) { calls.push(['eq', column, value]); return query; },
    then(resolve) { resolve({ error: null }); },
  };
  return {
    calls,
    supabase: { from(table) {
      assert.equal(table, 'project_comment_votes');
      return query;
    } },
  };
}

test('older comments retain Supabase vote writes during migration', async () => {
  const { calls, supabase } = legacyClient();
  await saveCommentVote({ id: 'old', author_id: 'author', project_comment_votes: [] },
    1, session, supabase, () => { throw new Error('V2 must not handle old comments'); });
  assert.deepEqual(calls[0], ['insert', { comment_id: 'old', user_id: 'viewer', value: 1 }]);
});

test('older votes can change and be removed', async () => {
  const { calls, supabase } = legacyClient();
  const comment = { id: 'old', author_id: 'author', project_comment_votes: [{ value: 1 }] };
  await saveCommentVote(comment, -1, session, supabase, () => {});
  assert.deepEqual(calls[0], ['update', { value: -1 }]);
  calls.length = 0;
  await saveCommentVote(comment, 1, session, supabase, () => {});
  assert.deepEqual(calls[0], ['delete']);
});

test('newer comments use the V2 vote endpoint', async () => {
  const calls = [];
  await saveCommentVote({ id: 'new', author_id: 'author', source: 'v2' }, 1, session,
    { from() { throw new Error('Supabase must not handle V2 comments'); } },
    async (...args) => calls.push(args));
  assert.deepEqual(calls, [[
    '/api/v2/comments/new/vote', { method: 'PUT', session, body: { value: 1 } },
  ]]);
});

test('authors cannot vote on their own comments', async () => {
  await assert.rejects(saveCommentVote({ id: 'own', author_id: 'viewer' }, 1, session),
    /own comment/);
});

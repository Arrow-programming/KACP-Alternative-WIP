import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countUnreadNotificationSources, loadNotificationSources,
  markUnreadNotificationSources } from '../src/lib/notification-compat.js';

test('older notifications remain visible when V2 is unavailable', async () => {
  const result = await loadNotificationSources(
    Promise.resolve({ data: [{ id: 'old' }], error: null }),
    Promise.reject(new Error('V2 unavailable')),
  );
  assert.deepEqual(result.legacy, [{ id: 'old' }]);
  assert.deepEqual(result.fresh, []);
  assert.match(result.warning, /Newer notifications/);
});

test('newer notifications remain visible when Supabase is unavailable', async () => {
  const result = await loadNotificationSources(
    Promise.resolve({ data: null, error: { message: 'Supabase unavailable' } }),
    Promise.resolve([{ id: 'new' }]),
  );
  assert.deepEqual(result.legacy, []);
  assert.deepEqual(result.fresh, [{ id: 'new' }]);
  assert.match(result.warning, /Older notifications/);
});

test('notification badge retains the older unread count when V2 is unavailable', async () => {
  const count = await countUnreadNotificationSources(
    Promise.resolve({ count: 3, error: null }),
    Promise.reject(new Error('V2 unavailable')),
  );
  assert.equal(count, 3);
});

test('mark all read handles both sources and leaves invitations unread', async () => {
  const items = [
    { source: 'legacy', notification_type: 'comment', read_at: null },
    { source: 'v2', notification_type: 'comment', read_at: null },
    { source: 'legacy', notification_type: 'contributor_invite', read_at: null },
  ];
  const calls = [];
  await markUnreadNotificationSources(items,
    async () => { calls.push('legacy'); },
    async () => { calls.push('v2'); },
    source => { calls.push(`marked ${source}`); },
  );
  assert.deepEqual(calls, ['legacy', 'v2', 'marked legacy', 'marked v2']);
});

test('a failed source does not prevent the other source being marked read', async () => {
  const items = [
    { source: 'legacy', notification_type: 'comment', read_at: null },
    { source: 'v2', notification_type: 'comment', read_at: null },
  ];
  const marked = [];
  await assert.rejects(markUnreadNotificationSources(items,
    async () => { throw new Error('Supabase unavailable'); },
    async () => {},
    source => marked.push(source),
  ), /Supabase unavailable/);
  assert.deepEqual(marked, ['v2']);
});

/**
 * Client for the v2 content API.
 * @module lib/content-api
 */
import { countUnreadNotificationSources } from './notification-compat';

export const CONTENT_BASE = (
  import.meta.env?.VITE_PROJECT_STORAGE_URL
  || (import.meta.env?.DEV ? '/__project-storage' : 'https://storage.clovercode.org')
).replace(/\/$/, '');

/**
 * Calls the API and parses the JSON reply. For anything other than GET, the token comes
 * from a fresh Supabase session and the passed `session` is ignored.
 * @param {string} path
 * @param {Object} [options] `method`, `body`, `session` and `signal`.
 * @returns {Promise<?Object>} Null for a 204 reply.
 * @throws {Error} If signed out when writing, or the request fails.
 */
export async function contentRequest(path, { method = 'GET', body, session, signal } = {}) {
  let token = session?.access_token;
  if (method !== 'GET') {
    const { supabase } = await import('./supabase');
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session) throw new Error('Sign in before saving.');
    token = data.session.access_token;
  }
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method === 'POST') headers['Idempotency-Key'] = crypto.randomUUID();
  const response = await fetch(`${CONTENT_BASE}${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal,
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(detail?.error?.message || `Storage request failed (${response.status}).`);
  }
  return response.status === 204 ? null : response.json();
}

/**
 * URL-encodes an ID.
 * @param {string} value
 * @returns {string}
 */
export const contentId = value => encodeURIComponent(value);

/**
 * Adds v2 votes to each project's `vote_count`, in batches of 100.
 * @param {Object[]} projects
 * @param {Object} [options] `signal`.
 * @returns {Promise<Object[]>}
 */
export async function withCurrentVoteCounts(projects, { signal } = {}) {
  const ids = [...new Set(projects.filter(project => project.is_published !== false)
    .map(project => project.id))];
  if (ids.length === 0) return projects;
  const additions = {};
  for (let start = 0; start < ids.length; start += 100) {
    const batch = ids.slice(start, start + 100);
    const result = await contentRequest(`/api/v2/projects/vote-additions?ids=${batch.join(',')}`, { signal });
    Object.assign(additions, result.additions);
  }
  return projects.map(project => ({ ...project,
    vote_count: (project.vote_count ?? 0) + (additions[project.id] ?? 0) }));
}

/**
 * Unread notifications across both stores.
 * @param {string} userId
 * @param {Object} session
 * @returns {Promise<number>}
 */
export async function allUnreadCount(userId, session) {
  const { supabase } = await import('./supabase');
  const legacyUnreads = Promise.all([
    supabase.from('project_notifications').select('id', { count: 'exact', head: true })
      .eq('recipient_id', userId).is('read_at', null),
    
    supabase.from('mod_notifications').select('id', { count: 'exact', head: true })
      .eq('recipient_id', userId).is('read_at', null),
  ])
  return countUnreadNotificationSources(
    legacyUnreads,
    contentRequest('/api/v2/me/notifications/unread-count', { session }),
  );
}

/**
 * Follows `nextCursor` until every page is loaded.
 * @param {string} path
 * @param {Object} session
 * @param {Object} [options] `signal`.
 * @returns {Promise<Array>} All items.
 */
export async function contentPages(path, session, { signal } = {}) {
  const items = [];
  let cursor = null;
  do {
    const join = path.includes('?') ? '&' : '?';
    const page = await contentRequest(`${path}${join}limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      { session, signal });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}

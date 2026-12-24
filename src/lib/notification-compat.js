/**
 * Merges notifications from the older (Supabase) and newer (v2) stores.
 * @module lib/notification-compat
 */
/**
 * Loads both sources. One failing gives a warning rather than an error.
 * @param {Promise<Object>} legacyRequest Supabase query.
 * @param {Promise<Array>} freshRequest v2 request.
 * @returns {Promise<Object>} `legacy`, `fresh` and `warning`.
 * @throws {Error} Only if both sources fail.
 */
export async function loadNotificationSources(legacyRequest, freshRequest) {
  const [legacyResult, freshResult] = await Promise.allSettled([legacyRequest, freshRequest]);
  const legacyError = legacyResult.status === 'rejected'
    ? legacyResult.reason : legacyResult.value.error;
  const freshError = freshResult.status === 'rejected' ? freshResult.reason : null;
  if (legacyError && freshError) {
    throw new Error('Could not load notifications from either storage source.');
  }
  console.log(legacyError)
  return {
    legacy: legacyError ? [] : legacyResult.value.data ?? [],
    fresh: freshError ? [] : freshResult.value,
    warning: legacyError ? 'Older notifications are temporarily unavailable.'
      : freshError ? 'Newer notifications are temporarily unavailable.' : '',
  };
}

/**
 * Adds the unread counts. A failed source counts as 0.
 * @param {Array<Promise<Object>>} legacyRequest
 * @param {Promise<Object>} freshRequest
 * @returns {Promise<number>}
 * @throws {Error} If both sources fail.
 */
export async function countUnreadNotificationSources(legacyRequest, freshRequest) {
  const [legacyResult, freshResult] = await Promise.allSettled([legacyRequest, freshRequest]);
  const legacyCount = legacyResult?.value?.[0].count + legacyResult?.value?.[1].count;
  const legacyError = legacyResult.status === 'rejected'
    ? legacyResult.reason : legacyResult.value.error;
  const freshError = freshResult.status === 'rejected' ? freshResult.reason : null;
  if (legacyError && freshError) {
    throw new Error('Could not count notifications from either storage source.');
  }
  return (legacyError ? 0 : legacyCount)
    + (freshError ? 0 : freshResult.value.count ?? 0);
}

/**
 * Marks as read only the sources that have unread items. Contributor invites are ignored.
 * @param {Object[]} items
 * @param {Function} markLegacy
 * @param {Function} markV2
 * @param {Function} onMarked Called with 'legacy' or 'v2' for each success.
 * @returns {Promise<void>}
 * @throws {Error} Combined messages of any failures.
 */
export async function markUnreadNotificationSources(items, markLegacy, markV2, onMarked) {
  const sources = ['legacy', 'v2'].filter(source => items.some(item =>
    item.source === source && !item.read_at && item.notification_type !== 'contributor_invite'));
  const results = await Promise.allSettled(sources.map(source =>
    source === 'legacy' ? markLegacy() : markV2()));
  const errors = [];
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') onMarked(sources[index]);
    else errors.push(result.reason instanceof Error ? result.reason.message : String(result.reason));
  });
  if (errors.length) throw new Error(errors.join(' '));
}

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

export async function countUnreadNotificationSources(legacyRequest, freshRequest) {
  const [legacyResult, freshResult] = await Promise.allSettled([legacyRequest, freshRequest]);
  const legacyError = legacyResult.status === 'rejected'
    ? legacyResult.reason : legacyResult.value.error;
  const freshError = freshResult.status === 'rejected' ? freshResult.reason : null;
  if (legacyError && freshError) {
    throw new Error('Could not count notifications from either storage source.');
  }
  return (legacyError ? 0 : legacyResult.value.count ?? 0)
    + (freshError ? 0 : freshResult.value.count ?? 0);
}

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

/**
 * Loading a project with access checks.
 * @module lib/loadProject
 */
import { getSharedCode, shareProjectCode } from './sharedCode.js';
import { getProjectCode, isStoredProject } from './project-storage.js';

/**
 * Thrown when a project is missing or the viewer may not see it. Both cases look
 * the same, so private projects are not revealed.
 */
export class ProjectNotFoundError extends Error {
  constructor() {
    super('Project not found');
    this.name = 'ProjectNotFoundError';
  }
}

/**
 * Whether an error from Supabase or storage should be treated as "not found".
 *
 * @param {Object} [error] Has an optional `status` or `code`.
 * @returns {boolean}
 */
function unavailable(error) {
  return [401, 403, 404].includes(Number(error?.status))
    || ['42501', '22P02', 'PGRST116'].includes(error?.code);
}

/**
 * Loads a project row with its author, contributors and code. Unpublished projects
 * are only returned to their author or a contributor.
 *
 * @param {object} client Supabase client.
 * @param {string} id Project ID.
 * @param {string} [userId] Signed-in user's ID.
 * @param {Function} [loadCode] Code loader; replaceable in tests.
 * @param {Object} [options] `deferDetails` omits optional profile joins from the initial request.
 * @returns {Promise<object>} The row, plus `canvas_width`, `canvas_height` and
 *   `code_storage` ('spektor' or 'supabase').
 * @throws {ProjectNotFoundError} If the project is missing or not accessible.
 * @throws {Error} For other loading failures.
 */
export async function loadProject(client, id, userId, loadCode = getProjectCode, { deferDetails = false, prefetchCode } = {}) {
  if (!id) throw new ProjectNotFoundError();
  // Ask for published code while the row loads. It is used only if the row says it applies,
  // and a failure here just means the normal request below runs.
  const early = prefetchCode?.(id).catch(() => null);
  const { data, error, status } = await client.from('projects')
    .select(deferDetails
      ? 'id,title,author_id,is_published,is_hidden,vote_count,tags,created_at,updated_at,code,project_contributors(user_id)'
      : 'id,title,author_id,is_published,is_hidden,vote_count,tags,created_at,updated_at,code,profiles(id,username,avatar_url,project_moderators(role)),project_contributors(user_id,profiles(id,username,avatar_url))')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    if (unavailable(error) || unavailable({ status })) throw new ProjectNotFoundError();
    throw new Error(error.message || 'Could not load this project.');
  }
  if (!data || (!data.is_published && data.is_hidden !== false && data.author_id !== userId
    && !(data.project_contributors ?? []).some(contributor => contributor.user_id === userId))) {
    throw new ProjectNotFoundError();
  }

  try {
    const stored = isStoredProject(data.code);
    let session = null;
    const member = data.author_id === userId
      || (data.project_contributors ?? []).some(contributor => contributor.user_id === userId);
    // Visitors to an unpublished program read the Supabase copy, not the storage server.
    const shared = stored && !data.is_published && !member;
    if (stored && !data.is_published && member) {
      const auth = await client.auth.getSession();
      if (auth.error) throw auth.error;
      session = auth.data.session;
      if (!session) throw new ProjectNotFoundError();
    }
    const code = shared ? await getSharedCode(client, data.id)
      : (stored && data.is_published && await early) || await loadCode(data, session);
    // Keeps the copy current, and creates it for drafts saved before copies existed.
    if (stored && !data.is_published && member) shareProjectCode(client, data.id, code);
    return {
      ...data,
      ...(deferDetails ? { detailsLoading: true } : {}),
      canvas_width: code?.canvasWidth,
      canvas_height: code?.canvasHeight,
      code,
      code_storage: stored ? 'spektor' : 'supabase',
    };
  } catch (error) {
    if (unavailable(error)) throw new ProjectNotFoundError();
    throw error;
  }
}
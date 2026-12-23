import { getProjectCode, isStoredProject } from './project-storage.js';

export class ProjectNotFoundError extends Error {
  constructor() {
    super('Project not found');
    this.name = 'ProjectNotFoundError';
  }
}

function unavailable(error) {
  return [401, 403, 404].includes(Number(error?.status))
    || ['42501', '22P02', 'PGRST116'].includes(error?.code);
}

export async function loadProject(client, id, userId, loadCode = getProjectCode) {
  if (!id) throw new ProjectNotFoundError();
  const { data, error, status } = await client.from('projects')
    .select('id,title,author_id,is_published,vote_count,tags,created_at,updated_at,code,profiles(id,username,avatar_url,project_moderators(role)),project_contributors(user_id,profiles(id,username,avatar_url))')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    if (unavailable(error) || unavailable({ status })) throw new ProjectNotFoundError();
    throw new Error(error.message || 'Could not load this project.');
  }
  if (!data || (!data.is_published && data.author_id !== userId
    && !(data.project_contributors ?? []).some(contributor => contributor.user_id === userId))) {
    throw new ProjectNotFoundError();
  }

  try {
    const stored = isStoredProject(data.code);
    let session = null;
    if (stored && !data.is_published) {
      const auth = await client.auth.getSession();
      if (auth.error) throw auth.error;
      session = auth.data.session;
      if (!session) throw new ProjectNotFoundError();
    }
    const code = await loadCode(data, session);
    return {
      ...data,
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
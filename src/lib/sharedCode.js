/**
 * Copies of unpublished code kept in Supabase. The storage server only returns unpublished
 * code to the author and contributors, so other visitors read this copy instead.
 * @module lib/sharedCode
 */
const TABLE = 'project_shared_code';

/**
 * Updates the copy. A failure is only logged, so it never blocks saving or opening.
 * @param {Object} client Supabase client.
 * @param {string} projectId
 * @param {object} code
 */
export async function shareProjectCode(client, projectId, code) {
  try {
    const { error } = await client.from(TABLE).upsert({ project_id: projectId, code });
    if (error) throw error;
  } catch (error) {
    console.warn('Could not share the program code:', error);
  }
}

/**
 * @param {Object} client Supabase client.
 * @param {string} projectId
 * @returns {Promise<object>} The copied code.
 * @throws {Error} With status 404 if there is no readable copy.
 */
export async function getSharedCode(client, projectId) {
  const { data, error } = await client.from(TABLE).select('code').eq('project_id', projectId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw Object.assign(new Error('No shared copy of this program yet.'), { status: 404 });
  return data.code;
}

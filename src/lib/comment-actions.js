/**
 * Creating and changing comments in either store.
 * @module lib/comment-actions
 */
/**
 * Posts a comment. Replies to older comments go to Supabase; everything else to the v2 API.
 * @param {Object} options `projectId`, `parent`, `category`, `body`, `session`, `supabase` and `contentRequest`.
 * @returns {Promise<void>}
 */
export async function createComment({ projectId, parent, category, body, session, supabase, contentRequest }) {
  if (parent && parent.source !== 'v2') {
    const { error } = await supabase.from('project_comments').insert({
      project_id: projectId, author_id: session.user.id,
      parent_id: parent.id, category, body,
    });
    if (error) throw new Error(error.message);
    return;
  }
  await contentRequest(`/api/v2/projects/${encodeURIComponent(projectId)}/comments`, {
    method: 'POST', session,
    body: { parentId: parent?.id ?? null, category, body },
  });
}

/**
 * Deletes a comment from whichever store holds it.
 * @param {Object} comment
 * @param {Object} session
 * @param {Object} supabase
 * @param {Function} contentRequest
 * @returns {Promise<void>}
 */
export async function removeComment(comment, session, supabase, contentRequest) {
  if (comment.source === 'v2') {
    await contentRequest(`/api/v2/comments/${encodeURIComponent(comment.id)}`, {
      method: 'DELETE', session,
    });
    return;
  }
  const { error } = await supabase.from('project_comments').delete().eq('id', comment.id);
  if (error) throw new Error(error.message);
}

/**
 * Edits a comment's text.
 * @param {Object} comment
 * @param {string} body
 * @param {Object} session
 * @param {Object} supabase
 * @param {Function} contentRequest
 * @returns {Promise<void>}
 */
export async function updateComment(comment, body, session, supabase, contentRequest) {
  if (comment.source === 'v2') {
    await contentRequest(`/api/v2/comments/${encodeURIComponent(comment.id)}`, {
      method: 'PATCH', session, body: { body },
    });
    return;
  }
  const { error } = await supabase.from('project_comments').update({ body }).eq('id', comment.id);
  if (error) throw new Error(error.message);
}

/**
 * Toggles whether a comment is pinned.
 * @param {Object} comment
 * @param {Object} session
 * @param {Object} supabase
 * @param {Function} contentRequest
 * @returns {Promise<void>}
 */
export async function setCommentPin(comment, session, supabase, contentRequest) {
  if (comment.source === 'v2') {
    await contentRequest(`/api/v2/comments/${encodeURIComponent(comment.id)}/pin`, {
      method: 'PUT', session, body: { pinned: !comment.is_pinned },
    });
    return;
  }
  const { error } = await supabase.rpc('set_project_comment_pin', {
    p_comment_id: comment.id, p_is_pinned: !comment.is_pinned,
  });
  if (error) throw new Error(error.message);
}

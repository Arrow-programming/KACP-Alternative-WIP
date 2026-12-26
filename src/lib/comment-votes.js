/**
 * Comment voting.
 * @module lib/comment-votes
 */
/**
 * Saves a vote. Voting the same way again removes it.
 * @param {Object} comment `source === 'v2'` selects the content API, otherwise Supabase.
 * @param {number} value 1 or -1.
 * @param {Object} session
 * @param {Object} supabase
 * @param {Function} contentRequest
 * @returns {Promise<void>}
 * @throws {Error} If voting on your own comment, or saving fails.
 */
export async function saveCommentVote(comment, value, session, supabase, contentRequest) {
  if (comment.author_id === session.user.id) {
    throw new Error('You cannot vote on your own comment.');
  }

  const currentVote = comment.project_comment_votes?.[0]?.value;
  if (comment.source === 'v2') {
    await contentRequest(`/api/v2/comments/${encodeURIComponent(comment.id)}/vote`, {
      method: currentVote === value ? 'DELETE' : 'PUT',
      session, ...(currentVote === value ? {} : { body: { value } }),
    });
    return;
  }

  let result;
  if (currentVote === value) {
    result = await supabase.from('project_comment_votes').delete()
      .eq('comment_id', comment.id).eq('user_id', session.user.id);
  } else if (currentVote === 1 || currentVote === -1) {
    result = await supabase.from('project_comment_votes').update({ value })
      .eq('comment_id', comment.id).eq('user_id', session.user.id);
  } else {
    result = await supabase.from('project_comment_votes').insert({
      comment_id: comment.id, user_id: session.user.id, value,
    });
  }
  if (result.error) throw new Error(result.error.message);
}

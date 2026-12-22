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

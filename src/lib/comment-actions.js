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

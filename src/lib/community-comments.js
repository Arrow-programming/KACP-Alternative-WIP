import { supabase } from './supabase';
import { contentId, contentPages } from './content-api';

export async function loadProjectComments(projectId, category, session) {
  let legacy = supabase.from('project_comments')
    .select('id,project_id,author_id,parent_id,category,body,upvotes,downvotes,is_pinned,pinned_at,created_at,profiles(username,avatar_url,project_moderators(role)),project_comment_votes(value)')
    .eq('project_id', projectId);
  legacy = category === 'tips_thanks'
    ? legacy.in('category', ['tips', 'thanks'])
    : legacy.eq('category', category);
  const [oldResult, fresh] = await Promise.all([
    legacy.order('created_at', { ascending: true }),
    contentPages(`/api/v2/projects/${contentId(projectId)}/comments?category=${contentId(category)}`, session),
  ]);
  if (oldResult.error) throw new Error(oldResult.error.message);

  const authors = [...new Set(fresh.map(row => row.authorId))];
  let profiles = new Map();
  if (authors.length) {
    const { data, error } = await supabase.from('profiles')
      .select('id,username,avatar_url,project_moderators(role)').in('id', authors);
    if (error) throw new Error(error.message);
    profiles = new Map((data ?? []).map(row => [row.id, row]));
  }
  const mapped = fresh.map(row => ({
    id: row.id, project_id: row.projectId, author_id: row.authorId,
    parent_id: row.parentId, category: row.category, body: row.body,
    upvotes: row.upvotes, downvotes: row.downvotes,
    is_pinned: row.isPinned, pinned_at: row.pinnedAt,
    created_at: row.createdAt, profiles: profiles.get(row.authorId) ?? null,
    project_comment_votes: row.viewerVote === null ? [] : [{ value: row.viewerVote }],
    source: 'v2',
  }));
  return [...(oldResult.data ?? []), ...mapped]
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

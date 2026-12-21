import express from "express";
import { supabase, authSupabase } from "../lib/supabase.js";
import { genericGet, genericPost } from "../lib/generic-api.js";

const router = express.Router();

router.post("/api/post-generate-upload-url-reqauth", genericPost(["kind", "type", "size"], ({ kind, type, size }, authToken) => authSupabase(authToken)
  .functions.invoke('s3-upload-url', { body: { kind, contentType: type, size } })
));

router.get("/api/get-proj-info-reqauth", genericGet(["id"], ({ id }, authToken) => authSupabase(authToken)
  .from('projects')
  .select('id,title,author_id,is_published,vote_count,tags,created_at,updated_at,code,profiles(id,username,avatar_url,project_moderators(role)),project_contributors(user_id,profiles(id,username,avatar_url))')
  .eq('id', id)
  .maybeSingle()
));

router.get("/api/get-proj-contribs-reqauth", genericGet(["projectId"], ({ projectId }, authToken) => authSupabase(authToken)
  .from('project_contributors')
  .select('user_id,profiles(id,username,avatar_url)')
  .eq('project_id', projectId)
  .order('created_at', { ascending: true })
));

router.get("/api/get-profile-for-contrib-invite", genericGet(["username"], ({ username }) => supabase
  .from('profiles')
  .select('id,username,avatar_url')
  .ilike('username', username)
  .maybeSingle()
));

router.post("/api/post-contrib-invite-reqauth", genericPost(["recipientId", "actorId", "projectId"], ({ recipientId, actorId, projectId }, authToken) => {
  const result = authSupabase(authToken)
    .from('project_notifications')
    .insert({
      recipient_id: recipientId,
      actor_id: actorId,
      project_id: projectId,
      comment_id: null,
      notification_type: 'contributor_invite',
    });
  return result;
}));

router.post("/api/post-remove-proj-contrib-reqauth", genericPost(["projectId", "userId"], ({ projectId, userId }, authToken) => authSupabase(authToken)
  .from('project_contributors')
  .delete()
  .eq('project_id', projectId)
  .eq('user_id', userId)
));

router.get("/api/get-proj-info-spinoffs", genericGet(["id"], ({ id }) => supabase
  .from('projects')
  .select('id,title,author_id,created_at,thumbnail:code->>thumbnail,profiles(username)')
  .eq('parent_project_id', id)
  .eq('is_published', true)
  .order('created_at', { ascending: false })
));

router.get("/api/get-proj-discns", genericGet(["id", "discussionTab"], ({ id, discussionTab }) => {
  let query = supabase.from('project_comments')
    .select('id,project_id,author_id,parent_id,category,body,upvotes,downvotes,created_at,profiles(username,avatar_url,project_moderators(role)),project_comment_votes(value)')
    .eq('project_id', id);
  query = discussionTab === 'tips_thanks'
    ? query.in('category', ['tips', 'thanks'])
    : query.eq('category', discussionTab);

  return query.order('created_at', { ascending: true })
}));

router.get("/api/get-am-proj-mod-reqauth", genericGet([], (_, authToken) => authSupabase(authToken).rpc('is_project_moderator')));

router.get("/api/get-am-voting-proj-reqauth", genericGet(["projectId", "userId"], ({ projectId, userId }, authToken) => authSupabase(authToken)
  .from('project_votes')
  .select('project_id')
  .eq('project_id', projectId)
  .eq('user_id', userId)
  .maybeSingle()
))

router.get("/api/get-am-faving-proj-reqauth", genericGet(["projectId", "userId"], ({ projectId, userId }, authToken) => authSupabase(authToken)
  .from('project_favorites')
  .select('project_id')
  .eq('project_id', projectId)
  .eq('user_id', userId)
  .maybeSingle()
));

router.post("/api/post-am-faving-proj-reqauth", genericPost(["projectId", "userId", "value"], ({ projectId, userId, value }, authToken) => {
  if (typeof value !== "boolean") throw "Invalid body param 'value'; expected boolean";

  const query = authSupabase(authToken).from('project_favorites');
  return (
    value
    ? query.insert({ project_id: projectId, user_id: userId })
    : query
        .delete()
        .eq('project_id', projectId)
        .eq('user_id', userId)
  );
}));

router.post("/api/post-am-voting-up-proj-reqauth", genericPost(["projectId", "userId"], ({ projectId, userId }, authToken) => authSupabase(authToken)
  .from('project_votes')
  .insert({ project_id: projectId, user_id: userId })
))

router.post("/api/post-proj-discn-reqauth", genericPost(["projectId", "userId", "parentId", "category", "body"], ({ projectId, userId, parentId, category, body }, authToken) => authSupabase(authToken)
  .from('project_comments').insert({
    project_id: projectId,
    author_id: userId,
    parent_id: parentId,
    category,
    body
  })
));

const allowedValues = [-1, 0, 1];
router.post("/api/post-proj-discn-vote-reqauth", genericPost(["commentId", "userId", "value"], ({ commentId, userId, value }, authToken) => {
  if (!allowedValues.includes(value)) throw `Invalid body param 'value'; expected one of: ${allowedValues}`;

  const query = authSupabase(authToken).from('project_comment_votes');
  return (
    value === 0
    ? query
      .delete()
      .eq('comment_id', commentId)
      .eq('user_id', userId)
    : query.upsert({ comment_id: commentId, user_id: userId, value }, { onConflict: "comment_id,user_id" })
  )
}));

router.post("/api/post-proj-discn-del-reqauth", genericPost(["id"], ({ id }, authToken) => authSupabase(authToken)
  .from('project_comments')
  .delete()
  .eq('id', id)
));

router.post("/api/post-proj-discn-edit-reqauth", genericPost(["id", "body"], ({ id, body }, authToken) => authSupabase(authToken)
  .from('project_comments')
  .update({ body })
  .eq('id', id)
));

router.post("/api/post-proj-create-reqauth", genericPost(["fields", "projectId", "userId", "codeMetadata"], ({ fields, projectId, userId, codeMetadata }, authToken) => authSupabase(authToken)
  .from('projects')
  .insert({ ...fields, id: projectId, author_id: userId, code: codeMetadata, is_published: false })
  .select('id')
  .single()
));

router.post("/api/post-proj-settings-reqauth", genericPost(["title", "isPublished", "tag", "projectId", "userId", "codeMetadata"], ({ title, isPublished, tag, projectId, userId, codeMetadata }, authToken) => {
  const update = { title, is_published: isPublished, tags: tag };
  if (codeMetadata !== null) update.code = codeMetadata;

  return authSupabase(authToken)
    .from('projects')
    .update(update)
    .eq('id', projectId)
    .eq('author_id', userId)
    .select('id,title,is_published')
    .maybeSingle();
}));

router.post("/api/post-proj-edit-reqauth", genericPost(["title", "projectId", "userId", "codeMetadata"], ({ title, projectId, userId, codeMetadata }, authToken) => authSupabase(authToken)
  .from('projects')
  .update({ title, code: codeMetadata })
  .eq('id', projectId)
  .eq('author_id', userId)
  .select('id')
  .maybeSingle()
));

router.post("/api/post-proj-del-reqauth", genericPost(["projectId", "userId"], ({ projectId, userId }, authToken) => authSupabase(authToken)
  .from('projects')
  .delete()
  .eq('id', projectId)
  .eq('author_id', userId)
  .select('id')
  .maybeSingle()
));

export default router;
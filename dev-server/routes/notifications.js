import express from "express";
import { supabase, authSupabase } from "../lib/supabase.js";
import { genericGet, genericPost } from "../lib/generic-api.js";

const router = express.Router();

router.get("/api/get-own-notifs-reqauth", genericGet(["id"], ({ id }, authToken) => authSupabase(authToken)
  .from('project_notifications')
  .select('id,actor_id,project_id,comment_id,notification_type,created_at,read_at')
  .eq('recipient_id', id)
  .order('created_at', { ascending: false })
  .limit(100)
));

router.get("/api/get-own-notifs-count-reqauth", genericGet(["id"], ({ id }, authToken) => authSupabase(authToken)
  .from('project_notifications')
  .select('id', { count: 'exact', head: true })
  .eq('recipient_id', id)
  .is('read_at', null)
))

router.get("/api/get-profiles-for-notifs", genericGet(["ids"], ({ ids }) => supabase
  .from('profiles')
  .select('id,username,avatar_url')
  .in('id', JSON.parse(ids))
));

router.get("/api/get-projs-for-notifs", genericGet(["ids"], ({ ids }) => supabase
  .from('projects')
  .select('id,title')
  .in('id', JSON.parse(ids))
));

router.get("/api/get-discns-for-notifs", genericGet(["ids"], ({ ids }) => supabase
  .from('project_comments')
  .select('id,body,category')
  .in('id', JSON.parse(ids))
));

router.get("/api/get-own-contrib-projects-for-notifs-reqauth", genericGet(["userId", "projectIds"], ({ userId, projectIds }, authToken) => authSupabase(authToken)
  .from('project_contributors')
  .select('project_id')
  .eq('user_id', userId)
  .in('project_id', JSON.parse(projectIds))
));

router.post("/api/post-contrib-invite-accept-reqauth", genericPost(["projectId", "userId"], async ({ projectId, userId }, authToken) => {
  const result = await authSupabase(authToken)
    .from('project_contributors')
    .insert({ project_id: projectId, user_id: userId });
  if (result.error?.code === '23505') return { data: null, error: null };
  return result;
}));

router.post("/api/post-own-notif-read-reqauth", genericPost(["id", "readAt"], ({ id, readAt }, authToken) => authSupabase(authToken)
  .from('project_notifications')
  .update({ read_at: readAt })
  .eq('id', id)
));

router.post("/api/post-own-notifs-all-read-reqauth", genericPost(["id", "readAt"], ({ id, readAt }, authToken) => authSupabase(authToken)
  .from('project_notifications')
  .update({ read_at: readAt })
  .eq('recipient_id', id)
  .neq('notification_type', 'contributor_invite')
  .is('read_at', null)
));

export default router;
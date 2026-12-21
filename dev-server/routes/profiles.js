import express from "express";
import { supabase, authSupabase } from "../lib/supabase.js";
import { genericGet, genericPost } from "../lib/generic-api.js";

const router = express.Router();

router.get("/api/get-profile", genericGet(["id"], ({ id }) => supabase
  .from('profiles')
  .select('id,username,bio,avatar_url,project_moderators(role)')
  .eq('id', id)
  .maybeSingle()
));

router.get("/api/get-profiles-uname-like", genericGet(["pattern", "limit"], ({ pattern, limit }) => {
  const limitInt = parseInt(limit);
  if (Number.isNaN(limitInt)) throw "Invalid param 'limit'; expected integer";
  return (
    supabase
      .from('profiles')
      .select('id,username,bio,avatar_url')
      .ilike('username', pattern)
      .limit(limitInt)
  )
}));

router.get("/api/get-profile-subs", genericGet(["id"], ({ id }) => supabase
  .rpc('get_profile_subscription', { profile_id: id })
));

router.get("/api/get-projs-for-profile", genericGet(["id"], ({ id }) => supabase
  .from('projects')
  .select('id,title,is_published,vote_count,tags,created_at,thumbnail:code->>thumbnail')
  .eq('author_id', id)
  .eq('is_published', true)
  .order('created_at', { ascending: false })
));

router.get("/api/get-own-projs-for-profile-reqauth", genericGet(["id"], ({ id }, authToken) => authSupabase(authToken)
  .from('projects')
  .select('id,title,is_published,vote_count,tags,created_at,thumbnail:code->>thumbnail')
  .eq('author_id', id)
  .order('created_at', { ascending: false })
));

router.get("/api/get-contrib-projs-for-profile-reqauth", genericGet(["id"], async ({ id }, authToken) => authSupabase(authToken)
  .from('project_contributors')
  .select('project_id')
  .eq('user_id', id)
  .order('created_at', { ascending: false })
));

router.get("/api/get-contrib-projs-info-reqauth", genericGet(["ids"], async ({ ids, sameUser }, authToken) => {
  const query = authSupabase(authToken)
    .from('projects')
    .select('id,title,is_published,vote_count,created_at,thumbnail:code->>thumbnail')
    .in('id', JSON.parse(ids))
    .order('created_at', { ascending: false });
  
  return sameUser ? query : query.eq('is_published', true);
}));

router.get("/api/get-own-favd-projs-reqauth", genericGet(["id"], ({ id }, authToken) => authSupabase(authToken)
  .from('project_favorites')
  .select('project_id')
  .eq('user_id', id)
  .order('created_at', { ascending: false })
));

router.get("/api/get-projs-thumbnails", genericGet(["favoriteIds"], ({ favoriteIds }) => supabase
  .from('projects')
  .select('id,title,is_published,vote_count,tags,created_at,thumbnail:code->>thumbnail')
  .in('id', JSON.parse(favoriteIds))
  .eq('is_published', true)
));

router.post("/api/post-sub-to-profile-reqauth", genericPost(["subscriber_id", "profile_id"], ({ subscriber_id, profile_id }, authToken) => authSupabase(authToken)
  .rpc('subscribe_to_profile', { subscriber_id, profile_id })
));

export default router;
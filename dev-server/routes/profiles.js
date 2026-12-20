import express from "express";
import { supabase, authSupabase } from "../lib/supabase.js";
import { genericGet } from "../lib/generic-api.js"

const router = express.Router();

router.get("/api/get-profile", genericGet(["id"], ({ id }) => supabase
  .from('profiles')
  .select('id,username,bio,avatar_url,project_moderators(role)')
  .eq('id', id)
  .maybeSingle()
));
router.get("/api/get-profile-subs", genericGet(["id"], ({ id }) => supabase
  .rpc('get_profile_subscription', { profile_id: id })
));

router.get("/api/get-projs-for-profile", genericGet(["id"], ({ id }) => supabase
  .from('projects')
  .select('id,title,is_published,vote_count,created_at,thumbnail:code->>thumbnail')
  .eq('author_id', id)
  .eq('is_published', true)
  .order('created_at', { ascending: false })
));

router.get("/api/get-own-projs-for-profile-reqauth", genericGet(["id"], ({ id }, authToken) => authSupabase(authToken)
  .from('projects')
  .select('id,title,is_published,vote_count,created_at,thumbnail:code->>thumbnail')
  .eq('author_id', id)
  .order('created_at', { ascending: false })
));

export default router;
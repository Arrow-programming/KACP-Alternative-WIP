import express from "express";
import { supabase, authSupabase } from "../lib/supabase.js";
import { genericGet, genericPost } from "../lib/generic-api.js";

const router = express.Router();

router.get("/api/get-uname-check-unique", genericGet(["username", "id"], ({ username, id }) => supabase
  .from('profiles')
  .select('id')
  .ilike('username', username.replace(/[\\%_]/g, '\\$&'))
  .neq('id', id)
  .limit(1)
));

router.post("/api/post-profile-update-reqauth", genericPost(["username", "bio", "avatar_url", "id"], ({ username, bio, avatar_url, id }, authToken) => authSupabase(authToken)
  .from('profiles')
  .update({
    username,
    bio: bio.trim(),
    avatar_url,
  })
  .eq('id', id)
  .select('id')
  .single()
));

export default router;
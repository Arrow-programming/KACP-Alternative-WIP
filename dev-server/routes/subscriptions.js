import express from "express";
import { supabase, authSupabase } from "../lib/supabase.js";
import { genericGet, genericPost } from "../lib/generic-api.js";

const router = express.Router();

router.get("/api/get-am-subbing-to-reqauth", genericGet(["userId"], ({ userId }, authToken) => authSupabase(authToken)
  .from('profile_subscriptions')
  .select('created_at,profile:profiles!profile_subscriptions_profile_id_fkey(id,username,avatar_url)')
  .eq('subscriber_id', userId)
  .order('created_at', { ascending: false })
));

router.post("/api/post-unsub-from-profile-reqauth", genericPost(["userId", "profileId"], ({ userId, profileId }, authToken) => authSupabase(authToken)
  .rpc('unsubscribe_from_profile', {
    subscriber_id: userId,
    profile_id: profileId
  })
));

export default router;
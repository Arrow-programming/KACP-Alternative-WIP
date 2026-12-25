/**
 * Shared Supabase client, configured from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
 * @module lib/supabase
 */
import { createClient } from '@supabase/supabase-js';
import { clockSafeFetch, ignoreRedirectExpiry } from './authClock';

ignoreRedirectExpiry();

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  { global: { fetch: clockSafeFetch } }
);
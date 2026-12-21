import { createClient } from '@supabase/supabase-js';
import dotenv from "dotenv";
import e from 'express';

dotenv.config({ path: '.env.local' });

export const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.VITE_SUPABASE_ANON_KEY
);

export function authSupabase(authToken) {
  if (authToken) return createClient(
    process.env.VITE_SUPABASE_URL,
    process.env.VITE_SUPABASE_ANON_KEY,
    { global: { headers: { Authorization: `Bearer ${authToken}` } } }
  ); else return supabase;
}
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';

/*
 * The one Supabase client. Only src/lib/api imports it (enforced by ESLint).
 * The default auth storage key is kept, so a session saved by the old site on
 * the same domain is picked up unchanged.
 */
export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

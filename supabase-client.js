import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cfg = window.SMUS_SUPABASE_CONFIG || {};
export const supabaseConfigured = Boolean(cfg.url && cfg.anonKey && !cfg.url.includes("YOUR_") && !cfg.anonKey.includes("YOUR_"));
export let supabase = null;
export let supabaseError = null;

if (supabaseConfigured) {
  try {
    const projectUrl = new URL(cfg.url);
    if (projectUrl.protocol !== "https:" || !projectUrl.hostname.endsWith(".supabase.co")) {
      throw new Error("Use the HTTPS URL from your Supabase project's API settings.");
    }
    supabase = createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  } catch (error) {
    supabaseError = error;
  }
}

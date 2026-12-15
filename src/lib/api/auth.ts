import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { supabase } from '../supabase';
import { toError } from './errors';

export const HANDLE_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

export async function getSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw toError(error);
  return data.session;
}

export function onAuthChange(callback: (event: AuthChangeEvent, session: Session | null) => void) {
  const { data } = supabase.auth.onAuthStateChange(callback);
  return () => data.subscription.unsubscribe();
}

/** Returns the new session, or null when the address must be confirmed by email first. */
export async function signUp(email: string, password: string, handle: string): Promise<Session | null> {
  if (!HANDLE_PATTERN.test(handle)) {
    throw new Error('Trader names must be 3–20 letters, numbers, or underscores.');
  }
  const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { handle } } });
  if (error) throw toError(error);
  return data.session ?? null;
}

export async function signIn(email: string, password: string): Promise<Session> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw toError(error);
  if (!data.session) {
    throw new Error(
      'Supabase did not return a sign-in session. Check your email confirmation settings and try again.',
    );
  }
  return data.session;
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw toError(error);
}

/** Supabase's built-in mailer allows only a few emails an hour per project. */
export function isEmailRateLimit(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  return e?.code === 'over_email_send_rate_limit' || /email rate limit exceeded/i.test(e?.message ?? '');
}

import type { Session, User } from '@supabase/supabase-js';
import { createContext, useContext } from 'react';

export type AuthMode = 'create' | 'login';

export type AuthState = {
  /** False until the saved session has been read. */
  ready: boolean;
  session: Session | null;
  user: User | null;
  /** Set when the session could not be checked at all. */
  sessionError: string | null;
  dialogMode: AuthMode | null;
  openAuth: (mode?: AuthMode) => void;
  closeAuth: () => void;
  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const state = useContext(AuthContext);
  if (!state) throw new Error('useAuth must be used inside <AuthProvider>.');
  return state;
}

/** A name to show before the profile has loaded. */
export function fallbackHandle(user: User | null): string {
  const meta = (user?.user_metadata ?? {}) as { handle?: string; username?: string };
  return meta.handle || meta.username || user?.email?.split('@')[0] || 'Account';
}

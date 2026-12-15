import { useQueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useToast } from '@/components/ui';
import { getSession, onAuthChange, signOut as apiSignOut } from '@/lib/api/auth';
import { errorMessage } from '@/lib/api/errors';
import { AuthContext, type AuthMode, type AuthState } from './auth-context';
import { AuthDialog } from './AuthDialog';

/** Old links used ?auth=login to open the sign-in card. */
function initialDialogMode(): AuthMode | null {
  const params = new URLSearchParams(window.location.search);
  if (params.get('auth') !== 'login') return null;
  params.delete('auth');
  const query = params.toString();
  window.history.replaceState(
    window.history.state,
    '',
    window.location.pathname + (query ? '?' + query : '') + window.location.hash,
  );
  return 'login';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [dialogMode, setDialogMode] = useState<AuthMode | null>(initialDialogMode);
  const queryClient = useQueryClient();
  const toast = useToast();

  useEffect(() => {
    let events = 0;
    // Subscribe first, so an event during the initial read is never lost.
    const unsubscribe = onAuthChange((_event, next) => {
      events += 1;
      setSession(next);
      setReady(true);
    });
    const before = events;
    getSession()
      .then((saved) => {
        if (events === before) setSession(saved);
      })
      .catch((error: unknown) => {
        console.error('Could not check the SMUSCoin sign-in session:', error);
        setSessionError(errorMessage(error, 'Could not check your sign-in session.'));
      })
      .finally(() => setReady(true));
    return unsubscribe;
  }, []);

  const userId = session?.user.id ?? null;
  const previousUserId = useRef<string | null>(null);
  useEffect(() => {
    // Forget the previous account's cached data once it signs out or switches.
    const previous = previousUserId.current;
    if (previous && previous !== userId) {
      queryClient.removeQueries({ predicate: (query) => query.queryKey.includes(previous) });
    }
    previousUserId.current = userId;
  }, [userId, queryClient]);

  const openAuth = useCallback((mode: AuthMode = 'login') => setDialogMode(mode), []);
  const closeAuth = useCallback(() => setDialogMode(null), []);
  const signOut = useCallback(async () => {
    try {
      await apiSignOut();
      toast.show('Signed out.');
    } catch (error) {
      toast.show('Could not sign out: ' + errorMessage(error, 'unknown error'), 'error');
    }
  }, [toast]);

  const value = useMemo<AuthState>(
    () => ({
      ready,
      session,
      user: session?.user ?? null,
      sessionError,
      dialogMode,
      openAuth,
      closeAuth,
      signOut,
    }),
    [ready, session, sessionError, dialogMode, openAuth, closeAuth, signOut],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <AuthDialog mode={dialogMode} onModeChange={setDialogMode} onClose={closeAuth} />
    </AuthContext.Provider>
  );
}

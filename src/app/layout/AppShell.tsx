import { Outlet, ScrollRestoration, useNavigation } from 'react-router';
import { Notice } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { Footer } from './Footer';
import { Header } from './Header';

function DisclosureBar() {
  return (
    <div className="flex items-center justify-center gap-2.5 bg-lime px-3 py-2 text-center font-mono text-[10px] font-medium sm:text-[11px] tracking-[0.08em] text-lime-ink">
      <span
        aria-hidden
        className="inline-block size-[7px] shrink-0 rounded-full bg-[#4d913d] motion-safe:animate-pulse-dot"
      />
      Play money only. SmusBucks have no real-world value.
    </div>
  );
}

function NavigationProgress() {
  const navigation = useNavigation();
  if (navigation.state === 'idle') return null;
  return (
    <div
      role="progressbar"
      aria-label="Loading page"
      className="fixed inset-x-0 top-0 z-50 h-0.5 bg-linear-90 from-violet to-aqua motion-safe:animate-pulse"
    />
  );
}

export function AppShell() {
  const { sessionError } = useAuth();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-lime px-4 py-2 font-semibold text-lime-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        onClick={(event) => {
          // Hash links are routes here, so move focus by hand.
          event.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        Skip to content
      </a>
      <NavigationProgress />
      <DisclosureBar />
      <Header />
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1240px] flex-1 px-4 outline-none sm:px-6"
      >
        {sessionError && (
          <Notice tone="warn" className="mt-4" title="Could not check your sign-in">
            {sessionError} Public pages still work. Refresh to try again.
          </Notice>
        )}
        <Outlet />
      </main>
      <Footer />
      <ScrollRestoration />
    </div>
  );
}

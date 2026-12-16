import { NavLink, Link } from 'react-router';
import { Button, Skeleton } from '@/components/ui';
import { AccountMenu } from '@/features/account/AccountMenu';
import { BalancePill } from '@/features/account/BalancePill';
import { useAuth } from '@/features/auth/auth-context';
import { cn } from '@/lib/cn';
import { BrandImage } from './BrandImage';

const NAV_ITEMS = [
  { to: '/market', label: 'Market' },
  { to: '/portfolio', label: 'Portfolio' },
  { to: '/leaderboard', label: 'Leaderboard' },
  { to: '/notes', label: 'Notes' },
  { to: '/arcade', label: 'Arcade' },
  { to: '/rules', label: 'Rules' },
] as const;

function Wordmark() {
  return (
    <Link
      to="/"
      className="rounded-md leading-none font-bold tracking-[-0.05em] focus-visible:outline-lime"
      aria-label="SMUSCoin home"
    >
      <span className="text-[17px]">
        SMUS<span className="text-lime">COIN</span>
      </span>
      <small className="mt-1 block font-mono text-[9px] font-normal tracking-[0.13em] text-muted">
        IMAGINARY MARKETS
      </small>
    </Link>
  );
}

function AccountArea() {
  const { ready, user, openAuth } = useAuth();
  if (!ready) return <Skeleton className="h-9 w-32 rounded-full" />;
  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => openAuth('login')}>
          Sign in
        </Button>
        <Button variant="primary" size="sm" className="max-[419px]:hidden" onClick={() => openAuth('create')}>
          Create account
        </Button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <BalancePill className="max-sm:hidden" />
      <AccountMenu />
    </div>
  );
}

export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-lg">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-7 gap-y-2 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <Link
            to="/beauty"
            className="group block rounded-[10px] leading-none focus-visible:outline-lime"
            aria-label="Open the beauty page"
          >
            <BrandImage className="size-[38px] rounded-[10px] transition-[transform,border-color] duration-200 group-hover:border-lime motion-safe:group-hover:scale-105" />
          </Link>
          <Wordmark />
        </div>

        <nav
          aria-label="Main"
          className="order-3 -mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 pb-1 [scrollbar-width:thin] sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:order-none lg:mx-0 lg:w-auto lg:overflow-visible lg:p-0"
        >
          <ul className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    cn(
                      'block rounded-md px-3 py-2 text-[14px] font-medium whitespace-nowrap transition-colors',
                      isActive ? 'bg-lime/10 text-lime' : 'text-muted hover:text-ink',
                    )
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto">
          <AccountArea />
        </div>
      </div>
    </header>
  );
}

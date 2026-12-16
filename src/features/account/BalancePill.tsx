import { Coins } from 'lucide-react';
import { Link } from 'react-router';
import { sb } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Skeleton } from '@/components/ui';
import { useProfile } from './useProfile';

/**
 * The account's balances in the header. Shows SMUSBucks today; a second
 * balance (arcade chips, Stage 2) can be added as another segment.
 */
export function BalancePill({ className }: { className?: string }) {
  const { profile, isError } = useProfile();
  return (
    <Link
      to="/portfolio"
      className={cn(
        'inline-flex min-h-9 items-center gap-2 rounded-full border border-line bg-raised px-3 font-mono text-[13px] text-lime hover:border-lime/50',
        className,
      )}
      aria-label={profile ? `Balance ${sb(profile.cash_balance)}. Open portfolio` : 'Open portfolio'}
    >
      <Coins aria-hidden className="size-4" />
      {profile ? (
        <span>{sb(profile.cash_balance)}</span>
      ) : isError ? (
        <span className="text-bad">Unavailable</span>
      ) : (
        <Skeleton className="h-3.5 w-20" />
      )}
    </Link>
  );
}

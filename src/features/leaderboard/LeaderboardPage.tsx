import { Trophy } from 'lucide-react';
import { Card, CardHeader, EmptyState, Notice, PageHeader, Skeleton } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { useLeaderboard } from '@/features/market/hooks';
import { errorMessage } from '@/lib/api/errors';
import { cn } from '@/lib/cn';
import { sb } from '@/lib/format';

const MEDALS = ['text-lime', 'text-aqua', 'text-violet'];

export function LeaderboardPage() {
  const { user } = useAuth();
  const leaders = useLeaderboard();

  return (
    <>
      <PageHeader title="Leaderboard" description="The top 10 traders by total value." />
      <Card aria-labelledby="leaders-heading">
        <CardHeader
          id="leaders-heading"
          title="Top traders"
          description="Total value is SmusBucks plus SMUS at today’s price. It updates every 15 seconds."
        />
        {leaders.isPending ? (
          <div className="grid gap-2">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : leaders.isError ? (
          <Notice tone="error">
            The leaderboard couldn’t be loaded: {errorMessage(leaders.error, 'database request failed')}
          </Notice>
        ) : !leaders.data.length ? (
          <EmptyState icon={<Trophy aria-hidden className="size-7" />} title="No traders yet">
            Create an account to be the first.
          </EmptyState>
        ) : (
          <ol className="grid gap-1.5">
            {leaders.data.map((row, i) => {
              const you = user?.id === row.id;
              return (
                <li
                  key={row.id}
                  className={cn(
                    'flex items-center gap-3 rounded-lg border px-3.5 py-3',
                    you ? 'border-lime/45 bg-lime/5' : 'border-transparent bg-inset',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-full bg-raised font-mono text-sm font-medium',
                      MEDALS[i] ?? 'text-muted',
                    )}
                  >
                    {row.rank || i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold">
                    @{row.handle}
                    {you && (
                      <small className="ml-2 rounded-full bg-lime px-2 py-0.5 text-[11px] font-bold text-lime-ink">
                        You
                      </small>
                    )}
                  </span>
                  <b className="font-mono font-medium">{sb(row.value)}</b>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </>
  );
}

import { useMemo } from 'react';
import {
  ButtonLink,
  Card,
  CardHeader,
  Notice,
  PageHeader,
  Skeleton,
  Stat,
  Table,
  type Column,
} from '@/components/ui';
import { useProfile } from '@/features/account/useProfile';
import { useAuth } from '@/features/auth/auth-context';
import { SignInPrompt } from '@/features/auth/SignInPrompt';
import { useMarketState, useUserTrades } from '@/features/market/hooks';
import { SideLabel } from '@/features/market/SideLabel';
import { errorMessage } from '@/lib/api/errors';
import type { UserTrade } from '@/lib/api/market';
import { STARTING_SB } from '@/lib/config';
import { num, sb, shortTime, signedSb, toneOf } from '@/lib/format';
import { computePerformance } from './pnl';

const columns: Column<UserTrade>[] = [
  {
    header: 'When',
    cell: (t) => <span className="text-muted">{shortTime(t.created_at)}</span>,
    mobile: 'sub',
  },
  { header: 'Bought or sold', cell: (t) => <SideLabel side={t.side} />, mobile: 'main' },
  {
    header: 'SMUS',
    cell: (t) => <span className="font-mono">{num(t.smus_amount, 4)}</span>,
    align: 'right',
    mobile: 'sub',
  },
  {
    header: 'SB total',
    cell: (t) => <span className="font-mono">{sb(t.sb_amount)}</span>,
    align: 'right',
    mobile: 'end',
  },
  {
    header: 'Price each',
    cell: (t) => <span className="font-mono text-muted">SB {num(t.price_sb, 4)}</span>,
    align: 'right',
    mobile: 'sub',
  },
];

function Holdings() {
  const { user } = useAuth();
  const { profile, isError: profileFailed, error: profileError } = useProfile();
  const market = useMarketState();
  const trades = useUserTrades(user?.id ?? null);
  const price = market.data?.price;

  const performance = useMemo(
    () =>
      profile && price !== undefined && trades.data
        ? computePerformance(trades.data, Number(profile.smus_balance), price)
        : null,
    [profile, price, trades.data],
  );

  if (profileFailed && !profile) {
    return (
      <Notice tone="error" title="Your account couldn’t be loaded">
        {errorMessage(profileError, 'Database request failed.')} Refresh to try again.
      </Notice>
    );
  }

  const waiting = '…';
  const total =
    profile && price !== undefined
      ? Number(profile.cash_balance) + Number(profile.smus_balance) * price
      : null;
  const pnlValue = (value: number | undefined) =>
    trades.isError ? 'Unavailable' : value === undefined ? waiting : signedSb(value);

  return (
    <>
      <Card aria-labelledby="holdings-heading">
        <CardHeader
          id="holdings-heading"
          title="Your portfolio"
          description="What you own, valued at today’s SMUS price."
          actions={
            <ButtonLink to="/market" variant="primary" size="sm">
              Trade SMUS
            </ButtonLink>
          }
        />
        <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Stat
            size="lg"
            label="Total value"
            value={total === null ? waiting : sb(total)}
            hint={total === null ? undefined : signedSb(total - STARTING_SB) + ' since you started'}
            tone={total === null ? 'neutral' : toneOf(total - STARTING_SB)}
            className="sm:col-span-2 lg:col-span-1"
          />
          <Stat
            size="lg"
            label="SmusBucks"
            value={profile ? sb(profile.cash_balance) : waiting}
            hint="Cash to spend"
          />
          <Stat
            size="lg"
            label="SMUS"
            value={profile ? num(profile.smus_balance, 4) : waiting}
            hint={
              profile && price !== undefined
                ? 'Worth ' + sb(Number(profile.smus_balance) * price) + ' now'
                : undefined
            }
          />
          <Stat
            label="Profit from sales"
            value={pnlValue(performance?.realized)}
            tone={performance ? toneOf(performance.realized) : 'neutral'}
            hint="On SMUS you’ve sold"
          />
          <Stat
            label="Profit on SMUS you hold"
            value={pnlValue(performance?.unrealized)}
            tone={performance ? toneOf(performance.unrealized) : 'neutral'}
            hint={
              'At today’s price. Average paid: ' +
              (performance?.averageEntry != null ? 'SB ' + num(performance.averageEntry, 4) : '—')
            }
          />
        </dl>
      </Card>

      <Card aria-labelledby="history-heading" className="mt-4">
        <CardHeader
          id="history-heading"
          title="Your trades"
          description="Every trade you’ve made, newest first."
        />
        {trades.isPending ? (
          <div className="grid gap-2">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : trades.isError ? (
          <Notice tone="error">
            Your trades couldn’t be loaded: {errorMessage(trades.error, 'database request failed')}
          </Notice>
        ) : (
          <Table
            caption="Your trades"
            columns={columns}
            rows={trades.data}
            rowKey={(t) => String(t.id)}
            empty="You haven’t traded yet."
          />
        )}
      </Card>
    </>
  );
}

export function PortfolioPage() {
  const { user } = useAuth();
  return (
    <>
      <PageHeader title="Portfolio" description="Your SmusBucks, your SMUS, and how your trading is going." />
      {user ? (
        <Holdings />
      ) : (
        <SignInPrompt title="Sign in to see your portfolio">
          See what you own and how you’re doing. New accounts start with 10,000 SmusBucks of play money.
        </SignInPrompt>
      )}
    </>
  );
}

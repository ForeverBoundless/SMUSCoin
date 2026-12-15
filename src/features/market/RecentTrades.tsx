import { Card, CardHeader, Notice, Skeleton, Table, type Column } from '@/components/ui';
import { errorMessage } from '@/lib/api/errors';
import type { PublicTrade } from '@/lib/api/market';
import { num, shortTime } from '@/lib/format';
import { useRecentTrades } from './hooks';
import { SideLabel } from './SideLabel';

const columns: Column<PublicTrade>[] = [
  {
    header: 'Trader',
    cell: (t) => <span className="font-semibold">@{t.trader_handle}</span>,
    mobile: 'main',
  },
  { header: 'Bought or sold', cell: (t) => <SideLabel side={t.side} />, mobile: 'sub' },
  {
    header: 'SMUS',
    cell: (t) => (
      <span className="font-mono">
        {num(t.smus_amount, 4)}
        <span className="text-faint sm:hidden"> SMUS</span>
      </span>
    ),
    align: 'right',
    mobile: 'sub',
  },
  {
    header: 'Price each',
    cell: (t) => <span className="font-mono">SB {num(t.price_sb, 4)}</span>,
    align: 'right',
    mobile: 'end',
  },
  {
    header: 'When',
    cell: (t) => <span className="text-muted">{shortTime(t.created_at)}</span>,
    mobile: 'sub',
  },
];

export function RecentTrades() {
  const trades = useRecentTrades();
  return (
    <Card aria-labelledby="recent-heading">
      <CardHeader id="recent-heading" title="Recent trades" description="The last 15 trades by anyone." />
      {trades.isPending ? (
        <div className="grid gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : trades.isError ? (
        <Notice tone="error">
          Recent trades couldn’t be loaded: {errorMessage(trades.error, 'database request failed')}
        </Notice>
      ) : (
        <Table
          caption="Recent trades"
          columns={columns}
          rows={trades.data}
          rowKey={(t) => String(t.id)}
          empty="No trades yet. Be the first."
        />
      )}
    </Card>
  );
}

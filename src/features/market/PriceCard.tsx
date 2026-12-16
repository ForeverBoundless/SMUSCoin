import { useMemo, useState } from 'react';
import { Card, Disclosure, Notice, Segmented, Skeleton, Stat } from '@/components/ui';
import { errorMessage } from '@/lib/api/errors';
import { clockTime, num, sb } from '@/lib/format';
import { cn } from '@/lib/cn';
import { useDayStats, useMarketState, usePriceHistory } from './hooks';
import { PriceChart } from './PriceChart';
import { priceChange24h, visiblePoints, type ChartRange } from './priceChange';

const RANGES = [
  { value: '1h', label: '1H' },
  { value: '24h', label: '24H' },
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: 'all', label: 'All' },
] as const;

function PriceChange({ change }: { change: number }) {
  const tone = change > 0.005 ? 'positive' : change < -0.005 ? 'negative' : 'neutral';
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-1 font-mono text-[13px]',
        tone === 'positive' && 'bg-good/10 text-good',
        tone === 'negative' && 'bg-bad/10 text-bad',
        tone === 'neutral' && 'bg-raised text-muted',
      )}
    >
      {tone === 'positive' ? '▲ ' : tone === 'negative' ? '▼ ' : ''}
      {num(Math.abs(change), 2)}% in 24h
    </span>
  );
}

export function PriceCard() {
  const state = useMarketState();
  const history = usePriceHistory();
  const day = useDayStats();
  const [range, setRange] = useState<ChartRange>('24h');
  const market = state.data;
  const ticks = history.data;
  const now = Math.max(state.dataUpdatedAt, history.dataUpdatedAt);

  const points = useMemo(
    () =>
      visiblePoints(
        ticks ?? [],
        range,
        market ? { price: market.price, updatedAt: market.updatedAt } : null,
        now,
      ),
    [ticks, range, market, now],
  );
  const change = market && ticks ? priceChange24h(ticks, market.price, now) : null;
  const stats = day.data;
  const someFailed = history.isError || day.isError;

  return (
    <Card aria-labelledby="price-heading" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="price-heading" className="text-sm text-muted">
            Price of 1 SMUS
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            {market ? (
              <b className="font-mono text-[clamp(28px,5vw,38px)] leading-none font-medium tracking-tight">
                SB {num(market.price, 4)}
              </b>
            ) : (
              <Skeleton className="h-9 w-44" />
            )}
            {change !== null && <PriceChange change={change} />}
          </div>
        </div>
        <Segmented label="Chart time range" size="sm" options={RANGES} value={range} onChange={setRange} />
      </div>

      {state.isError && !market ? (
        <Notice tone="error" title="Couldn’t load the market">
          {errorMessage(state.error, 'Database request failed.')}
        </Notice>
      ) : (
        <PriceChart
          points={market ? points : []}
          emptyMessage={
            !market
              ? null
              : history.isError
                ? 'The price history couldn’t be loaded.'
                : ticks && !ticks.length
                  ? 'No trades yet.'
                  : null
          }
        />
      )}

      <p
        role="status"
        className={cn('font-mono text-[12px]', someFailed || state.isError ? 'text-bad' : 'text-faint')}
      >
        {state.isPending
          ? 'Connecting to the market…'
          : (someFailed || state.isError ? 'Some sections couldn’t load. ' : '') +
            (state.dataUpdatedAt ? 'Updated ' + clockTime(state.dataUpdatedAt) : '')}
      </p>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat
          size="sm"
          label="24h high"
          value={market && stats ? 'SB ' + num(stats.highPrice ?? market.price, 4) : '—'}
        />
        <Stat
          size="sm"
          label="24h low"
          value={market && stats ? 'SB ' + num(stats.lowPrice ?? market.price, 4) : '—'}
        />
        <Stat size="sm" label="24h volume" value={stats ? sb(stats.volumeSb) : '—'} />
        <Stat size="sm" label="24h trades" value={stats ? stats.tradeCount.toLocaleString('en-CA') : '—'} />
      </dl>

      <Disclosure summary="More market numbers">
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Stat
            size="sm"
            label="Value of all SMUS"
            value={market ? sb(market.price * market.totalSupply) : '—'}
          />
          <Stat
            size="sm"
            label="SMUS in existence"
            value={market ? market.totalSupply.toLocaleString('en-CA') : '—'}
          />
          <Stat size="sm" label="SB in the trading pool" value={market ? sb(market.poolSb) : '—'} />
        </dl>
      </Disclosure>
    </Card>
  );
}

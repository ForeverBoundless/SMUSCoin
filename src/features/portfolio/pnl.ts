import type { UserTrade } from '@/lib/api/market';

export type Performance = {
  realized: number;
  unrealized: number;
  /** Average SB paid per SMUS still held, or null when none is held. */
  averageEntry: number | null;
};

/**
 * Average-cost P&L, as on the original site. `trades` are newest first.
 * Realized profit counts SMUS sold; unrealized values the SMUS still held at
 * today's price against what was paid for it.
 */
export function computePerformance(trades: UserTrade[], smusBalance: number, price: number): Performance {
  let units = 0;
  let cost = 0;
  let realized = 0;
  for (const t of [...trades].reverse()) {
    const qty = Number(t.smus_amount);
    const cash = Number(t.sb_amount);
    if (t.side === 'buy') {
      units += qty;
      cost += cash;
    } else if (units > 0) {
      const average = cost / units;
      const closed = Math.min(qty, units);
      realized += cash - average * closed;
      cost -= average * closed;
      units -= closed;
    }
  }
  return {
    realized,
    unrealized: smusBalance * price - cost,
    averageEntry: units > 0 ? cost / units : null,
  };
}

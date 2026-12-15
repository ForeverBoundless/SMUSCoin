import { describe, expect, it } from 'vitest';
import type { UserTrade } from '@/lib/api/market';
import { computePerformance } from './pnl';

const trade = (side: 'buy' | 'sell', smus: number, sbAmount: number, at: string): UserTrade => ({
  id: at,
  side,
  smus_amount: smus,
  sb_amount: sbAmount,
  price_sb: sbAmount / smus,
  fee_sb: 0,
  created_at: at,
});

describe('computePerformance', () => {
  it('uses average cost for realized and unrealized profit', () => {
    // Newest first, as the API returns them.
    const trades = [trade('sell', 50, 10, '3'), trade('buy', 100, 20, '2'), trade('buy', 100, 10, '1')];
    const p = computePerformance(trades, 150, 0.2);
    // Average cost 30 / 200 = 0.15; selling 50 for 10 realizes 10 - 7.5.
    expect(p.realized).toBeCloseTo(2.5);
    expect(p.averageEntry).toBeCloseTo(0.15);
    expect(p.unrealized).toBeCloseTo(150 * 0.2 - 22.5);
  });

  it('has no average entry when nothing is held', () => {
    const p = computePerformance([trade('sell', 10, 5, '2'), trade('buy', 10, 4, '1')], 0, 1);
    expect(p.averageEntry).toBeNull();
    expect(p.realized).toBeCloseTo(1);
  });
});

import { describe, expect, it } from 'vitest';
import { quoteTrade } from './quote';

const pool = { poolSb: 100_000, poolSmus: 1_000_000 };

describe('quoteTrade', () => {
  it('matches the pool formula for a buy, including the 0.5% fee', () => {
    const q = quoteTrade('buy', 1000, pool, 0.01)!;
    const net = 1000 * 0.995;
    expect(q.feeSb).toBeCloseTo(5);
    expect(q.receive).toBeCloseTo((1_000_000 * net) / (100_000 + net), 8);
    expect(q.minimum).toBeCloseTo(q.receive * 0.99, 8);
    expect(q.impactPct).toBeGreaterThan(0.5);
  });

  it('matches the pool formula for a sell', () => {
    const q = quoteTrade('sell', 10_000, pool, 0.02)!;
    const gross = (100_000 * 10_000) / (1_000_000 + 10_000);
    expect(q.receive).toBeCloseTo(gross * 0.995, 8);
    expect(q.feeSb).toBeCloseTo(gross * 0.005, 8);
    expect(q.minimum).toBeCloseTo(q.receive * 0.98, 8);
  });

  it('returns nothing for empty or invalid amounts', () => {
    expect(quoteTrade('buy', 0, pool, 0.01)).toBeNull();
    expect(quoteTrade('buy', Number.NaN, pool, 0.01)).toBeNull();
    expect(quoteTrade('sell', -1, pool, 0.01)).toBeNull();
  });
});

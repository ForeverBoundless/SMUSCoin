import { describe, expect, it } from 'vitest';
import type { PricePoint } from '@/lib/api/market';
import { priceChange24h, visiblePoints } from './priceChange';

const NOW = Date.parse('2026-12-01T12:00:00Z');
const tick = (hoursAgo: number, price: number): PricePoint => {
  const time = NOW - hoursAgo * 3_600_000;
  return { price, time, createdAt: new Date(time).toISOString() };
};

describe('priceChange24h', () => {
  it('compares with the last tick at or before 24 hours ago', () => {
    const history = [tick(30, 1), tick(25, 2), tick(10, 3)];
    expect(priceChange24h(history, 3, NOW)).toBeCloseTo(50);
  });

  it('uses the first tick when the history is younger than a day', () => {
    expect(priceChange24h([tick(5, 4), tick(1, 5)], 5, NOW)).toBeCloseTo(25);
  });

  it('reports no change without history', () => {
    expect(priceChange24h([], 0.15, NOW)).toBe(0);
  });
});

describe('visiblePoints', () => {
  it('keeps only ticks inside the range', () => {
    const history = [tick(48, 1), tick(2, 2), tick(0.5, 3)];
    expect(visiblePoints(history, '1h', null, NOW).map((p) => p.price)).toEqual([3]);
    expect(visiblePoints(history, '24h', null, NOW).map((p) => p.price)).toEqual([2, 3]);
    expect(visiblePoints(history, 'all', null, NOW)).toHaveLength(3);
  });

  it('falls back to the current price', () => {
    const points = visiblePoints([], '1h', { price: 0.2, updatedAt: '2026-11-30T00:00:00Z' }, NOW);
    expect(points).toHaveLength(1);
    expect(points[0]?.price).toBe(0.2);
  });
});

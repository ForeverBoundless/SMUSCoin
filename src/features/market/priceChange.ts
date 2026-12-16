import type { PricePoint } from '@/lib/api/market';

const DAY_MS = 86_400_000;

/**
 * Percent change against the price 24 hours ago: the last tick at or before
 * then, or the first tick since if the history is younger than a day.
 */
export function priceChange24h(history: readonly PricePoint[], price: number, now = Date.now()): number {
  const dayStart = now - DAY_MS;
  let before: PricePoint | undefined;
  for (const tick of history) {
    if (tick.time <= dayStart) before = tick;
    else break;
  }
  const baseline = Number((before ?? history[0])?.price) || price;
  return (price / baseline - 1) * 100;
}

export type ChartRange = '1h' | '24h' | '7d' | '30d' | 'all';

export const RANGE_MS: Record<ChartRange, number> = {
  '1h': 3_600_000,
  '24h': DAY_MS,
  '7d': 7 * DAY_MS,
  '30d': 30 * DAY_MS,
  all: Infinity,
};

/** The ticks inside a range, oldest first. Falls back to the current price as one point. */
export function visiblePoints(
  history: readonly PricePoint[],
  range: ChartRange,
  current: { price: number; updatedAt: string } | null,
  now = Date.now(),
): PricePoint[] {
  const cutoff = range === 'all' ? 0 : now - RANGE_MS[range];
  const visible = history
    .filter((t) => t.time >= cutoff && Number.isFinite(t.price) && t.price > 0)
    .sort((a, b) => a.time - b.time);
  if (!visible.length && current) {
    const createdAt = current.updatedAt || new Date(now).toISOString();
    return [{ price: current.price, createdAt, time: new Date(createdAt).getTime() }];
  }
  return visible;
}

import type { TradeSide } from '@/types/database';

/** The pool's trading fee. The database applies the same rate. */
export const FEE_RATE = 0.005;
/** Price impact (in %) above which the trade form warns about a big order. */
export const HIGH_IMPACT_PCT = 5;
export const SLIPPAGE_OPTIONS = [0.005, 0.01, 0.02, 0.05] as const;

export type Quote = {
  /** SMUS for a buy, SB for a sell. */
  receive: number;
  feeSb: number;
  /** How much worse than the current price, in percent. */
  impactPct: number;
  /** Least the trader accepts; sent to place_smus_trade as p_min_receive. */
  minimum: number;
};

/**
 * Quote a trade against the constant-product pool, mirroring place_smus_trade.
 * `amount` is SB to spend on a buy and SMUS to sell on a sell.
 */
export function quoteTrade(
  side: TradeSide,
  amount: number,
  pool: { poolSb: number; poolSmus: number },
  tolerance: number,
): Quote | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const x = pool.poolSb;
  const y = pool.poolSmus;
  const spot = Math.max(x / y, 1e-12);
  let receive: number;
  let feeSb: number;
  let impactPct: number;
  if (side === 'buy') {
    feeSb = amount * FEE_RATE;
    receive = (y * (amount - feeSb)) / (x + amount - feeSb);
    impactPct = (amount / receive / spot - 1) * 100;
  } else {
    const gross = (x * amount) / (y + amount);
    feeSb = gross * FEE_RATE;
    receive = gross - feeSb;
    impactPct = (1 - receive / amount / spot) * 100;
  }
  if (!Number.isFinite(receive) || receive <= 0) return null;
  return { receive, feeSb, impactPct, minimum: receive * (1 - tolerance) };
}

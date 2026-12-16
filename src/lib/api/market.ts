import type { ProfileRow, TradeRow, TradeSide } from '@/types/database';
import { supabase } from '../supabase';
import { toError } from './errors';
import { noteRpcFailure, readAllPages, rpcAvailable } from './rpcSupport';

export type MarketState = {
  poolSb: number;
  poolSmus: number;
  totalSupply: number;
  updatedAt: string;
  /** SB per SMUS, from the pool reserves. */
  price: number;
};

export type PricePoint = { price: number; time: number; createdAt: string };

export type PublicTrade = Pick<
  TradeRow,
  'id' | 'trader_handle' | 'side' | 'smus_amount' | 'sb_amount' | 'price_sb' | 'created_at'
>;

export type UserTrade = Pick<
  TradeRow,
  'id' | 'side' | 'smus_amount' | 'sb_amount' | 'price_sb' | 'fee_sb' | 'created_at'
>;

export type DayStats = {
  volumeSb: number;
  tradeCount: number;
  /** Null when nobody has traded in the last 24 hours. */
  highPrice: number | null;
  lowPrice: number | null;
};

export type TradeReceipt = { side: TradeSide; smusAmount: number; sbAmount: number };

export type LeaderRow = { id: string; handle: string; value: number; rank: number };

export async function fetchMarketState(): Promise<MarketState> {
  const { data, error } = await supabase
    .from('market_state')
    .select('pool_sb,pool_smus,total_supply,updated_at')
    .eq('id', 1)
    .single();
  if (error) throw toError(error, 'Couldn’t load the market.');
  const poolSb = Number(data.pool_sb);
  const poolSmus = Number(data.pool_smus);
  const totalSupply = Number(data.total_supply);
  const price = poolSb / poolSmus;
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(totalSupply)) {
    throw new Error('The market returned invalid reserve or supply values. Check the market_state row.');
  }
  return { poolSb, poolSmus, totalSupply, updatedAt: data.updated_at, price };
}

/** Up to 2,000 most recent price ticks, oldest first. */
export async function fetchPriceHistory(): Promise<PricePoint[]> {
  const { data, error } = await supabase
    .from('market_ticks')
    .select('price_sb,created_at')
    .order('created_at', { ascending: false })
    .limit(2000);
  if (error) throw toError(error);
  return (data ?? [])
    .map((t) => ({
      price: Number(t.price_sb),
      createdAt: t.created_at,
      time: new Date(t.created_at).getTime(),
    }))
    .reverse();
}

export async function fetchRecentTrades(limit = 15): Promise<PublicTrade[]> {
  const { data, error } = await supabase
    .from('trades')
    .select('id,trader_handle,side,smus_amount,sb_amount,price_sb,created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw toError(error);
  return data ?? [];
}

export async function fetchDayStats(): Promise<DayStats> {
  if (rpcAvailable('get_smus_market_24h_stats')) {
    const { data, error } = await supabase.rpc('get_smus_market_24h_stats');
    const stats = Array.isArray(data) ? data[0] : null;
    if (!error && stats) {
      return {
        volumeSb: Number(stats.volume_sb || 0),
        tradeCount: Number(stats.trade_count || 0),
        highPrice: stats.high_price == null ? null : Number(stats.high_price),
        lowPrice: stats.low_price == null ? null : Number(stats.low_price),
      };
    }
    noteRpcFailure('get_smus_market_24h_stats', error);
  }
  // Fallback while the aggregate function is not installed: read the day's trades.
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const rows = await readAllPages((from, to) =>
    supabase
      .from('trades')
      .select('sb_amount,price_sb')
      .gte('created_at', since)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to),
  ).catch((error: unknown) => {
    throw toError(error);
  });
  const prices = rows.map((t) => Number(t.price_sb)).filter(Number.isFinite);
  return {
    volumeSb: rows.reduce((sum, t) => sum + Number(t.sb_amount || 0), 0),
    tradeCount: rows.length,
    highPrice: prices.length ? prices.reduce((a, b) => Math.max(a, b)) : null,
    lowPrice: prices.length ? prices.reduce((a, b) => Math.min(a, b)) : null,
  };
}

/** Every trade by one trader, newest first. */
export async function fetchUserTrades(userId: string): Promise<UserTrade[]> {
  const rows = await readAllPages((from, to) =>
    supabase
      .from('trades')
      .select('id,side,smus_amount,sb_amount,price_sb,fee_sb,created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to),
  ).catch((error: unknown) => {
    throw toError(error);
  });
  return rows.reverse();
}

export async function placeTrade(side: TradeSide, amount: number, minReceive: number): Promise<TradeReceipt> {
  const { data, error } = await supabase.rpc('place_smus_trade', {
    p_side: side,
    p_amount: amount,
    p_min_receive: minReceive,
  });
  if (error) throw toError(error, 'Trade could not be completed.');
  const receipt = (data ?? {}) as { smus_amount?: number; sb_amount?: number };
  return { side, smusAmount: Number(receipt.smus_amount), sbAmount: Number(receipt.sb_amount) };
}

/** The slippage guard in place_smus_trade cancelled the trade. */
export function isSlippageError(error: unknown): boolean {
  return /slippage/i.test((error as { message?: string } | null)?.message ?? '');
}

/** Top traders by SB plus SMUS valued at the current price. */
export async function fetchLeaderboard(limit = 10): Promise<LeaderRow[]> {
  if (rpcAvailable('get_smus_leaderboard')) {
    const { data, error } = await supabase.rpc('get_smus_leaderboard', { p_limit: limit });
    if (!error && Array.isArray(data)) {
      return data.map((p) => ({
        id: p.id,
        handle: p.handle,
        value: Number(p.portfolio_value),
        rank: Number(p.rank),
      }));
    }
    noteRpcFailure('get_smus_leaderboard', error);
  }
  // Fallback while the ranked function is not installed: rank every profile here.
  const [{ price }, profiles] = await Promise.all([
    fetchMarketState(),
    readAllPages<Pick<ProfileRow, 'id' | 'handle' | 'cash_balance' | 'smus_balance' | 'created_at'>>(
      (from, to) =>
        supabase
          .from('profiles')
          .select('id,handle,cash_balance,smus_balance,created_at')
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
    ).catch((error: unknown) => {
      throw toError(error);
    }),
  ]);
  return profiles
    .map((p) => ({ ...p, value: Number(p.cash_balance) + Number(p.smus_balance) * price }))
    .sort(
      (a, b) =>
        b.value - a.value ||
        String(a.created_at).localeCompare(String(b.created_at)) ||
        a.handle.localeCompare(b.handle),
    )
    .slice(0, limit)
    .map((p, i) => ({ id: p.id, handle: p.handle, value: p.value, rank: i + 1 }));
}

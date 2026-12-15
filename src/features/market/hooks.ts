import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import {
  fetchDayStats,
  fetchLeaderboard,
  fetchMarketState,
  fetchPriceHistory,
  fetchRecentTrades,
  fetchUserTrades,
} from '@/lib/api/market';
import { MARKET_REFRESH_MS } from '@/lib/config';
import { queryKeys } from '@/lib/query/keys';

// Every market panel refreshes on the same 15-second beat as the old site.
const live = { refetchInterval: MARKET_REFRESH_MS } as const;

export function useMarketState() {
  return useQuery({ queryKey: queryKeys.market.state, queryFn: fetchMarketState, ...live });
}

export function usePriceHistory() {
  return useQuery({ queryKey: queryKeys.market.history, queryFn: fetchPriceHistory, ...live });
}

export function useRecentTrades() {
  return useQuery({ queryKey: queryKeys.market.recent, queryFn: () => fetchRecentTrades(15), ...live });
}

export function useDayStats() {
  return useQuery({ queryKey: queryKeys.market.day, queryFn: fetchDayStats, ...live });
}

export function useLeaderboard() {
  return useQuery({ queryKey: queryKeys.market.leaderboard, queryFn: () => fetchLeaderboard(10), ...live });
}

export function useUserTrades(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.market.userTrades(userId),
    queryFn: () => fetchUserTrades(userId!),
    enabled: Boolean(userId),
    ...live,
  });
}

/** Refresh balances and every market panel, e.g. after a trade. */
export function useRefreshMarket() {
  const queryClient = useQueryClient();
  return useCallback(
    (userId: string | null) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.market.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.profile(userId) }),
      ]),
    [queryClient],
  );
}

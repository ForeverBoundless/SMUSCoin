import type { ListingFilters } from '../api/notes';

/** Every TanStack Query key in the app, so invalidation stays consistent. */
export const queryKeys = {
  profile: (userId: string | null) => ['profile', userId] as const,
  market: {
    all: ['market'] as const,
    state: ['market', 'state'] as const,
    history: ['market', 'history'] as const,
    recent: ['market', 'recent'] as const,
    day: ['market', 'day'] as const,
    leaderboard: ['market', 'leaderboard'] as const,
    userTrades: (userId: string | null) => ['market', 'user-trades', userId] as const,
  },
  notes: {
    all: ['notes'] as const,
    listings: (filters: ListingFilters) => ['notes', 'listings', filters] as const,
    mine: (userId: string | null) => ['notes', 'mine', userId] as const,
    offers: (userId: string | null) => ['notes', 'offers', userId] as const,
  },
  arcade: {
    openRounds: (userId: string | null) => ['arcade', 'open-rounds', userId] as const,
  },
};

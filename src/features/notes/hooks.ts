import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { fetchListingsPage, fetchMyNotesData, fetchOffers, type ListingFilters } from '@/lib/api/notes';
import { queryKeys } from '@/lib/query/keys';

export function useListings(filters: ListingFilters) {
  return useInfiniteQuery({
    queryKey: queryKeys.notes.listings(filters),
    queryFn: ({ pageParam }) => fetchListingsPage(filters, pageParam),
    initialPageParam: 0,
    // Keep the current results on screen while a new search loads.
    placeholderData: keepPreviousData,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, page) => n + page.rows.length, 0);
      return last.rows.length && loaded < last.total ? loaded : undefined;
    },
  });
}

/** The signed-in user's listings, items (assets) and their files. */
export function useMyNotes(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.notes.mine(userId),
    queryFn: () => fetchMyNotesData(userId!),
    enabled: Boolean(userId),
  });
}

export function useOffers(userId: string | null) {
  return useQuery({
    queryKey: queryKeys.notes.offers(userId),
    queryFn: () => fetchOffers(userId!),
    enabled: Boolean(userId),
  });
}

/** Reload every notes panel and the balance, e.g. after a sale or swap. */
export function useRefreshNotes() {
  const queryClient = useQueryClient();
  return useCallback(
    (userId: string | null) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.notes.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.profile(userId) }),
      ]),
    [queryClient],
  );
}

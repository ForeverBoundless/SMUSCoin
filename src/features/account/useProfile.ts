import { useQuery } from '@tanstack/react-query';
import { fetchProfile } from '@/lib/api/profile';
import { queryKeys } from '@/lib/query/keys';
import { fallbackHandle, useAuth } from '../auth/auth-context';

/** The signed-in trader's profile and balances. Refreshes every 30 seconds. */
export function useProfile() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const query = useQuery({
    queryKey: queryKeys.profile(userId),
    queryFn: () => fetchProfile(userId!),
    enabled: Boolean(userId),
    refetchInterval: 30_000,
  });
  return {
    ...query,
    user,
    profile: query.data ?? null,
    handle: query.data?.handle ?? fallbackHandle(user),
  };
}

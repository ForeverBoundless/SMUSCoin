import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useAuth } from '@/features/auth/auth-context';
import {
  fetchOpenRounds,
  playRoundMove,
  type OpenRounds,
  type RoundAction,
  type ServerGameId,
  type ServerRound,
} from '@/lib/api/arcade';
import { queryKeys } from '@/lib/query/keys';

/*
 * Unfinished SB rounds from the old casino. Luck games are practice-only now,
 * so the only thing a player can do with SB here is finish a round that was
 * already on the table. Nothing in the app can start a new one.
 */

export function useOpenRounds() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  return useQuery({
    queryKey: queryKeys.arcade.openRounds(userId),
    queryFn: fetchOpenRounds,
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}

export function openRoundFor(data: OpenRounds | undefined, game: string): ServerRound | null {
  return data?.available ? (data.rounds.find((r) => r.game === game) ?? null) : null;
}

/**
 * The SB round to show at a table, if any, and a way to play its moves.
 * `onSettled` runs once when a move finishes the round, to record the result.
 */
export function useServerRound(game: ServerGameId, onSettled: (round: ServerRound) => void) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();
  const open = useOpenRounds();
  const [settled, setSettled] = useState<ServerRound | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const moving = useRef(false);

  const active = openRoundFor(open.data, game);
  const round = settled ?? active;

  async function move(action: RoundAction, holds: number[] = []) {
    if (!active || moving.current) return;
    moving.current = true;
    setBusy(true);
    setError('');
    const key = queryKeys.arcade.openRounds(userId);
    try {
      const next = await playRoundMove(active.id, action, holds);
      queryClient.setQueryData<OpenRounds>(key, (prev) =>
        prev?.available
          ? {
              ...prev,
              balance: next.balance,
              rounds:
                next.status === 'done'
                  ? prev.rounds.filter((r) => r.id !== next.id)
                  : prev.rounds.map((r) => (r.id === next.id ? next : r)),
            }
          : prev,
      );
      if (next.status === 'done') {
        setSettled(next);
        onSettled(next);
        void queryClient.invalidateQueries({ queryKey: queryKeys.profile(userId) });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That move did not go through.');
      // The database may have applied the move even though the reply was lost.
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile(userId) });
    } finally {
      moving.current = false;
      setBusy(false);
    }
  }

  return {
    round,
    /** The table shows a settled round until the player starts a practice round. */
    tableRound: round
      ? { roundId: round.id, stake: round.stake, payout: round.payout, settled: Boolean(settled) }
      : null,
    busy,
    error,
    move,
    /** Leave a settled round (or a failed move) behind before practice play. */
    leave() {
      setSettled(null);
      setError('');
    },
  };
}

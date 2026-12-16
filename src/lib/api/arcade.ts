import { supabase } from '../supabase';
import { errorMessage, isMissingFunction, toError } from './errors';

/*
 * Luck games are practice-only. The only server calls left are the ones a
 * signed-in player needs to FINISH an SB round they started on the old site:
 * read open rounds (smus_casino_state) and make a move (smus_casino_action).
 * Nothing in the app can open a new SB round.
 */

export type ServerGameId = 'twentyone' | 'dice' | 'baccarat' | 'poker' | 'craps';

export type ServerRound = {
  id: string;
  game: ServerGameId;
  status: 'active' | 'done';
  stake: number;
  payout: number;
  outcome: string | null;
  balance: number;
  data: Record<string, unknown>;
};

export type OpenRounds =
  { available: true; balance: number; rounds: ServerRound[] } | { available: false; reason: string };

function toRound(raw: unknown): ServerRound {
  const r = raw as Record<string, unknown>;
  return {
    id: String(r.id),
    game: r.game as ServerGameId,
    status: r.status === 'done' ? 'done' : 'active',
    stake: Number(r.stake),
    payout: Number(r.payout),
    outcome: (r.outcome as string | null) ?? null,
    balance: Number(r.balance),
    data: (r.data as Record<string, unknown>) ?? {},
  };
}

export async function fetchOpenRounds(): Promise<OpenRounds> {
  const { data, error } = await supabase.rpc('smus_casino_state');
  if (error) {
    if (isMissingFunction(error)) return { available: false, reason: 'not-installed' };
    throw toError(error, 'Couldn’t check for unfinished rounds.');
  }
  const state = (data ?? {}) as { balance?: number; rounds?: unknown[] };
  return {
    available: true,
    balance: Number(state.balance),
    rounds: (state.rounds ?? []).map(toRound).filter((r) => r.status === 'active'),
  };
}

export type RoundAction = 'hit' | 'stand' | 'reroll' | 'score' | 'draw' | 'roll';

/** Play one move in an unfinished SB round. `holds` are zero-based dice or cards to keep. */
export async function playRoundMove(
  roundId: string,
  action: RoundAction,
  holds: number[] = [],
): Promise<ServerRound> {
  const { data, error } = await supabase.rpc('smus_casino_action', {
    p_round: roundId,
    p_action: action,
    p_holds: holds,
  });
  if (error) throw new Error(errorMessage(error, 'That move did not go through.'));
  return toRound(data);
}

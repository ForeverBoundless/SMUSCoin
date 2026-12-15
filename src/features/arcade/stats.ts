import { useSyncExternalStore } from 'react';
import { plural } from '@/lib/format';
import type { GameId } from './catalog';
import type { BoardSize } from './skill/pairPanic';

/* This visit's results, shared across games until the tab closes or the player resets them. */

export type ArcadeStats = {
  twentyone: { wins: number; losses: number; ties: number };
  dice: { points: number; rounds: number };
  memory: { completed: number; best: Record<BoardSize, number | null> };
  baccarat: { right: number; wrong: number; returned: number };
  poker: { wins: number; losses: number; ties: number };
  craps: { wins: number; losses: number; pushes: number };
};

const fresh = (): ArcadeStats => ({
  twentyone: { wins: 0, losses: 0, ties: 0 },
  dice: { points: 0, rounds: 0 },
  memory: { completed: 0, best: { easy: null, standard: null, expert: null } },
  baccarat: { right: 0, wrong: 0, returned: 0 },
  poker: { wins: 0, losses: 0, ties: 0 },
  craps: { wins: 0, losses: 0, pushes: 0 },
});

let stats = fresh();
const listeners = new Set<() => void>();
function update(change: (s: ArcadeStats) => ArcadeStats) {
  stats = change(stats);
  listeners.forEach((l) => l());
}

export const arcadeStats = {
  record<G extends 'twentyone' | 'poker' | 'craps' | 'baccarat'>(game: G, key: keyof ArcadeStats[G]) {
    update((s) => ({ ...s, [game]: { ...s[game], [key]: (s[game][key] as number) + 1 } }));
  },
  dice(points: number) {
    update((s) => ({ ...s, dice: { points: s.dice.points + points, rounds: s.dice.rounds + 1 } }));
  },
  boardCleared(size: BoardSize, moves: number) {
    update((s) => {
      const previous = s.memory.best[size];
      return {
        ...s,
        memory: {
          completed: s.memory.completed + 1,
          best: { ...s.memory.best, [size]: previous === null || moves < previous ? moves : previous },
        },
      };
    });
  },
  reset() {
    update(fresh);
  },
};

export function useArcadeStats(): ArcadeStats {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => stats,
  );
}

/** One line summarising this visit at a table, or '' before the first result. */
export function recordLine(game: GameId, s: ArcadeStats): string {
  if (game === 'dice') {
    return s.dice.rounds
      ? `${plural(s.dice.rounds, 'round')}, ${plural(s.dice.points, 'point')} this visit`
      : '';
  }
  if (game === 'memory')
    return s.memory.completed ? `${plural(s.memory.completed, 'board')} cleared this visit` : '';
  if (game === 'baccarat') {
    const b = s.baccarat;
    return b.right + b.wrong + b.returned
      ? `This visit: ${b.right} right, ${b.wrong} wrong${b.returned ? ', ' + plural(b.returned, 'tie') : ''}`
      : '';
  }
  const r = s[game];
  const ties = 'ties' in r ? r.ties : r.pushes;
  return r.wins + r.losses + ties
    ? `This visit: ${plural(r.wins, 'win')}, ${plural(r.losses, 'loss', 'losses')}${ties ? ', ' + plural(ties, 'tie') : ''}`
    : '';
}

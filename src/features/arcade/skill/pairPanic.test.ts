import { describe, expect, it } from 'vitest';
import { clock, flip, hideMiss, newBoard, type PairState } from './pairPanic';

function pairsOf(s: PairState) {
  const bySymbol = new Map<string, number[]>();
  s.cards.forEach((c, i) => bySymbol.set(c.symbol, [...(bySymbol.get(c.symbol) ?? []), i]));
  return [...bySymbol.values()] as [number, number][];
}

describe('Pair Panic', () => {
  it('deals the right number of pairs', () => {
    expect(newBoard('easy').cards).toHaveLength(12);
    expect(newBoard('expert').cards).toHaveLength(20);
  });

  it('keeps a match face up and counts a move', () => {
    let s = newBoard('easy');
    const [[a, b]] = pairsOf(s) as [[number, number]];
    s = flip(s, a, 1000);
    s = flip(s, b, 2000);
    expect(s.cards[a]!.matched && s.cards[b]!.matched).toBe(true);
    expect(s.moves).toBe(1);
    expect(s.startedAt).toBe(1000);
  });

  it('turns a miss back over and blocks flips meanwhile', () => {
    let s = newBoard('easy');
    const [[a], [b], [c]] = pairsOf(s) as [[number, number], [number, number], [number, number]];
    s = flip(flip(s, a, 0), b, 0);
    expect(s.missed).toBe(true);
    expect(flip(s, c, 0)).toBe(s);
    s = hideMiss(s);
    expect(s.cards[a]!.flipped || s.cards[b]!.flipped).toBe(false);
  });

  it('finishes when every pair is found', () => {
    let s = newBoard('easy');
    for (const [a, b] of pairsOf(s)) s = flip(flip(s, a, 0), b, 5000);
    expect(s.done).toBe(true);
    expect(s.moves).toBe(6);
    expect(clock(75)).toBe('01:15');
  });
});

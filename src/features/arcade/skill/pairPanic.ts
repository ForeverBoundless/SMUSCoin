import { shuffle } from '../luck/rules/cards';

/* Pair Panic: a memory puzzle. Pure skill, no luck and no SmusBucks. */

export const SYMBOLS = ['✦', '☾', '◆', '☀', '♜', '♢', '✿', '⬡', '✺', '✧'];

export type BoardSize = 'easy' | 'standard' | 'expert';
export const LAYOUTS: Record<BoardSize, { pairs: number; cols: number; label: string }> = {
  easy: { pairs: 6, cols: 4, label: '12 cards' },
  standard: { pairs: 8, cols: 4, label: '16 cards' },
  expert: { pairs: 10, cols: 5, label: '20 cards' },
};

export type PairCard = { symbol: string; flipped: boolean; matched: boolean };
export type PairState = {
  size: BoardSize;
  cards: PairCard[];
  /** Indexes of face-up cards that are not matched yet (0, 1 or 2). */
  open: number[];
  moves: number;
  /** True while a mismatched pair is showing before it turns back. */
  missed: boolean;
  done: boolean;
  startedAt: number;
  finishedAt: number;
};

export function newBoard(size: BoardSize, random = Math.random): PairState {
  const symbols = shuffle(SYMBOLS, random).slice(0, LAYOUTS[size].pairs);
  const cards = shuffle([...symbols, ...symbols], random).map((symbol) => ({
    symbol,
    flipped: false,
    matched: false,
  }));
  return { size, cards, open: [], moves: 0, missed: false, done: false, startedAt: 0, finishedAt: 0 };
}

export function canFlip(s: PairState, index: number): boolean {
  const card = s.cards[index];
  return Boolean(card && !s.missed && !s.done && !card.flipped && !card.matched);
}

export function flip(s: PairState, index: number, now: number): PairState {
  if (!canFlip(s, index)) return s;
  const cards = s.cards.map((c, i) => (i === index ? { ...c, flipped: true } : c));
  const open = [...s.open, index];
  const startedAt = s.startedAt || now;
  if (open.length < 2) return { ...s, cards, open, startedAt };

  const moves = s.moves + 1;
  const [a, b] = open as [number, number];
  if (cards[a]!.symbol !== cards[b]!.symbol) return { ...s, cards, open, moves, startedAt, missed: true };
  const matched = cards.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c));
  const done = matched.every((c) => c.matched);
  return { ...s, cards: matched, open: [], moves, startedAt, done, finishedAt: done ? now : 0 };
}

/** Turn a mismatched pair face down again. */
export function hideMiss(s: PairState): PairState {
  if (!s.missed) return s;
  return {
    ...s,
    cards: s.cards.map((c, i) => (s.open.includes(i) ? { ...c, flipped: false } : c)),
    open: [],
    missed: false,
  };
}

export function elapsedSeconds(s: PairState, now: number): number {
  if (!s.startedAt) return 0;
  return Math.max(0, Math.floor(((s.finishedAt || now) - s.startedAt) / 1000));
}

export function clock(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  return String(min).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
}

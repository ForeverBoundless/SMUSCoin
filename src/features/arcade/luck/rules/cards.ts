/*
 * Card rules shared by the luck games. Ported unchanged from the old casino,
 * whose database functions apply the same rules to SB rounds.
 */

export type Suit = '♠' | '♥' | '♦' | '♣';
export type Card = { suit: Suit; rank: number };

export const SUITS: Suit[] = ['♠', '♥', '♦', '♣'];
const SUIT_NAMES: Record<Suit, string> = { '♠': 'spades', '♥': 'hearts', '♦': 'diamonds', '♣': 'clubs' };

export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const array = items.slice();
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [array[i], array[j]] = [array[j]!, array[i]!];
  }
  return array;
}

export function makeDeck(random = Math.random): Card[] {
  const cards: Card[] = [];
  for (const suit of SUITS) for (let rank = 1; rank <= 13; rank++) cards.push({ suit, rank });
  return shuffle(cards, random);
}

/** Draw from the end of the deck. Returns the card and the remaining deck. */
export function draw(deck: readonly Card[]): [Card, Card[]] {
  const rest = deck.slice();
  const card = rest.pop();
  if (!card) throw new Error('The deck is empty.');
  return [card, rest];
}

export function drawMany(deck: readonly Card[], count: number): [Card[], Card[]] {
  let rest = deck.slice();
  const cards: Card[] = [];
  for (let i = 0; i < count; i++) {
    const [card, next] = draw(rest);
    cards.push(card);
    rest = next;
  }
  return [cards, rest];
}

export const cardRank = (card: Card) => (card.rank === 1 ? 14 : card.rank);
export const cardLabel = (card: Card) =>
  card.rank === 1
    ? 'A'
    : card.rank === 11
      ? 'J'
      : card.rank === 12
        ? 'Q'
        : card.rank === 13
          ? 'K'
          : String(card.rank);
export const isRed = (card: Card) => card.suit === '♥' || card.suit === '♦';
export function cardName(card: Card): string {
  const names: Record<number, string> = { 1: 'Ace', 11: 'Jack', 12: 'Queen', 13: 'King' };
  return (names[card.rank] ?? String(card.rank)) + ' of ' + SUIT_NAMES[card.suit];
}

/* SMUS 21 */

/** Every total a hand can make. Aces count 1 or 11; the house rule lets sevens count 1 or 7. */
export function handTotals(cards: readonly Card[]): number[] {
  let totals = [0];
  for (const card of cards) {
    const options = card.rank === 1 ? [1, 11] : card.rank === 7 ? [1, 7] : [card.rank >= 10 ? 10 : card.rank];
    const next: number[] = [];
    totals.forEach((total) => options.forEach((value) => next.push(total + value)));
    totals = [...new Set(next)];
  }
  return totals;
}

export function bestTwentyOne(cards: readonly Card[]): { total: number; soft: boolean; bust: boolean } {
  const totals = handTotals(cards);
  const safe = totals.filter((t) => t <= 21);
  const total = safe.length ? Math.max(...safe) : Math.min(...totals);
  return { total, soft: safe.length > 0 && total === 17 && safe.some((v) => v < 17), bust: total > 21 };
}

/* Baccarat */

export function baccaratValue(card: Card): number {
  if (card.rank === 1) return 1;
  if (card.rank >= 10) return 0;
  return card.rank;
}

export const baccaratTotal = (cards: readonly Card[]) =>
  cards.reduce((sum, c) => sum + baccaratValue(c), 0) % 10;

/** Punto Banco third-card rule for the Banker hand. */
export function baccaratBankerDraws(bankerTotal: number, playerThird: number | null): boolean {
  if (playerThird === null) return bankerTotal <= 5;
  if (bankerTotal <= 2) return true;
  if (bankerTotal === 3) return playerThird !== 8;
  if (bankerTotal === 4) return playerThird >= 2 && playerThird <= 7;
  if (bankerTotal === 5) return playerThird >= 4 && playerThird <= 7;
  if (bankerTotal === 6) return playerThird === 6 || playerThird === 7;
  return false;
}

/* Five-Card Draw */

export type PokerHand = { category: number; label: string; kickers: number[] };

function straightHigh(ranks: number[]): number {
  const unique = [...new Set(ranks)].sort((a, b) => b - a);
  if (unique.includes(14)) unique.push(1);
  for (let i = 0; i <= unique.length - 5; i++) {
    if (unique[i]! - unique[i + 4]! === 4) return unique[i]!;
  }
  return 0;
}

export function evaluatePokerHand(cards: readonly Card[]): PokerHand {
  const ranks = cards.map(cardRank).sort((a, b) => b - a);
  const counts = new Map<number, number>();
  ranks.forEach((rank) => counts.set(rank, (counts.get(rank) ?? 0) + 1));
  const groups = [...counts.entries()]
    .map(([rank, count]) => ({ rank, count }))
    .sort((a, b) => b.count - a.count || b.rank - a.rank);
  const [g0, g1, g2] = [groups[0]!, groups[1], groups[2]];
  const flush = cards.every((c) => c.suit === cards[0]!.suit);
  const straight = straightHigh(ranks);
  const rest = () =>
    groups
      .slice(1)
      .map((g) => g.rank)
      .sort((a, b) => b - a);
  if (flush && straight)
    return { category: 8, label: straight === 14 ? 'Royal flush' : 'Straight flush', kickers: [straight] };
  if (g0.count === 4) return { category: 7, label: 'Four of a kind', kickers: [g0.rank, g1!.rank] };
  if (g0.count === 3 && g1?.count === 2)
    return { category: 6, label: 'Full house', kickers: [g0.rank, g1.rank] };
  if (flush) return { category: 5, label: 'Flush', kickers: ranks };
  if (straight) return { category: 4, label: 'Straight', kickers: [straight] };
  if (g0.count === 3) return { category: 3, label: 'Three of a kind', kickers: [g0.rank, ...rest()] };
  if (g0.count === 2 && g1?.count === 2) {
    return {
      category: 2,
      label: 'Two pair',
      kickers: [Math.max(g0.rank, g1.rank), Math.min(g0.rank, g1.rank), g2!.rank],
    };
  }
  if (g0.count === 2) return { category: 1, label: 'One pair', kickers: [g0.rank, ...rest()] };
  return { category: 0, label: 'High card', kickers: ranks };
}

/** 1 if `a` wins, -1 if `b` wins, 0 for a tie. */
export function comparePokerHands(a: PokerHand, b: PokerHand): number {
  if (a.category !== b.category) return a.category > b.category ? 1 : -1;
  const length = Math.max(a.kickers.length, b.kickers.length);
  for (let i = 0; i < length; i++) {
    const av = a.kickers[i] ?? 0;
    const bv = b.kickers[i] ?? 0;
    if (av !== bv) return av > bv ? 1 : -1;
  }
  return 0;
}

/** Which cards the dealer keeps before drawing. */
export function dealerPokerHolds(cards: readonly Card[]): number[] {
  const hand = evaluatePokerHand(cards);
  if (hand.category >= 4) return cards.map((_, i) => i);
  const byRank = new Map<number, number[]>();
  cards.forEach((c, i) => byRank.set(cardRank(c), [...(byRank.get(cardRank(c)) ?? []), i]));
  const groups = [...byRank.entries()]
    .map(([rank, indices]) => ({ rank, indices }))
    .sort((a, b) => b.indices.length - a.indices.length || b.rank - a.rank);
  if (groups[0]!.indices.length >= 2)
    return groups.filter((g) => g.indices.length >= 2).flatMap((g) => g.indices);
  const bySuit = new Map<Suit, number[]>();
  cards.forEach((c, i) => bySuit.set(c.suit, [...(bySuit.get(c.suit) ?? []), i]));
  const flushDraw = [...bySuit.values()].find((list) => list.length === 4);
  if (flushDraw) return flushDraw;
  const high = cards
    .map((c, i) => ({ rank: cardRank(c), i }))
    .filter((c) => c.rank >= 12)
    .sort((a, b) => b.rank - a.rank);
  return high.length ? [high[0]!.i] : [];
}

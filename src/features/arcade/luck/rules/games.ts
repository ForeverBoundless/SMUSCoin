import type { ServerRound } from '@/lib/api/arcade';
import {
  baccaratBankerDraws,
  baccaratTotal,
  baccaratValue,
  bestTwentyOne,
  comparePokerHands,
  dealerPokerHolds,
  draw,
  drawMany,
  evaluatePokerHand,
  makeDeck,
  type Card,
} from './cards';
import { diceHandScore, rollDie, type DiceScore } from './dice';

/*
 * The state of each luck table as plain data, with pure functions for every
 * move. Practice play runs these in the browser. An unfinished SB round from
 * the old casino is loaded with `fromRound` and its moves are played by the
 * database instead.
 */

export type Outcome = 'wins' | 'losses' | 'ties';
/** Present only on a table showing an SB round started before the arcade went practice-only. */
export type RoundMoney = { roundId: string; stake: number; payout: number };

type RoundData = Record<string, unknown>;
const HIDDEN: Card = { rank: 1, suit: '♠' };

/* SMUS 21 */

export type TwentyOneState = {
  phase: 'ready' | 'player' | 'done';
  deck: Card[];
  player: Card[];
  dealer: Card[];
  result: Outcome | null;
  round?: RoundMoney;
};

export const twentyOneReady = (): TwentyOneState => ({
  phase: 'ready',
  deck: [],
  player: [],
  dealer: [],
  result: null,
});

const finishTwentyOne = (s: TwentyOneState, result: Outcome): TwentyOneState => ({
  ...s,
  phase: 'done',
  result,
});

export function dealTwentyOne(deck = makeDeck()): TwentyOneState {
  const [[p1, p2, d1, d2], rest] = drawMany(deck, 4) as [Card[], Card[]];
  const s: TwentyOneState = {
    phase: 'player',
    deck: rest,
    player: [p1!, p2!],
    dealer: [d1!, d2!],
    result: null,
  };
  const playerNatural = bestTwentyOne(s.player).total === 21;
  const dealerNatural = bestTwentyOne(s.dealer).total === 21;
  if (playerNatural || dealerNatural) {
    return finishTwentyOne(s, playerNatural && dealerNatural ? 'ties' : playerNatural ? 'wins' : 'losses');
  }
  return s;
}

export function standTwentyOne(s: TwentyOneState): TwentyOneState {
  let deck = s.deck;
  const dealer = s.dealer.slice();
  while ((bestTwentyOne(dealer).total < 17 || bestTwentyOne(dealer).soft) && deck.length) {
    const [card, rest] = draw(deck);
    dealer.push(card);
    deck = rest;
  }
  const p = bestTwentyOne(s.player).total;
  const d = bestTwentyOne(dealer).total;
  return finishTwentyOne({ ...s, deck, dealer }, d > 21 || p > d ? 'wins' : p < d ? 'losses' : 'ties');
}

export function hitTwentyOne(s: TwentyOneState): TwentyOneState {
  const [card, deck] = draw(s.deck);
  const next = { ...s, deck, player: [...s.player, card] };
  const total = bestTwentyOne(next.player).total;
  if (total > 21) return finishTwentyOne(next, 'losses');
  if (total === 21) return standTwentyOne(next);
  return next;
}

export function twentyOneReason(s: TwentyOneState): string {
  const p = bestTwentyOne(s.player).total;
  const d = bestTwentyOne(s.dealer).total;
  const natural = (hand: Card[]) => hand.length === 2 && bestTwentyOne(hand).total === 21;
  if (natural(s.player) && natural(s.dealer)) return 'You and the dealer both have a natural 21.';
  if (natural(s.player)) return 'A natural 21 with your first two cards.';
  if (natural(s.dealer)) return 'The dealer had a natural 21.';
  if (p > 21) return `You went over 21 with ${p}.`;
  if (d > 21) return `The dealer went over 21 with ${d}.`;
  if (p === d) return `You both have ${p}.`;
  return p > d ? `Your ${p} beats the dealer’s ${d}.` : `The dealer’s ${d} beats your ${p}.`;
}

/* Five Dice: Flux */

export type DiceState = {
  values: number[];
  held: boolean[];
  rolls: number;
  wildFace: number;
  result: DiceScore | null;
  round?: RoundMoney;
};

export const diceReady = (): DiceState => ({
  values: [0, 0, 0, 0, 0],
  held: [false, false, false, false, false],
  rolls: 0,
  wildFace: 0,
  result: null,
});

export const startDice = (random = Math.random): DiceState => ({
  values: Array.from({ length: 5 }, () => rollDie(random)),
  held: [false, false, false, false, false],
  rolls: 1,
  wildFace: rollDie(random),
  result: null,
});

export const toggleDie = (s: DiceState, index: number): DiceState => ({
  ...s,
  held: s.held.map((h, i) => (i === index ? !h : h)),
});

export const scoreDice = (s: DiceState): DiceState => ({ ...s, result: diceHandScore(s.values, s.wildFace) });

export function rerollDice(s: DiceState, random = Math.random): DiceState {
  const next = {
    ...s,
    values: s.values.map((v, i) => (s.held[i] ? v : rollDie(random))),
    rolls: s.rolls + 1,
  };
  return next.rolls >= 3 ? scoreDice(next) : next;
}

/* Baccarat */

export type BaccaratSide = 'player' | 'banker' | 'ties';
export type BaccaratState = {
  player: Card[];
  banker: Card[];
  outcome: BaccaratSide | null;
  pick: BaccaratSide;
};

export const baccaratReady = (pick: BaccaratSide = 'player'): BaccaratState => ({
  player: [],
  banker: [],
  outcome: null,
  pick,
});

export function dealBaccarat(pick: BaccaratSide, deck = makeDeck()): BaccaratState {
  let [player, rest] = drawMany(deck, 2);
  let banker: Card[];
  [banker, rest] = drawMany(rest, 2);
  const playerInitial = baccaratTotal(player);
  const bankerInitial = baccaratTotal(banker);
  if (!(playerInitial >= 8 || bankerInitial >= 8)) {
    let playerThird: number | null = null;
    if (playerInitial <= 5) {
      const [card, next] = draw(rest);
      player = [...player, card];
      playerThird = baccaratValue(card);
      rest = next;
    }
    if (baccaratBankerDraws(bankerInitial, playerThird)) banker = [...banker, draw(rest)[0]];
  }
  const p = baccaratTotal(player);
  const b = baccaratTotal(banker);
  return { player, banker, outcome: p > b ? 'player' : b > p ? 'banker' : 'ties', pick };
}

/** How the player's pick fared. */
export function baccaratResult(s: BaccaratState): 'right' | 'wrong' | 'returned' {
  return s.outcome === s.pick ? 'right' : s.outcome === 'ties' ? 'returned' : 'wrong';
}

/* Five-Card Draw */

export type DrawState = {
  phase: 'ready' | 'draw' | 'done';
  deck: Card[];
  player: Card[];
  dealer: Card[];
  held: number[];
  result: Outcome | null;
  round?: RoundMoney;
};

export const drawReady = (): DrawState => ({
  phase: 'ready',
  deck: [],
  player: [],
  dealer: [],
  held: [],
  result: null,
});

export function dealDraw(deck = makeDeck()): DrawState {
  const [player, rest] = drawMany(deck, 5);
  const [dealer, left] = drawMany(rest, 5);
  return { phase: 'draw', deck: left, player, dealer, held: [], result: null };
}

export const toggleKeep = (s: DrawState, index: number): DrawState => ({
  ...s,
  held: s.held.includes(index) ? s.held.filter((i) => i !== index) : [...s.held, index],
});

export function finishDraw(s: DrawState): DrawState {
  let deck = s.deck;
  const take = () => {
    const [card, rest] = draw(deck);
    deck = rest;
    return card;
  };
  const dealerHeld = dealerPokerHolds(s.dealer);
  const player = s.player.map((card, i) => (s.held.includes(i) ? card : take()));
  const dealer = s.dealer.map((card, i) => (dealerHeld.includes(i) ? card : take()));
  const compare = comparePokerHands(evaluatePokerHand(player), evaluatePokerHand(dealer));
  return {
    ...s,
    deck,
    player,
    dealer,
    phase: 'done',
    result: compare > 0 ? 'wins' : compare < 0 ? 'losses' : 'ties',
  };
}

/* Craps */

export type CrapsRoll = { die1: number; die2: number; total: number; phase: 'comeout' | 'point' };
export type CrapsState = {
  phase: 'comeout' | 'point' | 'done';
  point: number | null;
  die1: number | null;
  die2: number | null;
  lastTotal: number | null;
  rolls: number;
  history: CrapsRoll[];
  result: 'wins' | 'losses' | 'pushes' | null;
  round?: RoundMoney;
};

export const crapsReady = (): CrapsState => ({
  phase: 'comeout',
  point: null,
  die1: null,
  die2: null,
  lastTotal: null,
  rolls: 0,
  history: [],
  result: null,
});

export function rollCraps(s: CrapsState, die1 = rollDie(), die2 = rollDie()): CrapsState {
  const total = die1 + die2;
  const phase: CrapsRoll['phase'] = s.phase === 'point' ? 'point' : 'comeout';
  const next: CrapsState = {
    ...s,
    die1,
    die2,
    lastTotal: total,
    rolls: s.rolls + 1,
    history: [{ die1, die2, total, phase }, ...s.history].slice(0, 8),
  };
  let result: CrapsState['result'] = null;
  if (phase === 'comeout') {
    if (total === 7 || total === 11) result = 'wins';
    else if (total === 2 || total === 3) result = 'losses';
    else if (total === 12) result = 'pushes';
    else return { ...next, point: total, phase: 'point' };
  } else if (total === s.point) result = 'wins';
  else if (total === 7) result = 'losses';
  return result ? { ...next, phase: 'done', result } : next;
}

/* Loading an unfinished SB round from the database (port of the old loadRound). */

const money = (round: ServerRound): RoundMoney => ({
  roundId: round.id,
  stake: round.stake,
  payout: round.payout,
});
const outcomeOf = (round: ServerRound) => (round.outcome as Outcome | null) ?? null;

export function twentyOneFromRound(round: ServerRound): TwentyOneState {
  const d = round.data as RoundData & { player: Card[]; dealer: Card[] };
  const done = round.status === 'done';
  return {
    phase: done ? 'done' : 'player',
    deck: [],
    player: d.player,
    dealer: done ? d.dealer : [d.dealer[0]!, HIDDEN],
    result: done ? outcomeOf(round) : null,
    round: money(round),
  };
}

export function diceFromRound(round: ServerRound): DiceState {
  const d = round.data as RoundData & { values: number[]; held: boolean[]; rolls: number; wild: number };
  return {
    values: d.values,
    held: d.held.slice(),
    rolls: d.rolls,
    wildFace: d.wild,
    result: round.status === 'done' ? diceHandScore(d.values, d.wild) : null,
    round: money(round),
  };
}

export function drawFromRound(round: ServerRound): DrawState {
  const d = round.data as RoundData & { player: Card[]; dealer: Card[] };
  const done = round.status === 'done';
  return {
    phase: done ? 'done' : 'draw',
    deck: [],
    player: d.player,
    dealer: done ? d.dealer : Array.from({ length: 5 }, () => HIDDEN),
    held: [],
    result: done ? outcomeOf(round) : null,
    round: money(round),
  };
}

export function crapsFromRound(round: ServerRound): CrapsState {
  const d = round.data as RoundData & {
    point: number | null;
    die1: number | null;
    die2: number | null;
    total: number | null;
    rolls: number;
    history: CrapsRoll[];
  };
  const done = round.status === 'done';
  return {
    phase: done ? 'done' : d.point === null ? 'comeout' : 'point',
    point: d.point,
    die1: d.die1,
    die2: d.die2,
    lastTotal: d.total,
    rolls: d.rolls,
    history: d.history ?? [],
    result: done ? (round.outcome as CrapsState['result']) : null,
    round: money(round),
  };
}

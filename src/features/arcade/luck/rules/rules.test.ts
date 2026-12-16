import { describe, expect, it } from 'vitest';
import {
  baccaratBankerDraws,
  baccaratTotal,
  bestTwentyOne,
  comparePokerHands,
  dealerPokerHolds,
  evaluatePokerHand,
  type Card,
  type Suit,
} from './cards';
import { diceHandScore, diceMultiplier } from './dice';
import {
  crapsReady,
  dealBaccarat,
  dealDraw,
  dealTwentyOne,
  finishDraw,
  hitTwentyOne,
  rerollDice,
  rollCraps,
  standTwentyOne,
  startDice,
  toggleDie,
} from './games';

const c = (rank: number, suit: Suit = '♠'): Card => ({ rank, suit });
/** A deck whose next draws (from the end) are `cards` in order. */
const stacked = (...cards: Card[]) => cards.slice().reverse();

describe('SMUS 21 totals', () => {
  it('counts sevens as 1 or 7 and aces as 1 or 11', () => {
    expect(bestTwentyOne([c(7), c(7), c(7)]).total).toBe(21);
    expect(bestTwentyOne([c(1), c(10)]).total).toBe(21);
    expect(bestTwentyOne([c(1), c(1), c(9)]).total).toBe(21);
    expect(bestTwentyOne([c(10), c(9), c(5)]).bust).toBe(true);
  });

  it('marks a soft 17', () => {
    expect(bestTwentyOne([c(1), c(6)]).soft).toBe(true);
    expect(bestTwentyOne([c(10), c(7)]).soft).toBe(true); // the seven can count as 1
    expect(bestTwentyOne([c(10), c(4), c(3)]).soft).toBe(false);
  });

  it('settles naturals at the deal', () => {
    const s = dealTwentyOne(stacked(c(1), c(13), c(9), c(8)));
    expect(s.phase).toBe('done');
    expect(s.result).toBe('wins');
  });

  it('busts on a hit over 21 and the dealer draws to 17', () => {
    let s = dealTwentyOne(stacked(c(10), c(6), c(10), c(2), c(13), c(5), c(5)));
    expect(s.phase).toBe('player');
    s = hitTwentyOne(s);
    expect(s.result).toBe('losses');
    s = standTwentyOne(dealTwentyOne(stacked(c(10), c(9), c(10), c(2), c(5), c(9))));
    expect(s.dealer.map((x) => x.rank)).toEqual([10, 2, 5]);
    expect(s.result).toBe('wins');
  });
});

describe('Five Dice: Flux', () => {
  it('scores patterns in priority order', () => {
    expect(diceHandScore([4, 4, 4, 4, 4], 1).label).toBe('Five of a kind');
    expect(diceHandScore([2, 3, 4, 5, 6], 1).label).toBe('Large straight');
    expect(diceHandScore([3, 3, 3, 2, 2], 1).label).toBe('Full house');
    expect(diceHandScore([1, 2, 3, 4, 6], 5).label).toBe('Small straight');
    expect(diceHandScore([1, 1, 2, 2, 5], 6).label).toBe('Two pairs');
    expect(diceHandScore([1, 2, 4, 5, 6], 3)).toMatchObject({ label: 'Chance', points: 18 });
  });

  it('adds the bonus for three or more bonus numbers', () => {
    const s = diceHandScore([6, 6, 6, 1, 2], 6);
    expect(s).toMatchObject({ label: 'Three of a kind', bonus: 15, points: 40 });
    expect(diceMultiplier('Full house', 3)).toBe(1.5);
    expect(diceMultiplier('One pair', 3)).toBe(0);
  });

  it('keeps held dice and scores on the third roll', () => {
    let s = startDice(() => 0); // all ones
    s = toggleDie(s, 0);
    s = rerollDice(s, () => 0.99);
    expect(s.values).toEqual([1, 6, 6, 6, 6]);
    expect(s.result).toBeNull();
    s = rerollDice(s, () => 0.99);
    expect(s.rolls).toBe(3);
    expect(s.result?.label).toBe('Four of a kind');
  });
});

describe('Baccarat', () => {
  it('totals only the last digit', () => {
    expect(baccaratTotal([c(7), c(8)])).toBe(5);
    expect(baccaratTotal([c(13), c(1)])).toBe(1);
  });

  it('applies the banker third-card rule', () => {
    expect(baccaratBankerDraws(5, null)).toBe(true);
    expect(baccaratBankerDraws(6, null)).toBe(false);
    expect(baccaratBankerDraws(3, 8)).toBe(false);
    expect(baccaratBankerDraws(6, 7)).toBe(true);
  });

  it('stops on a natural', () => {
    const s = dealBaccarat('banker', stacked(c(4), c(5), c(2), c(3)));
    expect(s.player).toHaveLength(2);
    expect(s.banker).toHaveLength(2);
    expect(s.outcome).toBe('player');
  });
});

describe('Five-Card Draw', () => {
  it('ranks hands', () => {
    expect(evaluatePokerHand([c(10), c(11), c(12), c(13), c(1)]).label).toBe('Royal flush');
    expect(evaluatePokerHand([c(1, '♥'), c(2), c(3), c(4), c(5)]).label).toBe('Straight');
    expect(evaluatePokerHand([c(9), c(9, '♥'), c(4), c(4, '♦'), c(2, '♣')]).label).toBe('Two pair');
  });

  it('compares kickers', () => {
    const a = evaluatePokerHand([c(9), c(9, '♥'), c(13), c(4, '♦'), c(2, '♣')]);
    const b = evaluatePokerHand([c(9, '♦'), c(9, '♣'), c(12), c(4), c(2, '♥')]);
    expect(comparePokerHands(a, b)).toBe(1);
  });

  it('dealer keeps pairs, then four to a flush, then a high card', () => {
    expect(dealerPokerHolds([c(9), c(9, '♥'), c(13, '♦'), c(4, '♦'), c(2, '♣')])).toEqual([0, 1]);
    expect(dealerPokerHolds([c(2), c(5), c(9), c(11), c(3, '♥')])).toEqual([0, 1, 2, 3]);
    expect(dealerPokerHolds([c(2), c(5, '♥'), c(9), c(13, '♦'), c(3, '♣')])).toEqual([3]);
  });

  it('swaps only the cards not kept', () => {
    const s = dealDraw();
    const kept = { ...s, held: [0, 1] };
    const done = finishDraw(kept);
    expect(done.player[0]).toEqual(s.player[0]);
    expect(done.player[1]).toEqual(s.player[1]);
    expect(done.phase).toBe('done');
  });
});

describe('Craps', () => {
  it('wins or loses on the first roll', () => {
    expect(rollCraps(crapsReady(), 3, 4).result).toBe('wins');
    expect(rollCraps(crapsReady(), 1, 2).result).toBe('losses');
    expect(rollCraps(crapsReady(), 6, 6).result).toBe('pushes');
  });

  it('sets a target and resolves it', () => {
    const s = rollCraps(crapsReady(), 2, 3);
    expect(s).toMatchObject({ phase: 'point', point: 5 });
    expect(rollCraps(s, 4, 4).phase).toBe('point');
    expect(rollCraps(s, 1, 4).result).toBe('wins');
    expect(rollCraps(s, 3, 4).result).toBe('losses');
  });
});

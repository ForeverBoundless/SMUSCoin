/*
 * Every arcade game. Luck games are practice play and never take or pay
 * SMUSBucks. Skill games are pure skill; `scoring: 'server'` is reserved for
 * Stage 2 games whose results the database will check.
 */

export type GameId = 'twentyone' | 'dice' | 'baccarat' | 'poker' | 'craps' | 'memory';
export type GameKind = 'luck' | 'skill';

export type GameInfo = {
  id: GameId;
  kind: GameKind;
  title: string;
  blurb: string;
  goal: string;
  steps: string[];
  /** How an SB round started on the old casino paid out. Shown only while finishing one. */
  oldPayout?: string;
  scoring?: 'practice' | 'server';
};

export const GAMES: GameInfo[] = [
  {
    id: 'twentyone',
    kind: 'luck',
    title: 'SMUS 21',
    blurb: 'Beat the dealer to 21',
    goal: 'Get closer to 21 than the dealer without going over.',
    steps: [
      'You and the dealer get two cards each. One dealer card stays face down.',
      'Press Hit to take another card, or Stand to stop. Going over 21 loses straight away.',
      'Number cards count as shown and J, Q and K count as 10. An ace counts as 1 or 11.',
      'House rule: a seven counts as 1 or 7, whichever helps the hand more.',
      'The dealer then draws until reaching 17, and also draws on a soft 17.',
      'An ace with a 10, J, Q or K as your first two cards is a natural, the best hand there is.',
    ],
    oldPayout: 'A win pays 1:1, a natural pays 3:2 and a tie returns the bet.',
  },
  {
    id: 'dice',
    kind: 'luck',
    title: 'Five Dice: Flux',
    blurb: 'Roll matching dice',
    goal: 'Roll five dice and make the best pattern you can in three rolls.',
    steps: [
      'After your first roll, tap the dice you want to keep.',
      'Roll the others again. You get up to two more rolls.',
      'Stop whenever you like. The third roll is scored automatically.',
      'Each round has a bonus number. Three or more dice showing it add 15 points.',
    ],
    oldPayout:
      'The bet comes back multiplied by the number next to your pattern. Three or more bonus numbers add 0.5× to a paying pattern.',
  },
  {
    id: 'baccarat',
    kind: 'luck',
    title: 'Baccarat',
    blurb: 'Pick the winning side',
    goal: 'Pick which hand will finish closer to 9: Player or Banker. Or call a tie.',
    steps: [
      'Choose a side, then deal. All cards are drawn automatically.',
      'Aces count as 1, cards 2 to 9 as shown, and 10, J, Q and K as 0.',
      'Only the last digit of a total counts, so 7 and 8 make 5.',
      'An 8 or 9 from the first two cards ends the round. Otherwise a third card may be drawn using the standard Punto Banco rules.',
      'Player and Banker are just the names of the two hands. You can pick either.',
    ],
  },
  {
    id: 'poker',
    kind: 'luck',
    title: 'Five-Card Draw',
    blurb: 'Build a poker hand',
    goal: 'Finish with a better poker hand than the dealer.',
    steps: [
      'You get five cards. Tap the ones you want to keep.',
      'The rest are swapped for new cards, once.',
      'The dealer swaps too, then both hands are compared.',
      'Best to worst: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, one pair, high card.',
    ],
    oldPayout: 'A win pays 0.95:1 and a tie returns the bet.',
  },
  {
    id: 'craps',
    kind: 'luck',
    title: 'Craps',
    blurb: 'Call it with two dice',
    goal: 'Win on your first roll, or set a target number and roll it again before a 7.',
    steps: [
      'On the first roll, 7 or 11 wins, 2 or 3 loses and 12 is a tie.',
      'Any other total becomes your target.',
      'Keep rolling until you hit the target (you win) or a 7 (you lose).',
      'The number strip on the table always shows what each total will do on your next roll.',
    ],
    oldPayout: 'A win pays 0.95:1 and a 12 on the first roll returns the bet.',
  },
  {
    id: 'memory',
    kind: 'skill',
    scoring: 'practice',
    title: 'Pair Panic',
    blurb: 'Find all the pairs',
    goal: 'Flip two cards at a time and find every matching pair.',
    steps: [
      'Cards that match stay face up. Cards that don’t will turn back over.',
      'The clock starts with your first flip.',
      'Try to clear the board in as few moves as possible. Your best is kept for each board size.',
    ],
  },
];

export const LUCK_GAMES = GAMES.filter((g) => g.kind === 'luck');
export const SKILL_GAMES = GAMES.filter((g) => g.kind === 'skill');

export function findGame(id: string | undefined): GameInfo | undefined {
  return GAMES.find((g) => g.id === id);
}

export const CHALLENGES: { game: GameId; text: string }[] = [
  { game: 'twentyone', text: 'get a natural 21 (an ace and a ten-value card) in SMUS 21.' },
  { game: 'dice', text: 'finish a Five Dice: Flux round with a straight.' },
  { game: 'memory', text: 'clear the 20-card board in Pair Panic.' },
  { game: 'baccarat', text: 'deal a Baccarat hand that ends on a natural 8 or 9.' },
  { game: 'poker', text: 'finish Five-Card Draw with two pair or better.' },
  { game: 'craps', text: 'set a target in Craps and hit it.' },
];

/** The same challenge for everyone on a given (UTC) day. */
export function todaysChallenge(now: number) {
  return CHALLENGES[Math.floor(now / 86_400_000) % CHALLENGES.length]!;
}

/** Where "Try it" goes. The Pair Panic challenge needs the biggest board. */
export function challengeLink(game: GameId): string {
  return game === 'memory' ? '/arcade/memory?size=expert' : `/arcade/${game}`;
}

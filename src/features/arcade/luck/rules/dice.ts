/* Five Dice: Flux scoring, ported unchanged from the old casino. */

export type DicePattern =
  | 'Five of a kind'
  | 'Large straight'
  | 'Four of a kind'
  | 'Full house'
  | 'Small straight'
  | 'Three of a kind'
  | 'Two pairs'
  | 'One pair'
  | 'Chance';

/** Pattern, practice points (null = sum of the dice), and the SB multiplier the database uses. */
export const DICE_PAYS: [DicePattern, number | null, number][] = [
  ['Five of a kind', 100, 5],
  ['Large straight', 75, 2],
  ['Four of a kind', 60, 1.5],
  ['Full house', 45, 1],
  ['Small straight', 35, 0.5],
  ['Three of a kind', 25, 0],
  ['Two pairs', 18, 0],
  ['One pair', 10, 0],
  ['Chance', null, 0],
];

export const DICE_EXAMPLES: Record<DicePattern, string> = {
  'Five of a kind': 'all five match',
  'Large straight': 'five in a row',
  'Four of a kind': 'four match',
  'Full house': 'three and a pair',
  'Small straight': 'four in a row',
  'Three of a kind': 'three match',
  'Two pairs': 'two pairs',
  'One pair': 'two match',
  Chance: 'anything else',
};

export type DiceScore = {
  label: DicePattern;
  base: number;
  bonus: number;
  wildCount: number;
  points: number;
};

export function diceHandScore(values: readonly number[], wildFace: number): DiceScore {
  const counts = new Map<number, number>();
  values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  const groups = [...counts.entries()]
    .map(([rank, count]) => ({ rank, count }))
    .sort((a, b) => b.count - a.count || b.rank - a.rank);
  const unique = [...new Set(values)].sort((a, b) => a - b);
  const joined = unique.join(',');
  const large = joined === '1,2,3,4,5' || joined === '2,3,4,5,6';
  const small = [
    [1, 2, 3, 4],
    [2, 3, 4, 5],
    [3, 4, 5, 6],
  ].some((seq) => seq.every((x) => unique.includes(x)));
  const top = groups[0]?.count ?? 0;
  const second = groups[1]?.count ?? 0;
  let label: DicePattern = 'Chance';
  let base = values.reduce((sum, n) => sum + n, 0);
  if (top === 5) [label, base] = ['Five of a kind', 100];
  else if (large) [label, base] = ['Large straight', 75];
  else if (top === 4) [label, base] = ['Four of a kind', 60];
  else if (top === 3 && second === 2) [label, base] = ['Full house', 45];
  else if (small) [label, base] = ['Small straight', 35];
  else if (top === 3) [label, base] = ['Three of a kind', 25];
  else if (top === 2 && second === 2) [label, base] = ['Two pairs', 18];
  else if (top === 2) [label, base] = ['One pair', 10];
  const wildCount = values.filter((v) => v === wildFace).length;
  const bonus = wildCount >= 3 ? 15 : 0;
  return { label, base, bonus, wildCount, points: base + bonus };
}

/** The SB multiplier for a finished SB round (used only to explain an old round's payout). */
export function diceMultiplier(label: DicePattern, wildCount: number): number {
  const base = DICE_PAYS.find((row) => row[0] === label)?.[2] ?? 0;
  return base > 0 && wildCount >= 3 ? base + 0.5 : base;
}

export const rollDie = (random = Math.random) => 1 + Math.floor(random() * 6);

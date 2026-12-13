# SMUSCoin Casino

SMUSCoin Casino lives at /casino/ with six tables. Pick a game from the row at the top; it opens in one table below with a short goal, a prompt saying what to do next, only the moves available right then, a How to play panel and a session-only record.

## Betting SMUSBucks

Signed-in players can bet fictional SB (1 to 1,000 per round, two decimals at most) at five tables, using the same balance as trading and the marketplace. Practice mode stakes nothing. SB has no real-money value and cannot be bought or cashed out.

| Table | Payout | House edge with best play |
|---|---|---|
| SMUS 21 | win 1:1, natural 3:2, tie returned | about 0.9% |
| Five Dice: Flux | total returned: five of a kind 5×, large straight 2×, four of a kind 1.5×, full house 1×, small straight 0.5×, else 0; Flux adds 0.5× to a paying hand | about 4% |
| Baccarat | Player 1:1, Banker 0.95:1, Tie 8:1; a tie returns Player/Banker bets | about 1% (Tie bet about 14%) |
| Five-Card Draw | win 0.95:1, tie returned | about 2% |
| Craps | win 0.95:1, 12 on the come-out returned | about 1.1% |

Pair Panic takes no bets: it is a skill puzzle that a script with perfect recall would always beat.

The database shuffles, rolls, applies the rules and pays in one transaction per move; the browser cannot read hidden cards or set results. The stake is taken when the round starts, and an unfinished round (one per table) resumes on the next visit.

Setup: run `supabase/migrations/20261212_casino_betting.sql` once in the Supabase SQL Editor.

## SMUS 21

A blackjack-style game against a dealer. It uses a custom SMUS rule for sevens and has no double-down action.

- Each hand uses a freshly shuffled standard 52-card deck. You and the dealer receive two cards; one dealer card stays face down while you act.
- Hit to draw one card or Stand to end your turn. Your turn ends automatically if you exceed 21 or reach 21.
- Aces count as 1 or 11. Sevens count as 1 or 7. Face cards count as 10. The flexible values apply to both the player and dealer hands; each hand uses its highest total at or below 21, if one exists.
- After you stand, the dealer reveals the hidden card and draws on totals below 17 and on a soft 17.
- A two-card 21 is a natural. It beats a 21 made with more cards; two naturals tie. Otherwise, the higher total wins without going over 21.

Wins, losses and ties are tallied in the session record. There is no double down.

## Five Dice: Flux

A five-dice hand-building game.

- Press Roll to start. This is roll 1 of a maximum of 3; you can reroll up to twice.
- Click dice to keep or release them. Kept dice stay while the others are rerolled.
- Press Stop here to score early; the third roll scores automatically. The hand is scored once, using its highest-priority qualifying pattern.
- Pattern priority and base values: five of a kind (100), large straight (75), four of a kind (60), full house (45), small straight (35), three of a kind (25), two pairs (18), one pair (10), then chance (the sum of all five dice).
- **Flux rule:** a face is chosen at random each round. Three or more dice showing it add 15 bonus points.

Points are session-only and apply to the record; when betting, the multipliers above decide the payout.

## Pair Panic

A matching-card puzzle with three board sizes.

- Choose Easy (12 cards), Standard (16 cards) or Expert (20 cards). Changing the difficulty immediately creates a newly shuffled board; **New board** reshuffles the selected size.
- Turn over two face-down cards at a time. Matching symbols stay face up; mismatches turn back over after a short pause.
- Every two-card attempt counts as one move. The clock starts on the first flip.
- Clear the whole board. The timer records elapsed time, but personal bests are based on the fewest moves for each difficulty (time does not break a moves tie).

## Baccarat

A complete Punto Banco round with automatic drawing rules.

- Choose Player, Banker or Tie, then deal two cards to Player and Banker.
- Aces count as 1, 2–9 count at face value, and 10s and face cards count as 0. Only the final digit of a hand total counts.
- If either initial hand totals 8 or 9, it is a natural and no further cards are drawn.
- Otherwise Player draws on 0–5 and stands on 6–7. Banker then follows the standard third-card matrix based on its total and, when applicable, Player's third-card value. If Player stands, Banker draws on 0–5.
- The higher final total wins; equal totals are recorded as a tie.

The table records Player, Banker and tie results.

## Five-Card Draw

A complete five-card draw showdown against a simple dealer strategy.

- Each side receives five cards from one standard 52-card deck.
- Select any cards to hold. Unselected cards are discarded and replaced once.
- The dealer chooses holds using a simple strategy: keeps made straights or better, pairs, four-card flush draws, and otherwise the highest queen, king or ace if present. The dealer draws replacements from the same deck.
- Hands rank from strongest to weakest: straight flush (including a royal flush), four of a kind, full house, flush, straight, three of a kind, two pair, one pair and high card. Aces can be high or low in a straight.
- The stronger hand wins. Ranks and kickers break ties within a hand category; identical hand values tie.

The table records wins, losses and ties.

## Craps

Pass-line rules.

- Roll two dice for the come-out. A 7 or 11 wins; 2 or 3 loses; 12 is a push.
- Any other total becomes the point: 4, 5, 6, 8, 9 or 10.
- Keep rolling. Hitting the point before a 7 wins the round.
- A 7 before the point is a seven-out and loses the round.
- The table shows the dice, what each total will do on the next roll, and your recent rolls.

## Daily challenge

A one-line daily prompt can direct players to any of the six games. Completing it awards no bonus.

## Session records

Records are stored in page memory only and reset when the page is reloaded. The reset control clears all six game records without changing any balance.

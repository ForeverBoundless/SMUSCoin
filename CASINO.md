# SMUSCoin Casino

SMUSCoin Casino lives at /casino/ as a six-table, free-play arcade. Each game has its own table layout, complete round controls, written rules and a session-only record. There are no wagers, chips, stakes, SB or SMUSBucks transfers, currency payouts or redeemable prizes.

## SMUS 21

A blackjack-style game against a dealer. It uses a custom SMUS rule for sevens and has no double-down action.

- Each hand uses a freshly shuffled standard 52-card deck. You and the dealer receive two cards; one dealer card stays face down while you act.
- Hit to draw one card or Stand to end your turn. Your turn ends automatically if you exceed 21 or reach 21.
- Aces count as 1 or 11. Sevens count as 1 or 7. Face cards count as 10. The flexible values apply to both the player and dealer hands; each hand uses its highest total at or below 21, if one exists.
- After you stand, the dealer reveals the hidden card and draws on totals below 17 and on a soft 17.
- A two-card 21 is a natural. It beats a 21 made with more cards; two naturals tie. Otherwise, the higher total wins without going over 21.

Wins, losses and ties affect only the temporary session record. There is no double down, wager or payout.

## Five Dice: Flux

A five-dice hand-building game.

- Five dice are rolled automatically to begin. This is roll 1 of a maximum of 3; you can reroll up to twice.
- Click dice to hold or release them. Held dice stay while unheld dice are rerolled.
- Score early, or score after the third roll. The hand is scored once, using its highest-priority qualifying pattern.
- Pattern priority and base values: five of a kind (100), large straight (75), four of a kind (60), full house (45), small straight (35), three of a kind (25), two pairs (18), one pair (10), then chance (the sum of all five dice).
- **Flux rule:** a face is chosen at random each round. Three or more dice showing it add 15 bonus points.

Points are session-only. They cannot be transferred, exchanged or redeemed.

## Pair Panic

A matching-card puzzle with three board sizes.

- Choose Easy (12 cards), Standard (16 cards) or Expert (20 cards). Changing the difficulty immediately creates a newly shuffled board; **New board** reshuffles the selected size.
- Turn over two face-down cards at a time. Matching symbols stay face up; mismatches turn back over after a short pause.
- Every two-card attempt counts as one move. The clock starts on the first flip.
- Clear the whole board. The timer records elapsed time, but personal bests are based on the fewest moves for each difficulty (time does not break a moves tie).

## Baccarat

A complete Punto Banco round with automatic drawing rules. There are no Player or Banker bets.

- Two cards are dealt to Player and Banker.
- Aces count as 1, 2–9 count at face value, and 10s and face cards count as 0. Only the final digit of a hand total counts.
- If either initial hand totals 8 or 9, it is a natural and no further cards are drawn.
- Otherwise Player draws on 0–5 and stands on 6–7. Banker then follows the standard third-card matrix based on its total and, when applicable, Player's third-card value. If Player stands, Banker draws on 0–5.
- The higher final total wins; equal totals are recorded as a tie.

The table records Player, Banker and tie results only.

## Five-Card Draw

A complete five-card draw showdown against a simple dealer strategy.

- Each side receives five cards from one standard 52-card deck.
- Select any cards to hold. Unselected cards are discarded and replaced once.
- The dealer chooses holds using a simple strategy: keeps made straights or better, pairs, four-card flush draws, and otherwise the highest queen, king or ace if present. The dealer draws replacements from the same deck.
- Hands rank from strongest to weakest: straight flush (including a royal flush), four of a kind, full house, flush, straight, three of a kind, two pair, one pair and high card. Aces can be high or low in a straight.
- The stronger hand wins. Ranks and kickers break ties within a hand category; identical hand values tie.

The table records wins, losses and ties only. No poker chips or wagers are used.

## Craps

A pass-line rules simulation with no stake placed.

- Roll two dice for the come-out. A 7 or 11 wins; 2, 3 or 12 loses.
- Any other total becomes the point: 4, 5, 6, 8, 9 or 10.
- Keep rolling. Hitting the point before a 7 wins the round.
- A 7 before the point is a seven-out and loses the round.
- The table shows the current phase, point, dice result and recent roll history.

## Daily challenge

A rotating prompt can direct players to any of the six games. It has no entry cost and completing it does not award currency, items or prizes.

## Session records

Records are stored in page memory only and reset when the page is reloaded. The reset control clears all six game records without changing any SMUSCoin or SMUSBucks account data.

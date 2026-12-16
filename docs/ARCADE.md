# SMUSCoin Arcade

The arcade lives at `#/arcade` and is split into two sections:

- **Luck**: SMUS 21, Five Dice: Flux, Baccarat, Five-Card Draw and Craps.
- **Skill**: Pair Panic. More skill games can be added here later.

Each game opens on its own page (`#/arcade/<game>`) with a short goal, a prompt that says what to do next, only the moves that make sense right then, a How to play panel and a record for the current visit.

## Practice play only

**Luck games never take or pay SmusBucks (SB).** The app has no way to bet SB on SMUS 21, Five Dice: Flux, Baccarat, Five-Card Draw or Craps. Every luck round is dealt, rolled and scored in the browser and changes nothing on your account. There are no SB bets between players either.

Skill games are just for fun for now. Nothing is at stake.

### Unfinished SB rounds from the old casino

Before this rebuild, the old `/casino/` page let signed-in players bet SB. A player who left a round unfinished still has SB on the table. So that money isn't stuck, the arcade checks for open rounds (`smus_casino_state`) when you're signed in:

- The Arcade page and the game picker flag any game with an open round.
- That game's table loads the round, marked **SB round**, and lets you finish it with the database (`smus_casino_action`). The database deals, rolls and settles it exactly as before.
- Once it settles, the table goes back to practice play.

The app never calls `smus_casino_start`, so no new SB round can be opened. Baccarat rounds were settled the moment they were dealt, so they can never be left open.

How those old rounds pay out:

| Table           | Payout                                                                                                                                                                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SMUS 21         | win 1:1, natural 3:2, tie returned                                                                                                                                               |
| Five Dice: Flux | stake × multiplier: five of a kind 5×, large straight 2×, four of a kind 1.5×, full house 1×, small straight 0.5×, else 0. Three or more bonus numbers add 0.5× to a paying hand |
| Five-Card Draw  | win 0.95:1, tie returned                                                                                                                                                         |
| Craps           | win 0.95:1, 12 on the first roll returned                                                                                                                                        |

## SMUS 21

A blackjack-style game against a dealer, with a SMUS rule for sevens and no double down.

- Each hand uses a freshly shuffled 52-card deck. You and the dealer get two cards; one dealer card stays face down while you play.
- Hit to draw a card or Stand to stop. Your turn ends by itself if you go over 21 or reach 21.
- Aces count as 1 or 11. Sevens count as 1 or 7. J, Q and K count as 10. Each hand uses its best total at or below 21.
- After you stand, the dealer turns the hidden card over and draws below 17 and on a soft 17.
- A two-card 21 is a natural. It beats a 21 made with more cards; two naturals tie. Otherwise the higher total without going over wins.

## Five Dice: Flux

- Roll five dice. You get up to two more rolls.
- Tap dice to keep them; the others are rolled again.
- Press Stop here to score early. The third roll is scored automatically, using the best pattern the dice make.
- Patterns and points: five of a kind 100, large straight 75, four of a kind 60, full house 45, small straight 35, three of a kind 25, two pairs 18, one pair 10, otherwise the sum of the dice.
- **Flux rule:** each round picks a bonus number. Three or more dice showing it add 15 points.

## Baccarat

A complete Punto Banco round with the standard drawing rules.

- Pick Player, Banker or Tie, then deal. All cards are drawn automatically.
- Aces count as 1, 2 to 9 as shown, and 10, J, Q and K as 0. Only the last digit of a total counts.
- If either first hand totals 8 or 9, nobody draws.
- Otherwise Player draws on 0 to 5 and stands on 6 or 7. Banker then follows the standard third-card table; if Player stood, Banker draws on 0 to 5.
- The higher final total wins. Equal totals are a tie.

## Five-Card Draw

- You and the dealer each get five cards from one deck.
- Tap the cards you want to keep. The rest are swapped once.
- The dealer keeps straights or better, pairs, four-card flush draws, or otherwise its highest queen, king or ace, and swaps the rest.
- Hands from best to worst: straight flush, four of a kind, full house, flush, straight, three of a kind, two pair, one pair, high card. Aces can be high or low in a straight.
- Ranks and kickers break ties inside a hand type; identical hands tie.

## Craps

Pass-line rules.

- On the first roll, 7 or 11 wins, 2 or 3 loses and 12 is a tie.
- Any other total (4, 5, 6, 8, 9 or 10) becomes your target.
- Keep rolling: the target wins, a 7 loses.
- The number strip always shows what each total will do on your next roll, and your recent rolls are listed under it.

## Pair Panic (skill)

- Choose 12, 16 or 20 cards. Changing the size deals a new board; New board reshuffles the current size.
- Turn over two cards at a time. Matches stay face up; misses turn back after a short pause.
- Each pair of flips is one move. The clock starts on the first flip.
- Clear the board. Your best for each size is the fewest moves.

## Daily challenge

A one-line prompt under the game list points to one of the six games each day (UTC). Completing it awards nothing.

## Records

Results are kept in memory for the current visit and are shared across the arcade until the tab is closed or reloaded. Reset all records clears them without touching any balance.

## Where the code lives

- `src/features/arcade/luck/rules/`: the rules of each luck game as pure, tested functions.
- `src/features/arcade/luck/`: one table component per luck game.
- `src/features/arcade/skill/`: Pair Panic and its rules.
- `src/features/arcade/rounds.ts`: reading and finishing unfinished SB rounds.
- `src/lib/api/arcade.ts`: the only code that calls `smus_casino_state` and `smus_casino_action`.

To add a skill game, add it to `GAMES` in `src/features/arcade/catalog.ts` with `kind: 'skill'` and a `scoring` value (`'practice'` today; `'server'` is reserved for games whose results the database will check), then add its table to `GamePage.tsx`.

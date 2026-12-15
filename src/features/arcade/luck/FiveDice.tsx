import { useState } from 'react';
import { plural, sb } from '@/lib/format';
import type { GameInfo } from '../catalog';
import { useServerRound } from '../rounds';
import { arcadeStats } from '../stats';
import { TableButtons } from '../table/controls';
import { GameTable, type TableView } from '../table/GameTable';
import { resultTitle } from '../table/result';
import { DieButton, Pips } from '../table/pieces';
import { cn } from '@/lib/cn';
import { DICE_EXAMPLES, DICE_PAYS, diceHandScore, diceMultiplier } from './rules/dice';
import {
  diceFromRound,
  diceReady,
  rerollDice,
  scoreDice,
  startDice,
  toggleDie,
  type DiceState,
} from './rules/games';

export function FiveDice({ game }: { game: GameInfo }) {
  const server = useServerRound('dice', (r) => {
    const result = diceFromRound(r).result;
    if (result) arcadeStats.dice(result.points);
  });
  const [practice, setPractice] = useState(diceReady);
  const [games, setGames] = useState(0);
  // Dice kept during an SB round stay in the browser until the next roll is sent.
  const [roundHeld, setRoundHeld] = useState<{ key: string; held: boolean[] } | null>(null);

  const base = server.round ? diceFromRound(server.round) : practice;
  const roundKey = server.round ? `${server.round.id}:${base.rolls}` : '';
  const g = server.round && roundHeld?.key === roundKey ? { ...base, held: roundHeld.held } : base;
  const money = g.round;

  function play(next: DiceState) {
    if (next.result && !practice.result) arcadeStats.dice(next.result.points);
    setPractice(next);
  }
  function start() {
    server.leave();
    setGames((n) => n + 1);
    play(startDice());
  }
  function toggle(index: number) {
    if (server.round) setRoundHeld({ key: roundKey, held: g.held.map((h, i) => (i === index ? !h : h)) });
    else setPractice(toggleDie(practice, index));
  }

  const rolled = g.rolls > 0;
  const done = Boolean(g.result);
  const choosing = rolled && !done;
  const now = rolled ? diceHandScore(g.values, g.wildFace) : null;
  const kept = g.held.filter(Boolean).length;

  const felt = (
    <>
      <div className="dice-row" key={`${server.round?.id ?? games}-${g.rolls}`}>
        {g.values.map((v, i) => (
          <DieButton
            key={i}
            value={v}
            kept={choosing && g.held[i]!}
            rolled={!g.held[i]}
            choosing={choosing}
            onClick={() => toggle(i)}
          />
        ))}
      </div>
      {rolled ? (
        <p className="bonus">
          <span className="mini-die" role="img" aria-label={String(g.wildFace)}>
            <Pips value={g.wildFace} />
          </span>
          <span>
            Bonus number this round is {g.wildFace}. Get three or more for{' '}
            {money ? 'an extra 0.5× on a paying pattern' : '15 extra points'}.
          </span>
        </p>
      ) : (
        <p className="bonus">A bonus number is picked with your first roll.</p>
      )}
    </>
  );

  const reference = (
    <>
      <h3 className="mb-2.5 text-center text-[13px] font-medium text-muted">
        {money ? 'What each pattern pays' : 'What each pattern scores'}
      </h3>
      <ol className="paytable">
        {DICE_PAYS.map(([label, points, mult]) => (
          <li key={label} className={cn(now?.label === label && 'current')}>
            <span>
              {label}
              <small>{DICE_EXAMPLES[label]}</small>
            </span>
            <b>{money ? `${mult}×` : points === null ? 'sum' : `${points} pts`}</b>
          </li>
        ))}
      </ol>
    </>
  );

  let view: TableView;
  if (choosing && now) {
    const left = 3 - g.rolls;
    const worth = money ? diceMultiplier(now.label, now.wildCount) : 0;
    view = {
      felt,
      reference,
      title:
        now.label +
        (money
          ? worth > 0
            ? `, worth ${sb(money.stake * worth)}`
            : ', pays nothing yet'
          : `, worth ${plural(now.points, 'point')}`),
      text: `Tap the dice you want to keep, then roll the rest. ${plural(left, 'roll')} left.`,
      controls: (
        <TableButtons
          actions={[
            {
              label: kept === 5 ? 'All dice kept' : kept ? `Roll the other ${5 - kept}` : 'Roll all 5 again',
              primary: kept < 5,
              disabled: kept === 5,
              onClick: () =>
                server.round
                  ? server.move(
                      'reroll',
                      g.held.flatMap((h, i) => (h ? [i] : [])),
                    )
                  : play(rerollDice(practice)),
            },
            {
              label: 'Stop here',
              hint: money
                ? worth > 0
                  ? `Take ${sb(money.stake * worth)}`
                  : 'Ends the round with no payout'
                : `Score ${plural(now.points, 'point')}`,
              primary: kept === 5,
              onClick: () => (server.round ? server.move('score') : play(scoreDice(practice))),
            },
          ]}
        />
      ),
    };
  } else {
    const r = g.result;
    const restart = (
      <TableButtons
        actions={[{ label: done ? 'Roll again' : 'Roll the dice', primary: true, onClick: start }]}
      />
    );
    if (r && money) {
      view = {
        felt,
        reference,
        ...resultTitle('ties', money),
        text:
          r.label +
          (money.payout
            ? `, ${diceMultiplier(r.label, r.wildCount)}× your ${sb(money.stake)} bet.`
            : ' doesn’t pay.'),
        controls: restart,
      };
    } else if (r) {
      view = {
        felt,
        reference,
        title: `${r.label}: ${plural(r.points, 'point')}`,
        tone: 'tie',
        text: r.bonus ? 'Includes the 15 point bonus.' : 'Roll again to try for more.',
        controls: restart,
      };
    } else {
      view = {
        felt,
        reference,
        title: 'Ready to roll',
        text: 'You get three rolls to build a pattern.',
        controls: restart,
      };
    }
  }

  return (
    <GameTable game={game} view={view} round={server.tableRound} busy={server.busy} error={server.error} />
  );
}

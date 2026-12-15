import { useState } from 'react';
import { cn } from '@/lib/cn';
import type { GameInfo } from '../catalog';
import { useServerRound } from '../rounds';
import { arcadeStats } from '../stats';
import { TableButtons } from '../table/controls';
import { GameTable, type TableView } from '../table/GameTable';
import { resultTitle } from '../table/result';
import { StaticDie } from '../table/pieces';
import { crapsFromRound, crapsReady, rollCraps, type CrapsState } from './rules/games';

const TOTALS = Array.from({ length: 11 }, (_, i) => i + 2);

export function Craps({ game }: { game: GameInfo }) {
  const server = useServerRound('craps', (r) =>
    arcadeStats.record('craps', r.outcome as 'wins' | 'losses' | 'pushes'),
  );
  const [practice, setPractice] = useState(crapsReady);
  const [games, setGames] = useState(0);
  const g = server.round ? crapsFromRound(server.round) : practice;
  const inRound = Boolean(server.round) && g.phase !== 'done';

  function play(next: CrapsState) {
    if (next.phase === 'done' && next.result) arcadeStats.record('craps', next.result);
    setPractice(next);
  }
  function roll() {
    if (server.round) void server.move('roll');
    else play(rollCraps(practice));
  }
  function newRound() {
    server.leave();
    setGames((n) => n + 1);
    play(rollCraps(crapsReady()));
  }

  const done = g.phase === 'done';
  const pointPhase = g.phase === 'point';
  // Once a round ends, keep showing the strip as it stood for the deciding roll.
  const usedPoint = pointPhase || (done && g.history[0]?.phase === 'point');
  const meaning = (n: number): [string, string] => {
    if (usedPoint) return n === g.point ? ['win', 'Win'] : n === 7 ? ['loss', 'Lose'] : ['', 'Roll on'];
    if (n === 7 || n === 11) return ['win', 'Win'];
    if (n === 2 || n === 3) return ['loss', 'Lose'];
    if (n === 12) return ['tie', 'Tie'];
    return ['target', 'Target'];
  };
  const rollKey = `${server.round?.id ?? games}-${g.rolls}`;

  const felt = (
    <>
      <div className="craps-roll">
        <StaticDie key={rollKey + 'a'} value={g.die1} />
        <StaticDie key={rollKey + 'b'} value={g.die2} />
        <strong aria-label={g.lastTotal ? `Total ${g.lastTotal}` : undefined}>{g.lastTotal ?? ''}</strong>
      </div>
      <p className="strip-label">{done ? 'How that roll was judged' : 'What your next roll can do'}</p>
      <ul className="strip">
        {TOTALS.map((n) => {
          const [tone, word] = meaning(n);
          return (
            <li key={n} className={cn(tone, g.lastTotal === n && 'rolled')}>
              <b>{n}</b>
              <span>{word}</span>
            </li>
          );
        })}
      </ul>
      {g.history.length > 1 && (
        <p className="history">
          Your rolls, newest first: {g.history.map((r) => r.total).join(', ')}
          {g.rolls > g.history.length ? ' and earlier' : ''}
        </p>
      )}
    </>
  );

  let view: TableView;
  if (pointPhase) {
    view = {
      felt,
      title: `Roll a ${g.point} to win`,
      text: 'A 7 loses. Anything else and you roll again.',
      controls: <TableButtons actions={[{ label: 'Roll again', primary: true, onClick: roll }]} />,
    };
  } else if (inRound) {
    view = {
      felt,
      title: 'Your bet is down',
      text: 'Make your first roll.',
      controls: <TableButtons actions={[{ label: 'Roll the dice', primary: true, onClick: roll }]} />,
    };
  } else {
    let summary: Pick<TableView, 'title' | 'text' | 'tone'>;
    if (done && g.result) {
      const t = g.lastTotal;
      summary = {
        ...resultTitle(g.result === 'pushes' ? 'ties' : g.result, g.round),
        text: usedPoint
          ? g.result === 'wins'
            ? `You hit your target of ${g.point}.`
            : `A 7 arrived before your ${g.point}.`
          : g.result === 'wins'
            ? `${t} wins on the first roll.`
            : g.result === 'losses'
              ? `${t} loses on the first roll.`
              : '12 on the first roll is a tie.',
      };
    } else {
      summary = { title: 'Make your first roll', text: '7 or 11 wins right away. 2 or 3 loses.' };
    }
    view = {
      felt,
      ...summary,
      controls: (
        <TableButtons
          actions={[{ label: done ? 'Roll a new round' : 'Roll the dice', primary: true, onClick: newRound }]}
        />
      ),
    };
  }

  return (
    <GameTable game={game} view={view} round={server.tableRound} busy={server.busy} error={server.error} />
  );
}

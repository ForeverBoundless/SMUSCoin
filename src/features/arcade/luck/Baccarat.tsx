import { useState } from 'react';
import type { GameInfo } from '../catalog';
import { arcadeStats } from '../stats';
import { Choices, TableButtons } from '../table/controls';
import { GameTable, type TableView } from '../table/GameTable';
import { resultTitle } from '../table/result';
import { CardSlots, PlayingCard, Seat } from '../table/pieces';
import { baccaratTotal, type Card } from './rules/cards';
import { baccaratReady, baccaratResult, dealBaccarat, type BaccaratSide } from './rules/games';

const SIDE_NAMES: Record<BaccaratSide, string> = { player: 'Player', banker: 'Banker', ties: 'Tie' };

/* Baccarat is dealt in one go, so it never has an unfinished SB round to finish. */
export function Baccarat({ game }: { game: GameInfo }) {
  const [g, setG] = useState(() => baccaratReady());
  const [pick, setPick] = useState<BaccaratSide>('player');
  const [deals, setDeals] = useState(0);
  const done = g.outcome !== null;
  const shownPick = done ? g.pick : pick;

  function deal() {
    const next = dealBaccarat(pick);
    arcadeStats.record('baccarat', baccaratResult(next));
    setDeals((n) => n + 1);
    setG(next);
  }

  const hand = (side: 'player' | 'banker', cards: Card[]) => (
    <Seat
      label={
        <>
          {SIDE_NAMES[side]}
          {shownPick === side && <em>your pick</em>}
        </>
      }
      total={done ? String(baccaratTotal(cards)) : ''}
      winner={done && (g.outcome === side || g.outcome === 'ties')}
    >
      {done ? cards.map((c, i) => <PlayingCard key={i} card={c} />) : <CardSlots count={2} />}
    </Seat>
  );

  let summary: Pick<TableView, 'title' | 'text' | 'tone'>;
  if (done) {
    const p = baccaratTotal(g.player);
    const b = baccaratTotal(g.banker);
    const result = baccaratResult(g);
    summary = {
      tone: resultTitle(result === 'right' ? 'wins' : result === 'returned' ? 'ties' : 'losses').tone,
      title: result === 'right' ? 'You called it' : result === 'returned' ? 'It’s a tie' : 'Not this time',
      text:
        g.outcome === 'ties'
          ? `Both hands finished on ${p}.`
          : `${SIDE_NAMES[g.outcome!]} wins, ${Math.max(p, b)} to ${Math.min(p, b)}.`,
    };
  } else {
    summary = {
      title: 'Who will finish closer to 9?',
      text: 'Choose below, then deal. The cards play themselves.',
    };
  }

  const view: TableView = {
    ...summary,
    felt: (
      <div className="duel" key={deals}>
        {hand('player', g.player)}
        {hand('banker', g.banker)}
      </div>
    ),
    controls: (
      <>
        <Choices
          label="Which hand will win?"
          value={pick}
          onChange={setPick}
          options={[
            { value: 'player', label: 'Player' },
            { value: 'ties', label: 'Tie' },
            { value: 'banker', label: 'Banker' },
          ]}
        />
        <TableButtons
          actions={[{ label: done ? 'Deal again' : 'Deal cards', primary: true, onClick: deal }]}
        />
      </>
    ),
  };

  return <GameTable game={game} view={view} />;
}

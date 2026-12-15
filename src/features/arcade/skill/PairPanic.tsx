import { useEffect, useState, type CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import type { GameInfo } from '../catalog';
import { arcadeStats, useArcadeStats } from '../stats';
import { Choices, TableButtons } from '../table/controls';
import { GameTable, type TableView } from '../table/GameTable';
import '../table/arcade.css';
import {
  canFlip,
  clock,
  elapsedSeconds,
  flip,
  hideMiss,
  LAYOUTS,
  newBoard,
  type BoardSize,
} from './pairPanic';

/** Read the clock only from event handlers and timers, never while rendering. */
const timestamp = () => Date.now();

const SIZES = (Object.keys(LAYOUTS) as BoardSize[]).map((value) => ({ value, label: LAYOUTS[value].label }));

export function PairPanic({ game, initialSize = 'easy' }: { game: GameInfo; initialSize?: BoardSize }) {
  const [board, setBoard] = useState(() => newBoard(initialSize));
  const [now, setNow] = useState(0);
  const best = useArcadeStats().memory.best[board.size];
  const running = board.startedAt > 0 && !board.done;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(timestamp()), 250);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (!board.missed) return;
    const timer = setTimeout(() => setBoard(hideMiss), 850);
    return () => clearTimeout(timer);
  }, [board.missed]);

  function onFlip(index: number) {
    if (!canFlip(board, index)) return;
    const at = timestamp();
    const next = flip(board, index, at);
    if (next.done) arcadeStats.boardCleared(next.size, next.moves);
    setNow(at);
    setBoard(next);
  }
  function restart(size: BoardSize) {
    setNow(0);
    setBoard(newBoard(size));
  }

  const layout = LAYOUTS[board.size];
  const pairs = board.cards.filter((c) => c.matched).length / 2;
  const elapsed = elapsedSeconds(board, now);

  const felt = (
    <>
      <dl className="meters">
        <div>
          <dt>Moves</dt>
          <dd>{board.moves}</dd>
        </div>
        <div>
          <dt>Pairs found</dt>
          <dd>
            {pairs} of {layout.pairs}
          </dd>
        </div>
        <div>
          <dt>Time</dt>
          <dd>{clock(elapsed)}</dd>
        </div>
        <div>
          <dt>Best</dt>
          <dd>{best === null ? 'None yet' : plural(best, 'move')}</dd>
        </div>
      </dl>
      <div className="pair-grid" style={{ '--cols': layout.cols } as CSSProperties}>
        {board.cards.map((card, i) => {
          const up = card.flipped || card.matched;
          return (
            <button
              key={i}
              type="button"
              className={cn('pair', card.matched ? 'matched' : up && 'up')}
              aria-label={
                up ? `${card.matched ? 'Matched' : 'Showing'} ${card.symbol}` : `Hidden card ${i + 1}`
              }
              aria-disabled={up || board.missed || board.done}
              onClick={() => onFlip(i)}
            >
              <span aria-hidden>{up ? card.symbol : '✦'}</span>
            </button>
          );
        })}
      </div>
    </>
  );

  let summary: Pick<TableView, 'title' | 'text' | 'tone'>;
  if (board.done)
    summary = {
      title: 'Board cleared',
      tone: 'win',
      text: `${plural(board.moves, 'move')} in ${clock(elapsed)}.`,
    };
  else if (board.missed) summary = { title: 'Not a match', text: 'Remember where those two are.' };
  else if (board.open.length === 1) summary = { title: 'Now find its partner', text: 'Flip one more card.' };
  else
    summary = {
      title: board.moves ? 'Flip two more cards' : 'Flip any card to start',
      text: 'Find two with the same symbol.',
    };

  const view: TableView = {
    felt,
    ...summary,
    controls: (
      <>
        <Choices label="Board size" value={board.size} options={SIZES} onChange={restart} />
        <TableButtons
          actions={[
            {
              label: board.done ? 'Play again' : 'New board',
              primary: board.done,
              onClick: () => restart(board.size),
            },
          ]}
        />
      </>
    ),
  };

  return <GameTable game={game} view={view} />;
}

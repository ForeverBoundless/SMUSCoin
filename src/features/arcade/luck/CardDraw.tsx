import { Fragment, useState } from 'react';
import { plural } from '@/lib/format';
import type { GameInfo } from '../catalog';
import { useServerRound } from '../rounds';
import { arcadeStats } from '../stats';
import { TableButtons } from '../table/controls';
import { GameTable, type TableView } from '../table/GameTable';
import { resultTitle } from '../table/result';
import { CardSlots, PlayingCard, Seat } from '../table/pieces';
import { cardName, evaluatePokerHand } from './rules/cards';
import {
  dealDraw,
  drawFromRound,
  drawReady,
  finishDraw,
  toggleKeep,
  type DrawState,
  type Outcome,
} from './rules/games';

export function CardDraw({ game }: { game: GameInfo }) {
  const server = useServerRound('poker', (r) => arcadeStats.record('poker', r.outcome as Outcome));
  const [practice, setPractice] = useState(drawReady);
  const [deals, setDeals] = useState(0);
  // Cards kept during an SB round stay in the browser until the draw is sent.
  const [roundHeld, setRoundHeld] = useState<{ key: string; held: number[] } | null>(null);

  const base = server.round ? drawFromRound(server.round) : practice;
  const g = server.round && roundHeld?.key === server.round.id ? { ...base, held: roundHeld.held } : base;

  function play(next: DrawState) {
    if (next.phase === 'done' && next.result) arcadeStats.record('poker', next.result);
    setPractice(next);
  }
  function deal() {
    server.leave();
    setDeals((n) => n + 1);
    play(dealDraw());
  }
  function toggle(index: number) {
    if (server.round) {
      const held = g.held.includes(index) ? g.held.filter((i) => i !== index) : [...g.held, index];
      setRoundHeld({ key: server.round.id, held });
    } else setPractice(toggleKeep(practice, index));
  }

  const choosing = g.phase === 'draw';
  const done = g.phase === 'done';
  const mine = g.player.length ? evaluatePokerHand(g.player).label : '';
  const theirs = done ? evaluatePokerHand(g.dealer).label : '';

  const felt = (
    <Fragment key={server.round?.id ?? deals}>
      <Seat label="Dealer" total={theirs}>
        {g.phase === 'ready' ? (
          <CardSlots count={5} />
        ) : (
          g.dealer.map((c, i) => <PlayingCard key={i} card={c} hidden={choosing} />)
        )}
      </Seat>
      <Seat label="You" total={mine}>
        {g.phase === 'ready' ? (
          <CardSlots count={5} />
        ) : choosing ? (
          g.player.map((c, i) => {
            const held = g.held.includes(i);
            return (
              <button
                key={i}
                type="button"
                className="keep"
                aria-pressed={held}
                aria-label={`Keep the ${cardName(c)}`}
                onClick={() => toggle(i)}
              >
                <PlayingCard card={c} />
                <small aria-hidden>{held ? 'Keeping' : 'Keep'}</small>
              </button>
            );
          })
        ) : (
          g.player.map((c, i) => <PlayingCard key={i} card={c} />)
        )}
      </Seat>
    </Fragment>
  );

  let view: TableView;
  if (choosing) {
    const swap = 5 - g.held.length;
    view = {
      felt,
      title: 'Tap the cards you want to keep',
      text: `Your hand so far: ${mine.toLowerCase()}. The other cards get swapped, once.`,
      controls: (
        <TableButtons
          actions={[
            {
              label:
                swap === 0 ? 'Keep all 5' : swap === 5 ? 'Swap all 5 cards' : `Swap ${plural(swap, 'card')}`,
              primary: true,
              onClick: () =>
                server.round ? server.move('draw', g.held.slice()) : play(finishDraw(practice)),
            },
          ]}
        />
      ),
    };
  } else {
    let summary: Pick<TableView, 'title' | 'text' | 'tone'>;
    if (done && g.result) {
      const a = mine.toLowerCase();
      const b = theirs.toLowerCase();
      summary = {
        ...resultTitle(g.result, g.round),
        text:
          a !== b
            ? `Your ${a} against the dealer’s ${b}.`
            : g.result === 'ties'
              ? `You both have ${a} of equal value.`
              : `You both have ${a}, and ${g.result === 'wins' ? 'yours' : 'the dealer’s'} is higher.`,
      };
    } else {
      summary = { title: 'Ready to deal', text: 'Beat the dealer’s five cards.' };
    }
    view = {
      felt,
      ...summary,
      controls: (
        <TableButtons
          actions={[{ label: done ? 'Deal again' : 'Deal cards', primary: true, onClick: deal }]}
        />
      ),
    };
  }

  return (
    <GameTable game={game} view={view} round={server.tableRound} busy={server.busy} error={server.error} />
  );
}

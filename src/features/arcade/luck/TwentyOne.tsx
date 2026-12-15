import { Fragment, useState } from 'react';
import type { GameInfo } from '../catalog';
import { useServerRound } from '../rounds';
import { arcadeStats } from '../stats';
import { TableButtons } from '../table/controls';
import { GameTable, type TableView } from '../table/GameTable';
import { resultTitle } from '../table/result';
import { CardSlots, PlayingCard, Seat } from '../table/pieces';
import { bestTwentyOne, cardLabel, handTotals } from './rules/cards';
import {
  dealTwentyOne,
  hitTwentyOne,
  standTwentyOne,
  twentyOneFromRound,
  twentyOneReady,
  twentyOneReason,
  type Outcome,
  type TwentyOneState,
} from './rules/games';

export function TwentyOne({ game }: { game: GameInfo }) {
  const server = useServerRound('twentyone', (r) => arcadeStats.record('twentyone', r.outcome as Outcome));
  const [practice, setPractice] = useState(twentyOneReady);
  const [deals, setDeals] = useState(0);
  const g = server.round ? twentyOneFromRound(server.round) : practice;

  function play(next: TwentyOneState) {
    if (next.phase === 'done' && next.result) arcadeStats.record('twentyone', next.result);
    setPractice(next);
  }
  function deal() {
    server.leave();
    setDeals((n) => n + 1);
    play(dealTwentyOne());
  }

  const playing = g.phase === 'player';
  const best = g.player.length ? bestTwentyOne(g.player).total : null;
  // Lower totals an ace or seven could also make, for players learning the count.
  const others = playing && best !== null ? handTotals(g.player).filter((t) => t < best) : [];
  const dealerTotal = !g.dealer.length
    ? ''
    : playing
      ? 'Showing ' + cardLabel(g.dealer[0]!)
      : String(bestTwentyOne(g.dealer).total);

  const felt = (
    <Fragment key={server.round?.id ?? deals}>
      <Seat label="Dealer" total={dealerTotal}>
        {g.dealer.length ? (
          g.dealer.map((c, i) => <PlayingCard key={i} card={c} hidden={playing && i === 1} />)
        ) : (
          <CardSlots count={2} />
        )}
      </Seat>
      <Seat label="You" total={best === null ? '' : String(best)}>
        {g.player.length ? g.player.map((c, i) => <PlayingCard key={i} card={c} />) : <CardSlots count={2} />}
      </Seat>
    </Fragment>
  );

  let view: TableView;
  if (playing) {
    view = {
      felt,
      title: `You have ${best}. Hit or stand?`,
      text: others.length
        ? `An ace or seven can count low, so your hand could also count as ${others.join(' or ')}.`
        : 'Get as close to 21 as you can without going over.',
      controls: (
        <TableButtons
          actions={[
            {
              label: 'Hit',
              hint: 'Take another card',
              primary: true,
              onClick: () => (server.round ? server.move('hit') : play(hitTwentyOne(practice))),
            },
            {
              label: 'Stand',
              hint: `Stop at ${best}`,
              onClick: () => (server.round ? server.move('stand') : play(standTwentyOne(practice))),
            },
          ]}
        />
      ),
    };
  } else {
    const done = g.phase === 'done' && g.result;
    view = {
      felt,
      ...(done ? resultTitle(g.result!, g.round) : { title: 'Ready to deal' }),
      text: done ? twentyOneReason(g) : 'Get closer to 21 than the dealer.',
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

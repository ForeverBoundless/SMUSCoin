import { ArrowLeft } from 'lucide-react';
import type { ReactElement } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { NotFoundPage } from '@/app/pages/NotFoundPage';
import { useAuth } from '@/features/auth/auth-context';
import { findGame, LUCK_GAMES, SKILL_GAMES, type GameId, type GameInfo } from './catalog';
import { GameTile } from './GameTile';
import { Baccarat } from './luck/Baccarat';
import { CardDraw } from './luck/CardDraw';
import { Craps } from './luck/Craps';
import { FiveDice } from './luck/FiveDice';
import { TwentyOne } from './luck/TwentyOne';
import { openRoundFor, useOpenRounds } from './rounds';
import { PairPanic } from './skill/PairPanic';
import { LAYOUTS, type BoardSize } from './skill/pairPanic';

const TABLES: Record<Exclude<GameId, 'memory'>, (props: { game: GameInfo }) => ReactElement> = {
  twentyone: TwentyOne,
  dice: FiveDice,
  baccarat: Baccarat,
  poker: CardDraw,
  craps: Craps,
};

function Picker({ current }: { current: GameId }) {
  const open = useOpenRounds().data;
  const group = (label: string, games: GameInfo[]) => (
    <div className="contents">
      <p className="sr-only">{label}</p>
      {games.map((game) => (
        <GameTile
          key={game.id}
          game={game}
          compact
          current={game.id === current}
          unfinished={Boolean(openRoundFor(open, game.id))}
        />
      ))}
    </div>
  );
  return (
    <nav aria-label="Games" className="grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-2.5">
      {group('Luck games, practice play', LUCK_GAMES)}
      {group('Skill games', SKILL_GAMES)}
    </nav>
  );
}

export function GamePage() {
  const { gameId } = useParams();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const game = findGame(gameId);
  if (!game) return <NotFoundPage />;

  const size = params.get('size');
  // Each signed-in player gets a fresh table, so one account never sees another's round.
  const key = `${game.id}:${user?.id ?? 'guest'}`;
  let table: ReactElement;
  if (game.id === 'memory') {
    const initial = size && size in LAYOUTS ? (size as BoardSize) : 'easy';
    table = <PairPanic key={key + initial} game={game} initialSize={initial} />;
  } else {
    const Table = TABLES[game.id];
    table = <Table key={key} game={game} />;
  }

  return (
    <div className="grid gap-4 pt-5 pb-10 sm:pt-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={game.kind === 'skill' ? '/arcade#skill' : '/arcade#luck'}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-sm text-sm text-muted hover:text-ink"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Arcade
        </Link>
        <p className="font-mono text-[11px] tracking-[0.13em] text-faint uppercase">
          {game.kind === 'luck' ? 'Luck · practice play' : 'Skill'}
        </p>
      </div>
      <Picker current={game.id} />
      {table}
    </div>
  );
}

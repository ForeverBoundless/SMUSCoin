import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { TileArt } from './art/TileArt';
import type { GameInfo } from './catalog';

/** A game in the arcade. `compact` is the slim picker above a table. */
export function GameTile({
  game,
  current = false,
  unfinished = false,
  compact = false,
}: {
  game: GameInfo;
  current?: boolean;
  unfinished?: boolean;
  compact?: boolean;
}) {
  return (
    <Link
      to={`/arcade/${game.id}`}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'flex min-w-0 flex-col items-center gap-0.5 rounded-lg border text-center transition-colors motion-reduce:transition-none',
        compact ? 'px-1 pt-2 pb-2.5 sm:px-2' : 'px-3 pt-3 pb-4',
        current
          ? 'border-aqua bg-linear-160 from-[#27304a] to-[#17323b] shadow-[inset_0_0_0_1px_var(--color-aqua)]'
          : 'border-line bg-surface hover:border-violet/55',
      )}
    >
      <TileArt
        game={game.id}
        className={cn('mb-1 block w-full', compact ? 'h-9 sm:h-[58px]' : 'h-[92px] sm:h-[104px]')}
      />
      <span
        className={cn(
          'leading-snug font-semibold tracking-[-0.02em]',
          compact ? 'text-[12.5px] sm:text-sm' : 'text-base',
        )}
      >
        {game.title}
      </span>
      <span
        className={cn('leading-snug text-muted', compact ? 'text-[11.5px] max-sm:hidden' : 'text-[13px]')}
      >
        {game.blurb}
      </span>
      {unfinished && (
        <span className="mt-1.5 rounded-full bg-lime px-2 text-[10.5px] font-semibold text-lime-ink">
          SB round to finish
        </span>
      )}
    </Link>
  );
}

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui';
import { cn } from '@/lib/cn';
import { sb } from '@/lib/format';
import type { GameInfo } from '../catalog';
import type { RoundMoney } from '../luck/rules/games';
import { arcadeStats, recordLine, useArcadeStats } from '../stats';

export type TableTone = 'win' | 'loss' | 'tie';

/** What a game shows at a given moment. Each game builds one from its state. */
export type TableView = {
  felt: ReactNode;
  title: string;
  text: string;
  tone?: TableTone;
  controls: ReactNode;
  reference?: ReactNode;
};

/** An SB round started on the old casino, still being finished or just settled. */
export type TableRound = RoundMoney & { settled: boolean };

const toneClass: Record<TableTone, string> = { win: 'text-good', loss: 'text-bad', tie: 'text-warm' };

export function GameTable({
  game,
  view,
  round,
  busy = false,
  error = '',
}: {
  game: GameInfo;
  view: TableView;
  round?: TableRound | null;
  busy?: boolean;
  error?: string;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  const helpId = useId();
  const titleId = useId();
  const stats = useArcadeStats();
  const line = recordLine(game.id, stats);
  const tableRef = useRef<HTMLElement>(null);
  const pressed = useRef(false);

  // A move can replace the button that was pressed (Stand → Deal again). When
  // that drops keyboard focus to the page, put it on the table's main button.
  useEffect(() => {
    if (!pressed.current || busy) return;
    pressed.current = false;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    tableRef.current
      ?.querySelector<HTMLButtonElement>(
        '[data-primary]:not(:disabled), [data-controls] button:not(:disabled)',
      )
      ?.focus({ preventScroll: true });
  });

  const note =
    game.kind === 'skill'
      ? 'Just for fun. Nothing to bet here.'
      : round && !round.settled
        ? `${sb(round.stake)} is on the table until this round ends. New rounds are practice play.`
        : round
          ? 'That SB round is settled. Every new round is practice play and never uses SMUSBucks.'
          : 'Practice play. Nothing is at stake, and luck games never use SMUSBucks.';

  const title = error ? 'Something went wrong' : view.title;
  const text = error || view.text;
  const tone = error ? 'loss' : view.tone;

  return (
    <section
      ref={tableRef}
      aria-labelledby={titleId}
      aria-busy={busy || undefined}
      onClickCapture={(event) => {
        if ((event.target as HTMLElement).closest('button')) pressed.current = true;
      }}
      className={cn(
        'scroll-mt-24 rounded-card border border-line bg-surface p-3 sm:p-5.5',
        busy && 'cursor-progress',
      )}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-1 sm:px-0">
        <div className="min-w-0 flex-[1_1_300px]">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id={titleId}
              className="text-[22px] leading-tight font-bold tracking-[-0.045em] sm:text-[26px]"
            >
              {game.title}
            </h2>
            {round && !round.settled ? (
              <Badge tone="warm">SB round</Badge>
            ) : (
              <Badge tone={game.kind === 'skill' ? 'aqua' : 'neutral'}>
                {game.kind === 'skill' ? 'Skill' : 'Practice'}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm leading-normal text-muted">{game.goal}</p>
        </div>
        <button
          type="button"
          aria-expanded={helpOpen}
          aria-controls={helpId}
          onClick={() => setHelpOpen((open) => !open)}
          className="min-h-9 rounded-sm text-sm text-aqua underline underline-offset-3"
        >
          How to play
        </button>
      </div>

      <div
        id={helpId}
        hidden={!helpOpen}
        className="mb-4 rounded-lg border border-line bg-raised px-5 py-4 text-sm leading-relaxed text-ink"
      >
        <ol className="max-w-[70ch] list-decimal space-y-1.5 pl-5">
          {game.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {round && game.oldPayout && (
          <p className="mt-2.5 max-w-[72ch]">
            <b className="text-lime">Your SB round:</b> {game.oldPayout}
          </p>
        )}
      </div>

      <div inert={busy}>
        <div className="arcade-felt" data-game={game.id}>
          {view.felt}
        </div>

        <div
          role="status"
          aria-live="polite"
          className="flex min-h-[78px] flex-col items-center justify-center gap-0.5 px-2 pt-3.5 pb-2.5 text-center"
        >
          <strong
            className={cn(
              'text-[19px] leading-snug font-semibold tracking-[-0.03em] sm:text-[22px]',
              tone && toneClass[tone],
            )}
          >
            {title}
          </strong>
          <span className="max-w-[62ch] text-sm leading-normal text-muted">{text}</span>
        </div>

        <div data-controls className={cn('flex flex-col items-center gap-3', busy && 'opacity-55')}>
          {view.controls}
        </div>

        {view.reference && <div className="mt-5">{view.reference}</div>}
      </div>

      <div className="mt-4 flex flex-wrap justify-between gap-x-4.5 gap-y-1 text-[12.5px] text-muted max-sm:justify-center max-sm:text-center">
        <p>{note}</p>
        {line && (
          <p>
            {line}{' '}
            <button
              type="button"
              onClick={() => arcadeStats.reset()}
              className="ml-1.5 rounded-sm underline underline-offset-3 hover:text-ink"
            >
              Reset all records
            </button>
          </p>
        )}
      </div>
    </section>
  );
}

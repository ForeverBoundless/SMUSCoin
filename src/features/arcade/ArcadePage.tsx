import { Puzzle, Sparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Notice, PageHeader } from '@/components/ui';
import { sb } from '@/lib/format';
import { challengeLink, findGame, LUCK_GAMES, SKILL_GAMES, todaysChallenge } from './catalog';
import { GameTile } from './GameTile';
import { openRoundFor, useOpenRounds } from './rounds';

function UnfinishedRounds() {
  const open = useOpenRounds().data;
  const rounds = open?.available ? open.rounds : [];
  if (!rounds.length) return null;
  return (
    <Notice tone="warn" title="You have an SB round to finish" className="mb-6">
      <p>
        These rounds were started on the old casino with SMUSBucks on the table. Finish them to settle your
        balance. New rounds are practice play only.
      </p>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {rounds.map((round) => (
          <li key={round.id}>
            <Link to={`/arcade/${round.game}`} className="font-semibold underline underline-offset-3">
              {findGame(round.game)?.title ?? round.game}
            </Link>{' '}
            <span className="font-mono">({sb(round.stake)} on the table)</span>
          </li>
        ))}
      </ul>
    </Notice>
  );
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={id + '-title'} className="scroll-mt-24">
      <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id + '-title'} className="text-xl font-bold tracking-[-0.03em]">
          {title}
        </h2>
        <p className="text-sm text-muted">{description}</p>
      </div>
      {children}
    </section>
  );
}

export function ArcadePage() {
  const open = useOpenRounds().data;
  // Picked once per visit: the challenge only changes at midnight UTC.
  const [challenge] = useState(() => todaysChallenge(Date.now()));

  return (
    <div className="pb-10">
      <PageHeader
        eyebrow="Arcade"
        title="Arcade"
        description="Card, dice and puzzle games to play between classes. Luck games are practice play and never take or pay SMUSBucks."
      />
      <UnfinishedRounds />

      <div className="grid gap-9">
        <Section id="luck" title="Luck" description="Practice play. These games never take or pay SMUSBucks.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {LUCK_GAMES.map((game) => (
              <GameTile key={game.id} game={game} unfinished={Boolean(openRoundFor(open, game.id))} />
            ))}
          </div>
        </Section>

        <Section id="skill" title="Skill" description="Won by memory and speed, not luck.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {SKILL_GAMES.map((game) => (
              <GameTile key={game.id} game={game} />
            ))}
            <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-line px-3 py-4 text-center text-muted">
              <Puzzle aria-hidden className="size-6" />
              <span className="text-sm font-semibold text-ink">More skill games</span>
              <span className="text-[13px] leading-snug">On the way, with scores checked by the server.</span>
            </div>
          </div>
        </Section>

        <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-sm text-muted">
          <Sparkles aria-hidden className="size-4 text-lime" />
          <span>Today’s challenge: {challenge.text}</span>
          <Link
            to={challengeLink(challenge.game)}
            className="font-semibold text-aqua underline underline-offset-3"
          >
            Try it
          </Link>
        </p>
      </div>
    </div>
  );
}

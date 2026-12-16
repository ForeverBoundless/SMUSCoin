import { ArrowRight, BookOpen, Dices, LineChart, Puzzle } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Button, ButtonLink } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { useMarketState } from '@/features/market/hooks';
import { STARTING_SB } from '@/lib/config';
import { num } from '@/lib/format';

type Section = { to: string; title: string; icon: ReactNode; body: string; tag: string };

const SECTIONS: Section[] = [
  {
    to: '/notes',
    title: 'Notes',
    tag: 'Earn & spend SB',
    icon: <BookOpen aria-hidden className="size-5" />,
    body: 'Sell your own class notes for SMUSBucks, and spend SMUSBucks on notes from other students.',
  },
  {
    to: '/market',
    title: 'Market',
    tag: 'Trade SMUS',
    icon: <LineChart aria-hidden className="size-5" />,
    body: 'Trade SMUS, a made-up coin, against a shared pool. Track your portfolio and climb the leaderboard.',
  },
  {
    to: '/arcade#luck',
    title: 'Arcade: Luck',
    tag: 'Practice play',
    icon: <Dices aria-hidden className="size-5" />,
    body: 'Card and dice games: SMUS 21, Five Dice: Flux, Baccarat, Five-Card Draw and Craps. They never use SMUSBucks.',
  },
  {
    to: '/arcade#skill',
    title: 'Arcade: Skill',
    tag: 'Pure skill',
    icon: <Puzzle aria-hidden className="size-5" />,
    body: 'Games won by memory and speed, not luck. Pair Panic is open for practice now.',
  },
];

const STEPS = [
  { title: 'Upload your notes', body: 'Your own summaries and study guides, tagged with the course.' },
  { title: 'Set a price in SB', body: 'Classmates pay you SMUSBucks when they buy a copy.' },
  { title: 'Spend what you earn', body: 'Buy notes for your other courses, or trade SMUS on the market.' },
];

function LivePrice() {
  const market = useMarketState().data;
  return (
    <Link
      to="/market"
      className="inline-flex items-center gap-3 rounded-full border border-line bg-surface py-2 pr-4 pl-3 text-sm hover:border-line-strong"
    >
      <span aria-hidden className="size-2 rounded-full bg-good motion-safe:animate-pulse-dot" />
      <span className="text-muted">1 SMUS</span>
      <b className="font-mono font-medium">{market ? 'SB ' + num(market.price, 4) : '…'}</b>
      <ArrowRight aria-hidden className="size-4 text-muted" />
    </Link>
  );
}

export function HomePage() {
  const { user, openAuth } = useAuth();
  return (
    <>
      <section className="grid items-center gap-8 pt-10 pb-12 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:pt-16">
        <div>
          <p className="font-mono text-[11px] tracking-[0.13em] text-lime uppercase">
            The campus knowledge economy
          </p>
          <h1 className="mt-3 text-[clamp(38px,7vw,68px)] leading-[0.98] font-bold tracking-[-0.06em]">
            Share what you know,
            <br />
            <span className="text-lime">earn SMUSBucks.</span>
          </h1>
          <p className="mt-5 max-w-[52ch] text-[17px] leading-relaxed text-muted">
            SMUSCoin is a game about knowledge. Earn SMUSBucks (SB) by sharing your own class notes, spend
            them on notes from other students, trade SMUS on the market, and unwind in the arcade. Everything
            is play money.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {user ? (
              <ButtonLink to="/notes" variant="primary" size="lg">
                Browse notes
              </ButtonLink>
            ) : (
              <Button variant="primary" size="lg" onClick={() => openAuth('create')}>
                Start with {STARTING_SB.toLocaleString('en-CA')} SB
              </Button>
            )}
            <LivePrice />
          </div>
        </div>
        <ol
          aria-label="How SMUSBucks flow"
          className="relative grid gap-3 rounded-card border border-line bg-surface/80 p-5 shadow-card"
        >
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-4 rounded-lg bg-inset p-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lime font-mono text-sm font-bold text-lime-ink">
                {i + 1}
              </span>
              <span>
                <b className="block font-semibold">{step.title}</b>
                <span className="text-sm text-muted">{step.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="sections-heading">
        <h2 id="sections-heading" className="sr-only">
          What you can do
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SECTIONS.map((section) => (
            <li key={section.title}>
              <Link
                to={section.to}
                className="group flex h-full flex-col gap-3 rounded-card border border-line bg-surface p-5 transition-colors hover:border-violet/50 hover:bg-raised"
              >
                <span className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-lg bg-inset text-aqua">
                    {section.icon}
                  </span>
                  <span className="font-mono text-[11px] tracking-[0.08em] text-muted uppercase">
                    {section.tag}
                  </span>
                </span>
                <span className="text-lg font-semibold tracking-tight">{section.title}</span>
                <span className="text-sm leading-relaxed text-muted">{section.body}</span>
                <ArrowRight
                  aria-hidden
                  className="mt-auto size-4 text-muted transition-transform group-hover:text-ink motion-safe:group-hover:translate-x-1"
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="house-rules"
        className="mt-10 grid gap-6 rounded-card border border-line bg-inset p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
      >
        <div>
          <h2 id="house-rules" className="text-2xl font-bold tracking-tight">
            House rules
          </h2>
          <p className="mt-2 text-sm text-muted">Short version. The full rules are one click away.</p>
          <ButtonLink to="/rules" size="sm" className="mt-4">
            Read the rules
          </ButtonLink>
        </div>
        <ul className="grid gap-2.5 text-[15px] leading-relaxed sm:grid-cols-2">
          <li>SMUSBucks and SMUS are play money. There is no way to buy, cash out or withdraw them.</li>
          <li>Luck games in the arcade never take or pay SMUSBucks.</li>
          <li>
            Only sell notes you wrote yourself. No teacher materials, tests, assignments or answer keys.
          </li>
          <li>Nothing about specific, identifiable people. No SMUSBucks bets between players.</li>
        </ul>
      </section>
    </>
  );
}

import type { ReactNode } from 'react';
import { Card, PageHeader } from '@/components/ui';
import { STARTING_SB } from '@/lib/config';
import { Disclaimer } from '../layout/Disclaimer';

function RuleSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Card aria-labelledby={id}>
      <h2 id={id} className="text-xl font-semibold tracking-tight">
        {title}
      </h2>
      <div className="mt-3 text-[15px] leading-relaxed text-ink/90 [&_li]:mt-2 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_li::marker]:text-lime">
        {children}
      </div>
    </Card>
  );
}

export function RulesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Read me"
        title="Rules"
        description="How SMUSCoin works, and the rules everyone plays by."
      />
      <div className="grid gap-4">
        <RuleSection id="rules-core" title="The five rules">
          <ol>
            <li>
              <b>SmusBucks and SMUS never touch real money.</b> There are no deposits, withdrawals, cash-outs,
              wallets or blockchain. Neither can be bought, sold or exchanged outside this website.
            </li>
            <li>
              <b>Luck games never take or pay SmusBucks.</b> SMUS 21, Five Dice: Flux, Baccarat, Five-Card
              Draw and Craps are practice play only.
            </li>
            <li>
              <b>No SmusBucks bets between players.</b>
            </li>
            <li>
              <b>Notes must be your own work.</b> No teacher materials, tests, assignments or answer keys, and
              no content about specific, identifiable people.
            </li>
            <li>
              <b>This is an unofficial game.</b> It is not affiliated with St. Michaels University School, and
              nothing in it has real-world value.
            </li>
          </ol>
        </RuleSection>

        <RuleSection id="rules-sb" title="SmusBucks (SB)">
          <ul>
            <li>Every new account starts with {STARTING_SB.toLocaleString('en-CA')} SB of play money.</li>
            <li>
              Earn SB by selling your notes. Spend SB on other students’ notes or on SMUS in the market.
            </li>
            <li>Your balance is shown in the header and on your portfolio.</li>
          </ul>
        </RuleSection>

        <RuleSection id="rules-notes" title="Notes">
          <ul>
            <li>
              List notes you wrote: your own summaries, study guides and class notes. Say which course they
              are for, and describe them honestly.
            </li>
            <li>
              Do not list teacher handouts, slides, tests, quizzes, assignments, answer keys or anything
              copied from someone else. Do not include content about specific, identifiable people.
            </li>
            <li>
              Before you publish, you confirm: “These are my own notes. No teacher materials, tests or
              answers, and nothing about specific people.”
            </li>
            <li>
              Buying a note moves the SB to the seller and the file to you, in one step. A sale is final;
              there are no refunds.
            </li>
            <li>
              If a seller allows it, you can offer a swap: one of your own files, plus SB if you like. Nothing
              moves until the seller accepts.
            </li>
          </ul>
        </RuleSection>

        <RuleSection id="rules-market" title="Market">
          <ul>
            <li>SMUS is a made-up coin traded against a shared pool of SB and SMUS.</li>
            <li>The price moves only when people trade. Buying pushes it up and selling pushes it down.</li>
            <li>Each trade has a 0.5% fee, paid into the pool.</li>
            <li>
              Price protection: if the price moves past your limit before your trade goes through, the trade
              is cancelled and nothing is taken.
            </li>
            <li>The leaderboard ranks traders by SB plus SMUS at today’s price.</li>
          </ul>
        </RuleSection>

        <RuleSection id="rules-arcade" title="Arcade">
          <ul>
            <li>
              <b>Luck games</b> (SMUS 21, Five Dice: Flux, Baccarat, Five-Card Draw, Craps) are practice play.
              They use practice points that reset whenever you like, and never take or pay SB.
            </li>
            <li>
              <b>Skill games</b> are won by memory and speed. Pair Panic is open for practice.
            </li>
            <li>
              If you started a round with SB before the arcade became practice-only, you can still finish it.
              No new SB rounds can be started.
            </li>
          </ul>
        </RuleSection>

        <Card>
          <Disclaimer />
        </Card>
      </div>
    </>
  );
}

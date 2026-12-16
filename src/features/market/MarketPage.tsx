import { Button, Disclosure, PageHeader } from '@/components/ui';
import { useProfile } from '@/features/account/useProfile';
import { useAuth } from '@/features/auth/auth-context';
import { STARTING_SB } from '@/lib/config';
import { cn } from '@/lib/cn';
import { sb, signedSb, toneOf } from '@/lib/format';
import { useMarketState } from './hooks';
import { HowItWorks } from './HowItWorks';
import { PriceCard } from './PriceCard';
import { RecentTrades } from './RecentTrades';
import { TradeForm } from './TradeForm';

function Wallet() {
  const { user, ready, openAuth } = useAuth();
  const { profile, isError } = useProfile();
  const market = useMarketState().data;
  if (!ready) return null;
  if (!user) {
    return (
      <Button variant="primary" onClick={() => openAuth('create')}>
        Create a free account
      </Button>
    );
  }
  const value =
    profile && market ? Number(profile.cash_balance) + Number(profile.smus_balance) * market.price : null;
  const tone = value === null ? 'neutral' : toneOf(value - STARTING_SB);
  return (
    <div className="text-right">
      <p className="text-[12.5px] text-muted">Your total value</p>
      <p className="font-mono text-2xl font-medium">
        {value === null ? (isError ? 'Unavailable' : '…') : sb(value)}
      </p>
      <p
        className={cn(
          'font-mono text-[13px]',
          tone === 'positive' && 'text-good',
          tone === 'negative' && 'text-bad',
        )}
      >
        {value === null
          ? isError
            ? 'Your account couldn’t be loaded.'
            : ''
          : signedSb(value - STARTING_SB) + ' since you started'}
      </p>
    </div>
  );
}

export function MarketPage() {
  return (
    <>
      <PageHeader
        title="Market"
        description="Buy and sell SMUS, a made-up coin, using SMUSBucks."
        actions={<Wallet />}
      />
      <Disclosure summary="How it works" className="mb-5">
        <HowItWorks />
      </Disclosure>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)]">
        <PriceCard />
        <TradeForm />
      </div>
      <div className="mt-4">
        <RecentTrades />
      </div>
    </>
  );
}

import { useMutation } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { Button, Card, Disclosure, Segmented, Select, useToast } from '@/components/ui';
import { useProfile } from '@/features/account/useProfile';
import { useAuth } from '@/features/auth/auth-context';
import { errorMessage } from '@/lib/api/errors';
import { isSlippageError, placeTrade } from '@/lib/api/market';
import { cn } from '@/lib/cn';
import { num, sb, smus } from '@/lib/format';
import type { TradeSide } from '@/types/database';
import { useMarketState, useRefreshMarket } from './hooks';
import { HIGH_IMPACT_PCT, SLIPPAGE_OPTIONS, quoteTrade } from './quote';

const SIDES = [
  { value: 'buy', label: 'Buy SMUS' },
  { value: 'sell', label: 'Sell SMUS' },
] as const;

type Message = { text: string; error: boolean } | null;

export function TradeForm() {
  const { user, openAuth } = useAuth();
  const { profile, isError: profileFailed } = useProfile();
  const market = useMarketState().data;
  const refresh = useRefreshMarket();
  const toast = useToast();
  const ids = useId();

  const [side, setSide] = useState<TradeSide>('buy');
  const [amountText, setAmountText] = useState('');
  const [tolerance, setTolerance] = useState<number>(0.01);
  const [message, setMessage] = useState<Message>(null);

  const trade = useMutation({
    mutationFn: (input: { side: TradeSide; amount: number; minimum: number }) =>
      placeTrade(input.side, input.amount, input.minimum),
  });

  const signedIn = Boolean(user);
  const ready = Boolean(user && profile);
  const buying = side === 'buy';
  const available = profile ? Number(buying ? profile.cash_balance : profile.smus_balance) : 0;
  const amount = Number(amountText);
  const hasAmount = amountText.trim() !== '' && Number.isFinite(amount) && amount > 0;
  const overBalance = Boolean(profile && hasAmount && amount > available + 1e-8);
  const quote = market && hasAmount && !overBalance ? quoteTrade(side, amount, market, tolerance) : null;
  const highImpact = Boolean(quote && quote.impactPct >= HIGH_IMPACT_PCT);
  const busy = trade.isPending;
  const waiting = profileFailed ? 'Unavailable' : '…';

  const formatReceive = (value: number) => (buying ? smus(value) : 'SB ' + num(value, 4));

  function changeSide(next: TradeSide) {
    setSide(next);
    setAmountText('');
    setMessage(null);
  }

  function fillMax() {
    if (!profile || busy) return;
    if (!Number.isFinite(available) || available <= 0) {
      setMessage({ text: 'There is no available balance to use.', error: true });
      return;
    }
    setAmountText(available.toFixed(8).replace(/\.?0+$/, ''));
    setMessage(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user) {
      openAuth('login');
      return;
    }
    if (!profile || busy) return;
    if (!hasAmount) {
      setMessage({ text: 'Enter an amount greater than zero.', error: true });
      return;
    }
    if (overBalance) {
      setMessage({ text: `That’s more ${buying ? 'SmusBucks' : 'SMUS'} than you have.`, error: true });
      return;
    }
    if (!quote || !Number.isFinite(quote.minimum) || quote.minimum <= 0) {
      setMessage({ text: 'The price couldn’t be worked out. Refresh and try again.', error: true });
      return;
    }
    setMessage(null);
    try {
      const receipt = await trade.mutateAsync({ side, amount, minimum: quote.minimum });
      setAmountText('');
      const done = (receipt.side === 'buy' ? 'Bought ' : 'Sold ') + smus(receipt.smusAmount);
      toast.show(done);
      setMessage({ text: `${done} for ${sb(receipt.sbAmount)}.`, error: false });
      void refresh(user.id);
    } catch (error) {
      if (isSlippageError(error)) {
        setMessage({
          text: 'The price moved past your limit, so nothing was traded. Check the new amount and try again.',
          error: true,
        });
        void refresh(user.id);
      } else {
        setMessage({ text: errorMessage(error, 'Trade could not be completed.'), error: true });
      }
    }
  }

  const submitLabel = !signedIn
    ? 'Sign in to trade'
    : !ready
      ? profileFailed
        ? 'Account unavailable'
        : 'Loading account…'
      : busy
        ? 'Processing…'
        : buying
          ? 'Buy SMUS'
          : 'Sell SMUS';

  const amountId = ids + '-amount';
  const warningId = ids + '-warning';

  return (
    <Card aria-label="Trade SMUS" className="flex flex-col gap-4">
      <Segmented label="Buy or sell" options={SIDES} value={side} onChange={changeSide} disabled={busy} />

      <dl className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-inset px-3.5 py-2.5">
          <dt className="text-[12.5px] text-muted">Your SmusBucks</dt>
          <dd className="font-mono text-[15px]">
            {ready ? sb(profile!.cash_balance) : signedIn ? waiting : '—'}
          </dd>
        </div>
        <div className="rounded-lg bg-inset px-3.5 py-2.5">
          <dt className="text-[12.5px] text-muted">Your SMUS</dt>
          <dd className="font-mono text-[15px]">
            {ready ? num(profile!.smus_balance, 4) : signedIn ? waiting : '—'}
          </dd>
        </div>
      </dl>

      <form onSubmit={submit} className="flex flex-col gap-3.5" noValidate>
        <div className="grid gap-1.5">
          <label htmlFor={amountId} className="text-[13.5px] font-semibold">
            {buying ? 'SmusBucks to spend' : 'SMUS to sell'}
          </label>
          <div className="flex items-center rounded-md border border-line-strong bg-inset focus-within:border-aqua">
            <input
              id={amountId}
              type="number"
              min="0.00000001"
              step="any"
              inputMode="decimal"
              placeholder="0"
              value={amountText}
              onChange={(event) => {
                setAmountText(event.target.value);
                setMessage(null);
              }}
              aria-describedby={overBalance ? warningId : undefined}
              aria-invalid={overBalance || undefined}
              className="min-h-12 w-full min-w-0 bg-transparent px-3 font-mono text-lg outline-none"
            />
            <span className="px-2 font-mono text-[13px] text-muted">{buying ? 'SB' : 'SMUS'}</span>
            <button
              type="button"
              onClick={fillMax}
              disabled={!ready || busy || available <= 0}
              aria-label="Use your full balance"
              className="mr-1.5 rounded-md border border-line px-2.5 py-1.5 font-mono text-[12px] text-aqua hover:bg-hover disabled:opacity-40"
            >
              Max
            </button>
          </div>
          {overBalance && (
            <p id={warningId} role="status" className="text-[13px] text-warm">
              That’s more than you have. You can{' '}
              {buying ? 'spend up to ' + sb(available) : 'sell up to ' + smus(available)}.
            </p>
          )}
        </div>

        <div className="flex items-baseline justify-between gap-3 rounded-lg bg-inset px-3.5 py-3">
          <span className="text-sm text-muted">You’ll get about</span>
          <b className="font-mono text-[17px] font-medium">{quote ? formatReceive(quote.receive) : '—'}</b>
        </div>

        {highImpact && (
          <p role="status" className="text-[13px] text-warm">
            This is a big order, so you’d get a noticeably worse price. Try a smaller amount.
          </p>
        )}

        <Disclosure summary="Fee and price protection">
          <dl className="grid gap-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Trading fee (0.5%)</dt>
              <dd className="font-mono">{quote ? 'SB ' + num(quote.feeSb, 4) : '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Worse than current price by</dt>
              <dd className={cn('font-mono', highImpact && 'text-warm')}>
                {quote ? num(quote.impactPct, 2) + '%' : '—'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">You’ll get at least</dt>
              <dd className="font-mono">{quote ? formatReceive(quote.minimum) : '—'}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt>
                <label htmlFor={ids + '-slippage'} className="text-muted">
                  Cancel if the price moves more than
                </label>
              </dt>
              <dd>
                <Select
                  id={ids + '-slippage'}
                  value={String(tolerance)}
                  onChange={(event) => setTolerance(Number(event.target.value))}
                  className="min-h-9 w-24 py-1.5"
                >
                  {SLIPPAGE_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option * 100}%
                    </option>
                  ))}
                </Select>
              </dd>
            </div>
          </dl>
        </Disclosure>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          block
          loading={busy}
          disabled={signedIn && (!ready || busy)}
        >
          {submitLabel}
        </Button>
        <p role="status" className={cn('min-h-5 text-[13.5px]', message?.error ? 'text-bad' : 'text-good')}>
          {message?.text}
        </p>
      </form>
    </Card>
  );
}

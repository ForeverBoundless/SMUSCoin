import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Badge, Button, Card, EmptyState, Notice, Skeleton, buttonClasses, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { SignInPrompt } from '@/features/auth/SignInPrompt';
import { errorMessage, isMissingNotesTable } from '@/lib/api/errors';
import { cancelOffer, respondToOffer } from '@/lib/api/notes';
import { sb, shortDate } from '@/lib/format';
import type { OfferRow } from '@/types/database';
import { useOffers, useRefreshNotes } from './hooks';
import { OFFER_STATUS } from './labels';

type Action = { offerId: string; kind: 'accept' | 'decline' | 'cancel' };

export function Offers() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const offers = useOffers(userId);
  const refresh = useRefreshNotes();
  const toast = useToast();
  const act = useMutation({
    mutationFn: (action: Action) =>
      action.kind === 'cancel'
        ? cancelOffer(action.offerId)
        : respondToOffer(action.offerId, action.kind === 'accept'),
  });

  if (!user) {
    return (
      <SignInPrompt title="Sign in to see your offers">
        Swap offers you send and receive show up here.
      </SignInPrompt>
    );
  }
  if (offers.isPending) {
    return (
      <div className="grid gap-3">
        {Array.from({ length: 2 }, (_, i) => (
          <Skeleton key={i} className="h-32 w-full rounded-card" />
        ))}
      </div>
    );
  }
  if (offers.isError) {
    return isMissingNotesTable(offers.error) ? null : (
      <Notice tone="error">{errorMessage(offers.error, 'Could not load your offers.')}</Notice>
    );
  }
  if (!offers.data.length) {
    return (
      <EmptyState
        title="No swap offers"
        action={
          <Link to="/notes" className={buttonClasses('primary')}>
            Browse notes
          </Link>
        }
      >
        To make one, open notes marked “Swaps OK” and press “Offer a swap”.
      </EmptyState>
    );
  }

  async function run(action: Action) {
    // One action at a time: a double click must not send two responses.
    if (act.isPending || !user) return;
    try {
      await act.mutateAsync(action);
      toast.show(
        action.kind === 'accept'
          ? 'Swap done. Your new file is in My files.'
          : action.kind === 'decline'
            ? 'Offer declined.'
            : 'Offer cancelled.',
      );
      void refresh(user.id);
    } catch (error) {
      toast.show(errorMessage(error, 'Could not update this offer.'), 'error');
    }
  }

  const busy = (offerId: string, kind: Action['kind']) =>
    act.isPending && act.variables?.offerId === offerId && act.variables.kind === kind;

  const card = (o: OfferRow) => {
    const incoming = o.recipient_id === userId;
    const pending = o.status === 'pending';
    const status = OFFER_STATUS[o.status] ?? { label: o.status, tone: 'neutral' as const };
    const given = o.offered_asset_title + (Number(o.cash_offer_sb) > 0 ? ' and ' + sb(o.cash_offer_sb) : '');
    return (
      <Card as="article" key={o.id}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-semibold break-words">
              {incoming
                ? `@${o.proposer_handle} wants your “${o.listing_title}”`
                : `You asked @${o.recipient_handle} for “${o.listing_title}”`}
            </h3>
            <p className="text-[13px] text-muted">{shortDate(o.created_at)}</p>
          </div>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        <p className="mt-3 text-sm">
          {incoming ? 'In return you’d get' : 'In return you’re giving'}: <b>{given}</b>
        </p>
        {o.message && (
          <p className="mt-2 rounded-lg bg-inset px-3 py-2 text-sm whitespace-pre-line text-ink/85">
            {o.message}
          </p>
        )}
        {pending &&
          (incoming ? (
            <div className="mt-3">
              <p className="text-[13px] text-muted">
                Accepting swaps the files straight away. This can’t be undone.
              </p>
              <div className="mt-2 flex flex-wrap justify-end gap-2">
                <Button
                  size="sm"
                  disabled={act.isPending}
                  loading={busy(o.id, 'decline')}
                  onClick={() => run({ offerId: o.id, kind: 'decline' })}
                >
                  Decline
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={act.isPending}
                  loading={busy(o.id, 'accept')}
                  onClick={() => run({ offerId: o.id, kind: 'accept' })}
                >
                  Accept swap
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex justify-end">
              <Button
                size="sm"
                disabled={act.isPending}
                loading={busy(o.id, 'cancel')}
                onClick={() => run({ offerId: o.id, kind: 'cancel' })}
              >
                Cancel offer
              </Button>
            </div>
          ))}
      </Card>
    );
  };

  const incoming = offers.data.filter((o) => o.recipient_id === userId);
  const sent = offers.data.filter((o) => o.recipient_id !== userId);
  return (
    <div className="grid gap-6">
      {incoming.length > 0 && (
        <section aria-labelledby="offers-in">
          <h2 id="offers-in" className="mb-3 text-lg font-semibold">
            Offers to you
          </h2>
          <div className="grid gap-3">{incoming.map(card)}</div>
        </section>
      )}
      {sent.length > 0 && (
        <section aria-labelledby="offers-out">
          <h2 id="offers-out" className="mb-3 text-lg font-semibold">
            Offers you sent
          </h2>
          <div className="grid gap-3">{sent.map(card)}</div>
        </section>
      )}
    </div>
  );
}

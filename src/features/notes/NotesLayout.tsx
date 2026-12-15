import { Upload } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Outlet } from 'react-router';
import { Badge, Button, Disclosure, NavTabs, PageHeader } from '@/components/ui';
import { useProfile } from '@/features/account/useProfile';
import { useAuth } from '@/features/auth/auth-context';
import { isOpen } from '@/lib/api/notes';
import { sb } from '@/lib/format';
import type { ListingRow } from '@/types/database';
import { ListingDetailDialog } from './dialogs/ListingDetailDialog';
import { ListingFormDialog } from './dialogs/ListingFormDialog';
import { OfferDialog } from './dialogs/OfferDialog';
import { PurchaseDialog } from './dialogs/PurchaseDialog';
import { useMyNotes, useOffers } from './hooks';
import { NotesContext, type NotesActions, type NotesDialog } from './notes-context';

const HELP = [
  {
    title: 'Buying',
    body: 'Find notes for your course and pay with SmusBucks. The files move to My files, ready to download.',
  },
  {
    title: 'Selling',
    body: 'Press “Sell notes”, upload your own notes, name the course and set a price. When someone buys them, you get the SmusBucks and they get the files. You can no longer download them.',
  },
  {
    title: 'Swapping',
    body: 'If a seller allows swaps, you can offer one of your own files instead, with some SB added if you like. Nothing moves until they accept.',
  },
];

function HowItWorks() {
  return (
    <div className="grid gap-3">
      <dl className="grid gap-3 sm:grid-cols-3">
        {HELP.map((item) => (
          <div key={item.title} className="rounded-lg border border-line bg-surface px-4 py-3.5">
            <dt className="font-semibold">{item.title}</dt>
            <dd className="mt-1 text-sm leading-relaxed text-muted">{item.body}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm leading-relaxed text-muted">
        Only sell notes you wrote yourself: no teacher materials, tests, assignments or answer keys, and
        nothing about specific, identifiable people. SmusBucks can’t be bought, cashed out or exchanged for
        real money. Purchases and swaps can’t be refunded.
      </p>
    </div>
  );
}

function CountBadge({ count, alert }: { count: number; alert?: boolean }) {
  if (!count) return null;
  return (
    <Badge tone={alert ? 'violet' : 'lime'} className="px-1.5 py-0 font-mono text-[11px]">
      {count}
    </Badge>
  );
}

export function NotesLayout() {
  const { user, openAuth } = useAuth();
  const { profile } = useProfile();
  const userId = user?.id ?? null;
  const mine = useMyNotes(userId);
  const offers = useOffers(userId);
  const [dialog, setDialog] = useState<NotesDialog>(null);

  const sellNotes = useCallback(
    (listing: ListingRow | null = null, assetId: string | null = null) => {
      if (!user) {
        openAuth('login');
        return;
      }
      setDialog({ kind: 'form', listing, assetId });
    },
    [user, openAuth],
  );
  const actions = useMemo<NotesActions>(() => ({ openDialog: setDialog, sellNotes }), [sellNotes]);
  const close = useCallback(() => setDialog(null), []);

  const openListings = mine.data?.listings.filter(isOpen).length ?? 0;
  const assetCount = mine.data?.assets.length ?? 0;
  const pendingIncoming =
    offers.data?.filter((o) => o.recipient_id === userId && o.status === 'pending').length ?? 0;

  return (
    <NotesContext.Provider value={actions}>
      <PageHeader
        title="Notes"
        description="Sell your own class notes for SmusBucks, and buy notes from other students."
        actions={
          <>
            {profile && (
              <div className="text-right">
                <p className="text-[12.5px] text-muted">Your balance</p>
                <p className="font-mono text-lg">{sb(profile.cash_balance)}</p>
              </div>
            )}
            <Button
              variant="primary"
              icon={<Upload aria-hidden className="size-4" />}
              onClick={() => sellNotes()}
              disabled={Boolean(user) && !profile}
            >
              {user ? 'Sell notes' : 'Sign in to sell'}
            </Button>
          </>
        }
      />
      <Disclosure summary="How it works" className="mb-5">
        <HowItWorks />
      </Disclosure>

      <div className="mb-5 overflow-x-auto pb-1">
        <NavTabs
          label="Notes sections"
          items={[
            { to: '/notes', end: true, label: 'Browse', hint: 'Notes for sale' },
            {
              to: '/notes/listings',
              label: 'My listings',
              hint: 'What you’re selling',
              badge: <CountBadge count={openListings} />,
            },
            {
              to: '/notes/files',
              label: 'My files',
              hint: 'Download what you own',
              badge: <CountBadge count={assetCount} />,
            },
            {
              to: '/notes/offers',
              label: 'Offers',
              hint: 'Swap requests',
              badge: <CountBadge count={pendingIncoming} alert />,
            },
          ]}
        />
      </div>

      <Outlet />

      <ListingDetailDialog dialog={dialog} onClose={close} />
      <ListingFormDialog dialog={dialog} onClose={close} />
      <PurchaseDialog dialog={dialog} onClose={close} />
      <OfferDialog dialog={dialog} onClose={close} />
    </NotesContext.Provider>
  );
}

import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button, Dialog, useToast } from '@/components/ui';
import { useProfile } from '@/features/account/useProfile';
import { useAuth } from '@/features/auth/auth-context';
import { errorMessage } from '@/lib/api/errors';
import { purchaseListing } from '@/lib/api/notes';
import { cn } from '@/lib/cn';
import { sb } from '@/lib/format';
import type { ListingRow } from '@/types/database';
import { useRefreshNotes } from '../hooks';
import type { NotesDialog } from '../notes-context';

/**
 * One idempotency key per listing per tab session, so a retry after a network
 * error returns the first receipt instead of charging twice.
 */
function purchaseKey(listingId: string): { value: string; storageKey: string } {
  const storageKey = 'smuscoin.market.purchase.' + listingId;
  let value = '';
  try {
    value = sessionStorage.getItem(storageKey) || '';
  } catch {
    /* storage may be blocked */
  }
  if (!value) {
    if (!window.crypto?.randomUUID) throw new Error('Your browser cannot create a safe purchase request.');
    value = window.crypto.randomUUID();
    try {
      sessionStorage.setItem(storageKey, value);
    } catch {
      /* storage may be blocked */
    }
  }
  return { value, storageKey };
}

function PurchaseBody({ listing, onClose }: { listing: ListingRow; onClose: () => void }) {
  const { user } = useAuth();
  const { profile, isError } = useProfile();
  const refresh = useRefreshNotes();
  const toast = useToast();
  const navigate = useNavigate();
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const keyRef = useRef<{ value: string; storageKey: string } | null>(null);
  const purchase = useMutation({ mutationFn: (key: string) => purchaseListing(listing.id, key) });

  const balance = Number(profile?.cash_balance ?? 0);
  const price = Number(listing.price_sb);
  const enough = Boolean(profile) && balance >= price;
  const busy = purchase.isPending;

  async function confirm() {
    if (!user || !profile || busy) return;
    try {
      keyRef.current ??= purchaseKey(listing.id);
    } catch (error) {
      setMessage({ text: errorMessage(error), error: true });
      return;
    }
    const key = keyRef.current;
    setMessage({ text: 'Paying and moving the files to you…', error: false });
    try {
      const result = await purchase.mutateAsync(key.value);
      try {
        sessionStorage.removeItem(key.storageKey);
      } catch {
        /* storage may be blocked */
      }
      keyRef.current = null;
      onClose();
      toast.show(result.alreadyProcessed ? 'You already bought this.' : 'Bought. Download it from My files.');
      navigate('/notes/files');
      void refresh(user.id);
    } catch (error) {
      setMessage({ text: errorMessage(error, 'Purchase failed.'), error: true });
    }
  }

  const status =
    message ??
    (!profile
      ? { text: isError ? 'Your SB balance could not be loaded.' : 'Loading your balance…', error: isError }
      : !enough
        ? { text: 'You don’t have enough SB for this. Sell some notes to earn more SB first.', error: true }
        : null);

  return (
    <div className="grid gap-4">
      <dl className="grid gap-2 rounded-lg bg-inset p-4 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Price</dt>
          <dd className="font-mono text-lime">{sb(price)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Your balance now</dt>
          <dd className="font-mono">{profile ? sb(balance) : '…'}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Balance after</dt>
          <dd className="font-mono">{enough ? sb(balance - price) : '—'}</dd>
        </div>
      </dl>
      <p role="status" className={cn('min-h-5 text-[13.5px]', status?.error ? 'text-bad' : 'text-muted')}>
        {status?.text}
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button variant="primary" onClick={confirm} loading={busy} disabled={!enough}>
          {busy ? 'Processing…' : profile && !enough ? 'Not enough SB' : 'Confirm purchase'}
        </Button>
      </div>
    </div>
  );
}

export function PurchaseDialog({ dialog, onClose }: { dialog: NotesDialog; onClose: () => void }) {
  const listing = dialog?.kind === 'purchase' ? dialog.listing : null;
  return (
    <Dialog
      open={Boolean(listing)}
      onClose={onClose}
      size="sm"
      title="Buy these notes?"
      description={listing ? `${listing.title}, sold by @${listing.seller_handle}` : undefined}
    >
      {listing && <PurchaseBody listing={listing} onClose={onClose} />}
    </Dialog>
  );
}

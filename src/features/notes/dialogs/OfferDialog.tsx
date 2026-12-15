import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button, Dialog, Field, Input, Select, Skeleton, Textarea, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { errorMessage } from '@/lib/api/errors';
import { makeOffer } from '@/lib/api/notes';
import { cn } from '@/lib/cn';
import type { ListingRow } from '@/types/database';
import { useMyNotes, useRefreshNotes } from '../hooks';
import type { NotesDialog } from '../notes-context';

function OfferForm({ listing, onClose }: { listing: ListingRow; onClose: () => void }) {
  const { user } = useAuth();
  const mine = useMyNotes(user?.id ?? null);
  const refresh = useRefreshNotes();
  const toast = useToast();
  const [assetId, setAssetId] = useState('');
  const [cash, setCash] = useState('0');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const send = useMutation({ mutationFn: makeOffer });

  if (mine.isPending) return <Skeleton className="h-40 w-full" />;
  if (mine.isError) {
    return (
      <p role="alert" className="text-sm text-bad">
        Your files couldn’t be loaded: {errorMessage(mine.error)}
      </p>
    );
  }
  const { assets, files } = mine.data;
  const swappable = assets.filter((a) => a.id !== listing.asset_id && files.some((f) => f.asset_id === a.id));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user || send.isPending) return;
    const extra = Number(cash);
    if (!assetId) {
      setMessage({ text: 'Choose one of your files.', error: true });
      return;
    }
    if (!Number.isFinite(extra) || extra < 0) {
      setMessage({ text: 'Enter a valid additional SB amount.', error: true });
      return;
    }
    try {
      await send.mutateAsync({
        listingId: listing.id,
        offeredAssetId: assetId,
        cashOfferSb: extra,
        message: note.trim(),
      });
      onClose();
      toast.show('Offer sent.');
      void refresh(user.id);
    } catch (error) {
      setMessage({ text: errorMessage(error, 'Could not send this offer.'), error: true });
    }
  }

  const status =
    message ??
    (swappable.length
      ? null
      : {
          text: 'You need a file of your own to swap. Press “Sell notes” to upload one first.',
          error: true,
        });

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Your file to give in return">
        {({ id }) => (
          <Select id={id} required value={assetId} onChange={(e) => setAssetId(e.target.value)}>
            <option value="">Choose one of your files</option>
            {swappable.map((a) => (
              <option key={a.id} value={a.id}>
                {a.display_name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label="Extra SB to add (optional)">
        {({ id }) => (
          <Input
            id={id}
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={cash}
            onChange={(e) => setCash(e.target.value)}
          />
        )}
      </Field>
      <Field label="Message (optional)">
        {({ id }) => (
          <Textarea
            id={id}
            rows={3}
            maxLength={1000}
            placeholder="Why is this a fair swap?"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>
      <p className="text-[13px] text-muted">Nothing leaves your account unless the seller accepts.</p>
      <p role="status" className={cn('min-h-5 text-[13.5px]', status?.error ? 'text-bad' : 'text-good')}>
        {status?.text}
      </p>
      <Button type="submit" variant="primary" block loading={send.isPending} disabled={!swappable.length}>
        {send.isPending ? 'Sending…' : 'Send offer'}
      </Button>
    </form>
  );
}

export function OfferDialog({ dialog, onClose }: { dialog: NotesDialog; onClose: () => void }) {
  const listing = dialog?.kind === 'offer' ? dialog.listing : null;
  return (
    <Dialog
      open={Boolean(listing)}
      onClose={onClose}
      size="sm"
      title="Offer a swap"
      description={listing ? `You’re asking @${listing.seller_handle} for “${listing.title}”.` : undefined}
    >
      {listing && <OfferForm listing={listing} onClose={onClose} />}
    </Dialog>
  );
}

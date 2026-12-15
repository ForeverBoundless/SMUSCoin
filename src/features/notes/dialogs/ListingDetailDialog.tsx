import { Button, Dialog } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { courseFromTags, plainTags } from '@/lib/course';
import { sb } from '@/lib/format';
import { ListingCover } from '../ListingCard';
import { fileCount } from '../labels';
import { useNotesActions, type NotesDialog } from '../notes-context';

export function ListingDetailDialog({ dialog, onClose }: { dialog: NotesDialog; onClose: () => void }) {
  const { user, openAuth } = useAuth();
  const { openDialog, sellNotes } = useNotesActions();
  const listing = dialog?.kind === 'detail' ? dialog.listing : null;

  let body = null;
  if (listing) {
    const isOwner = Boolean(user) && listing.seller_id === user?.id;
    const canSwap = !isOwner && Boolean(listing.allow_trade);
    const canBuy = !isOwner && listing.status === 'active';
    const course = courseFromTags(listing.tags);
    const tags = plainTags(listing.tags).join(', ');
    const swaps =
      listing.status === 'offer_only'
        ? 'These notes can only be swapped for'
        : listing.allow_trade
          ? 'Seller accepts swap offers'
          : 'Not accepted';
    const needAccount = (next: () => void) => () => {
      if (!user) {
        onClose();
        openAuth('login');
        return;
      }
      next();
    };

    body = (
      <div className="grid gap-4">
        <ListingCover listing={listing} className="-mx-4 -mt-4 aspect-[16/8] sm:-mx-6 sm:-mt-6" />
        <div>
          {course && <p className="font-mono text-[12px] tracking-[0.06em] text-lime uppercase">{course}</p>}
          <h2 id="listing-detail-title" className="mt-1 text-2xl font-bold tracking-tight break-words">
            {listing.title}
          </h2>
          <p className="mt-1 text-sm text-muted">
            by @{listing.seller_handle} · {fileCount(listing.file_count)}
          </p>
        </div>
        <p className="text-[15px] leading-relaxed whitespace-pre-line text-ink/90">{listing.description}</p>
        <dl className="grid gap-2 rounded-lg bg-inset p-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Price</dt>
            <dd className="font-mono text-lime">{sb(listing.price_sb)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Category</dt>
            <dd>{listing.category || 'Other'}</dd>
          </div>
          {course && (
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Course</dt>
              <dd>{course}</dd>
            </div>
          )}
          {tags && (
            <div className="flex justify-between gap-4">
              <dt className="text-muted">Tags</dt>
              <dd className="text-right">{tags}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Swaps</dt>
            <dd className="text-right">{swaps}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap justify-end gap-2">
          {isOwner ? (
            <Button variant="primary" onClick={() => sellNotes(listing)}>
              Edit listing
            </Button>
          ) : (
            <>
              {canSwap && (
                <Button
                  variant={canBuy ? 'secondary' : 'primary'}
                  onClick={needAccount(() => openDialog({ kind: 'offer', listing }))}
                >
                  Offer a swap
                </Button>
              )}
              {canBuy && (
                <Button
                  variant="primary"
                  onClick={needAccount(() => openDialog({ kind: 'purchase', listing }))}
                >
                  {user ? 'Buy for ' + sb(listing.price_sb) : 'Sign in to buy'}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <Dialog open={Boolean(listing)} onClose={onClose} size="lg" labelledBy="listing-detail-title">
      {body}
    </Dialog>
  );
}

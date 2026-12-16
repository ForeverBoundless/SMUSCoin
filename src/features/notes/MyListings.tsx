import { useMutation } from '@tanstack/react-query';
import { Badge, Button, EmptyState, Notice, Skeleton, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { SignInPrompt } from '@/features/auth/SignInPrompt';
import { errorMessage, isMissingNotesTable } from '@/lib/api/errors';
import { isOpen, setListingStatus } from '@/lib/api/notes';
import type { ListingRow, ListingStatus } from '@/types/database';
import { useMyNotes, useRefreshNotes } from './hooks';
import { LISTING_STATUS, fileCount } from './labels';
import { ListingCard, ListingGrid } from './ListingCard';
import { useNotesActions } from './notes-context';
import { SetupNotice } from './SetupNotice';

const order = (l: ListingRow) => (isOpen(l) ? 0 : l.status === 'withdrawn' ? 1 : 2);

export function MyListings() {
  const { user } = useAuth();
  const { sellNotes } = useNotesActions();
  const mine = useMyNotes(user?.id ?? null);
  const refresh = useRefreshNotes();
  const toast = useToast();
  const toggle = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ListingStatus }) => setListingStatus(id, status),
  });

  if (!user) {
    return (
      <SignInPrompt title="Sign in to see your listings">
        This part of Notes is tied to your account.
      </SignInPrompt>
    );
  }
  if (mine.isPending) {
    return (
      <ListingGrid>
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-72 w-full rounded-card" />
        ))}
      </ListingGrid>
    );
  }
  if (mine.isError) {
    return isMissingNotesTable(mine.error) ? (
      <SetupNotice />
    ) : (
      <Notice tone="error">{errorMessage(mine.error, 'Could not load your listings.')}</Notice>
    );
  }

  const listings = [...mine.data.listings].sort((a, b) => order(a) - order(b));
  if (!listings.length) {
    return (
      <EmptyState
        title="You aren’t selling anything"
        action={
          <Button variant="primary" onClick={() => sellNotes()}>
            Sell notes
          </Button>
        }
      >
        Upload your notes, name the course, set a price and they appear in Browse.
      </EmptyState>
    );
  }

  async function changeStatus(listing: ListingRow, status: ListingStatus) {
    if (toggle.isPending || !user) return;
    try {
      await toggle.mutateAsync({ id: listing.id, status });
      toast.show(status === 'withdrawn' ? 'Taken off sale.' : 'Back on sale.');
      void refresh(user.id);
    } catch (error) {
      toast.show(errorMessage(error, 'Could not update this listing.'), 'error');
    }
  }

  return (
    <ListingGrid>
      {listings.map((listing) => {
        const open = isOpen(listing);
        const busy = toggle.isPending && toggle.variables?.id === listing.id;
        return (
          <ListingCard
            key={listing.id}
            listing={listing}
            showDescription={false}
            meta={fileCount(listing.file_count)}
            badges={
              <Badge tone={open ? 'good' : 'neutral'}>
                {LISTING_STATUS[listing.status] ?? listing.status}
              </Badge>
            }
            actions={
              open ? (
                <>
                  <Button size="sm" onClick={() => sellNotes(listing)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    loading={busy}
                    disabled={toggle.isPending}
                    onClick={() => changeStatus(listing, 'withdrawn')}
                  >
                    Take off sale
                  </Button>
                </>
              ) : listing.status === 'withdrawn' ? (
                <Button
                  size="sm"
                  variant="primary"
                  loading={busy}
                  disabled={toggle.isPending}
                  onClick={() => changeStatus(listing, 'active')}
                >
                  Put back on sale
                </Button>
              ) : null
            }
          />
        );
      })}
    </ListingGrid>
  );
}

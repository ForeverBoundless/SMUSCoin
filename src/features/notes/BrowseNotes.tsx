import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge, Button, EmptyState, Input, Notice, Select, Skeleton } from '@/components/ui';
import { useAuth } from '@/features/auth/auth-context';
import { isMissingNotesTable, errorMessage } from '@/lib/api/errors';
import { sanitizeSearch, type ListingFilters, type ListingSort } from '@/lib/api/notes';
import { NOTES_CATEGORY, cleanCourse, courseFromTags } from '@/lib/course';
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue';
import { useListings } from './hooks';
import { fileCount } from './labels';
import { ListingCard, ListingGrid } from './ListingCard';
import { useNotesActions } from './notes-context';
import { SetupNotice } from './SetupNotice';

const SORTS: { value: ListingSort; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Cheapest first' },
  { value: 'price_desc', label: 'Most expensive first' },
];

/** Adds new values to a sorted list that only grows, so a chosen filter never hides the others. */
function useGrowingList(values: string[]): string[] {
  const [seen, setSeen] = useState<string[]>([]);
  const fresh = values.filter((v) => v && !seen.includes(v));
  if (fresh.length) {
    const next = [...new Set([...seen, ...fresh])].sort((a, b) => a.localeCompare(b));
    setSeen(next);
    return next;
  }
  return seen;
}

export function BrowseNotes() {
  const { user } = useAuth();
  const { openDialog, sellNotes } = useNotesActions();
  const [searchText, setSearchText] = useState('');
  const [courseText, setCourseText] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<ListingSort>('newest');

  // Typing waits for a 250 ms pause before searching, as before.
  const search = useDebouncedValue(sanitizeSearch(searchText));
  const course = useDebouncedValue(cleanCourse(courseText));
  const filters = useMemo<ListingFilters>(
    () => ({ search, course, category, sort }),
    [search, course, category, sort],
  );
  const listings = useListings(filters);
  const listingsError = listings.error;
  const rows = useMemo(() => listings.data?.pages.flatMap((p) => p.rows) ?? [], [listings.data]);

  const categories = useGrowingList([NOTES_CATEGORY, ...rows.map((r) => r.category)]);
  const courses = useGrowingList(rows.map((r) => courseFromTags(r.tags)));
  const filtered = Boolean(search || course || category);

  const clear = () => {
    setSearchText('');
    setCourseText('');
    setCategory('');
  };

  return (
    <section aria-label="Browse notes">
      <div className="mb-4 grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint"
          />
          <Input
            type="search"
            maxLength={80}
            placeholder="Search notes"
            aria-label="Search notes"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="pl-9"
          />
        </div>
        <Input
          maxLength={40}
          placeholder="Course, e.g. Chemistry 11"
          aria-label="Course"
          list="notes-courses"
          value={courseText}
          onChange={(e) => setCourseText(e.target.value)}
        />
        <datalist id="notes-courses">
          {courses.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        <Select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as ListingSort)}>
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </div>

      {listings.isPending ? (
        <ListingGrid>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-80 w-full rounded-card" />
          ))}
        </ListingGrid>
      ) : listings.isError ? (
        isMissingNotesTable(listings.error) ? (
          <SetupNotice />
        ) : (
          <Notice tone="error">{errorMessage(listings.error, 'Could not load the notes.')}</Notice>
        )
      ) : rows.length === 0 ? (
        <EmptyState
          title={filtered ? 'Nothing matches your search' : 'No notes for sale yet'}
          action={
            filtered ? (
              <Button onClick={clear}>Clear search</Button>
            ) : (
              <Button variant="primary" onClick={() => sellNotes()}>
                Sell your notes
              </Button>
            )
          }
        >
          {filtered
            ? 'Try a different word, course or category.'
            : 'Be the first to put your notes up for sale.'}
        </EmptyState>
      ) : (
        <>
          <p className="mb-3 text-[13px] text-muted" role="status">
            {listings.data.pages[0]?.total ?? rows.length} for sale
            {listings.isFetching && !listings.isFetchingNextPage ? ' · updating…' : ''}
          </p>
          <ListingGrid>
            {rows.map((listing) => {
              const mine = Boolean(user) && listing.seller_id === user?.id;
              return (
                <ListingCard
                  key={listing.id}
                  listing={listing}
                  meta={`by @${listing.seller_handle} · ${fileCount(listing.file_count)}`}
                  onOpen={() => openDialog({ kind: 'detail', listing })}
                  badges={
                    <>
                      {mine && <Badge tone="good">Yours</Badge>}
                      {listing.status === 'offer_only' ? (
                        <Badge>Swap only</Badge>
                      ) : (
                        listing.allow_trade && <Badge>Swaps OK</Badge>
                      )}
                      {listing.category && listing.category !== NOTES_CATEGORY && (
                        <Badge tone="aqua">{listing.category}</Badge>
                      )}
                    </>
                  }
                />
              );
            })}
          </ListingGrid>
          {listings.hasNextPage && (
            <div className="mt-5 flex justify-center">
              <Button onClick={() => listings.fetchNextPage()} loading={listings.isFetchingNextPage}>
                {listings.isFetchingNextPage ? 'Loading…' : 'Load more'}
              </Button>
            </div>
          )}
          {listings.isFetchNextPageError && (
            <Notice tone="error" className="mt-3">
              {errorMessage(listingsError, 'Could not load more notes.')}
            </Notice>
          )}
        </>
      )}
    </section>
  );
}

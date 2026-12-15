import type { ReactNode } from 'react';
import { safeImageUrl } from '@/lib/api/notes';
import { cn } from '@/lib/cn';
import { courseFromTags } from '@/lib/course';
import { sb } from '@/lib/format';
import type { ListingRow } from '@/types/database';

export function FileArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 76" aria-hidden className={className}>
      <path
        d="M8 4h32l16 16v48a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z"
        fill="#ffffff0d"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M40 4v16h16M17 40h26M17 50h26M17 60h16"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ListingCover({ listing, className }: { listing: ListingRow; className?: string }) {
  const image = safeImageUrl(listing.image_url);
  return (
    <div
      className={cn('grid aspect-[16/10] place-items-center overflow-hidden bg-inset text-faint', className)}
    >
      {image ? (
        <img
          src={image}
          alt={listing.image_alt || listing.title}
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <FileArt className="h-16" />
      )}
    </div>
  );
}

/**
 * One listing. The title is the button that opens it; the whole card is
 * clickable through a stretched hit area.
 */
export function ListingCard({
  listing,
  meta,
  badges,
  onOpen,
  actions,
  showDescription = true,
}: {
  listing: ListingRow;
  meta: ReactNode;
  badges?: ReactNode;
  onOpen?: () => void;
  actions?: ReactNode;
  showDescription?: boolean;
}) {
  const course = courseFromTags(listing.tags);
  return (
    <article
      className={cn(
        'relative flex min-w-0 flex-col overflow-hidden rounded-card border border-line bg-surface',
        onOpen &&
          'transition-colors hover:border-violet/50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-aqua',
      )}
    >
      <ListingCover listing={listing} />
      <div className="flex flex-1 flex-col gap-2 p-4">
        {course && <p className="font-mono text-[11.5px] tracking-[0.06em] text-lime uppercase">{course}</p>}
        <h3 className="text-[17px] leading-snug font-semibold tracking-tight">
          {onOpen ? (
            <button
              type="button"
              onClick={onOpen}
              className="text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
            >
              {listing.title}
            </button>
          ) : (
            listing.title
          )}
        </h3>
        <p className="text-[13px] text-muted">{meta}</p>
        {showDescription && (
          <p className="line-clamp-2 text-sm text-ink/80">{listing.description || 'No description.'}</p>
        )}
        {badges && <p className="flex flex-wrap gap-1.5">{badges}</p>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
          <b className="font-mono text-[17px] font-medium text-lime">{sb(listing.price_sb)}</b>
          {actions && <div className="relative z-10 flex flex-wrap gap-2">{actions}</div>}
        </div>
      </div>
    </article>
  );
}

export function ListingGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{children}</div>;
}

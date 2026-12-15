import type { BadgeTone } from '@/components/ui';
import type { ListingStatus, OfferStatus } from '@/types/database';

export const LISTING_STATUS: Record<ListingStatus, string> = {
  active: 'On sale',
  offer_only: 'Swap only',
  sold: 'Sold',
  traded: 'Swapped',
  withdrawn: 'Off sale',
};

export const OFFER_STATUS: Record<OfferStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Waiting', tone: 'warm' },
  accepted: { label: 'Accepted', tone: 'good' },
  declined: { label: 'Declined', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  expired: { label: 'No longer available', tone: 'neutral' },
};

export function fileCount(count: number): string {
  const n = Number(count || 0);
  return n + (n === 1 ? ' file' : ' files');
}

export const OWN_WORK_CONFIRMATION =
  'These are my own notes. No teacher materials, tests or answers, and nothing about specific people.';

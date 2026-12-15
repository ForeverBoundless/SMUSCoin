import type { AssetFileRow, AssetRow, ListingRow, ListingStatus, OfferRow } from '@/types/database';
import {
  NOTES_FILE_BUCKET,
  NOTES_IMAGE_BUCKET,
  NOTES_MAX_FILE_BYTES,
  NOTES_MAX_IMAGE_BYTES,
} from '../config';
import { courseFilterLiteral } from '../course';
import { supabase } from '../supabase';
import { toError } from './errors';

/*
 * The notes marketplace. It uses the existing digital-marketplace tables and
 * functions from supabase/migrations/20261211_marketplace.sql unchanged.
 */

export const LISTINGS_PAGE_SIZE = 24;
export const SIGNED_URL_SECONDS = 300;
export const OPEN_STATUSES: ListingStatus[] = ['active', 'offer_only'];

const LISTING_COLUMNS =
  'id,asset_id,seller_id,seller_handle,title,description,category,tags,image_url,image_alt,price_sb,allow_trade,file_count,status,created_at,updated_at';

export type ListingSort = 'newest' | 'price_asc' | 'price_desc';
export type ListingFilters = { search: string; category: string; course: string; sort: ListingSort };
export type ListingsPage = { rows: ListingRow[]; total: number };
export type MyNotesData = { listings: ListingRow[]; assets: AssetRow[]; files: AssetFileRow[] };

export function isOpen(listing: Pick<ListingRow, 'status'>): boolean {
  return OPEN_STATUSES.includes(listing.status);
}

/** Keep searches to characters that are safe inside a PostgREST `or` filter. */
export function sanitizeSearch(value: string): string {
  return String(value || '')
    .replace(/[^A-Za-z0-9_-]/g, ' ')
    .replace(/ +/g, ' ')
    .trim()
    .slice(0, 80);
}

export function safeFilename(name: string): string {
  const clean = String(name || 'digital-file')
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return clean || 'digital-file';
}

/** An image URL the page may show: HTTPS anywhere, or a path on this site. */
export function safeImageUrl(value: string | null | undefined): string {
  if (!value) return '';
  try {
    const url = new URL(String(value), window.location.origin);
    if (url.protocol === 'https:') return url.href;
    if (url.origin === window.location.origin && url.protocol === 'http:') return url.href;
    return '';
  } catch {
    return '';
  }
}

function normalizeListing(row: ListingRow): ListingRow {
  return {
    ...row,
    price_sb: Number(row.price_sb),
    file_count: Number(row.file_count || 0),
    tags: row.tags ?? [],
  };
}

export async function fetchListingsPage(filters: ListingFilters, offset: number): Promise<ListingsPage> {
  let query = supabase
    .from('marketplace_listings')
    .select(LISTING_COLUMNS, { count: 'exact' })
    .in('status', OPEN_STATUSES);
  const search = sanitizeSearch(filters.search);
  if (search) {
    query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%,category.ilike.%${search}%`);
  }
  if (filters.category) query = query.eq('category', filters.category);
  if (filters.course) query = query.filter('tags', 'cs', courseFilterLiteral(filters.course));
  if (filters.sort === 'price_asc') query = query.order('price_sb', { ascending: true });
  else if (filters.sort === 'price_desc') query = query.order('price_sb', { ascending: false });
  else query = query.order('created_at', { ascending: false });

  const { data, error, count } = await query.range(offset, offset + LISTINGS_PAGE_SIZE - 1);
  if (error) throw toError(error, 'Could not load the notes.');
  return { rows: (data ?? []).map(normalizeListing), total: count ?? 0 };
}

export async function fetchMyNotesData(userId: string): Promise<MyNotesData> {
  const [listingsResult, assetsResult] = await Promise.all([
    supabase
      .from('marketplace_listings')
      .select(LISTING_COLUMNS)
      .eq('seller_id', userId)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('marketplace_assets')
      .select('id,owner_id,display_name,created_at')
      .eq('owner_id', userId)
      .order('created_at', { ascending: false })
      .limit(200),
  ]);
  if (listingsResult.error) throw toError(listingsResult.error);
  if (assetsResult.error) throw toError(assetsResult.error);
  const assets = assetsResult.data ?? [];
  let files: AssetFileRow[] = [];
  if (assets.length) {
    const { data, error } = await supabase
      .from('marketplace_asset_files')
      .select('id,asset_id,file_name,storage_path,content_type,size_bytes,created_at')
      .in(
        'asset_id',
        assets.map((a) => a.id),
      )
      .order('created_at', { ascending: true });
    if (error) throw toError(error);
    files = (data ?? []).map((f) => ({ ...f, size_bytes: Number(f.size_bytes) }));
  }
  return { listings: (listingsResult.data ?? []).map(normalizeListing), assets, files };
}

export async function fetchOffers(userId: string): Promise<OfferRow[]> {
  const { data, error } = await supabase
    .from('marketplace_offers')
    .select(
      'id,listing_id,proposer_id,recipient_id,offered_asset_id,listing_title,offered_asset_title,proposer_handle,recipient_handle,cash_offer_sb,message,status,created_at,updated_at',
    )
    .or(`proposer_id.eq.${userId},recipient_id.eq.${userId}`)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw toError(error);
  return (data ?? []).map((o) => ({ ...o, cash_offer_sb: Number(o.cash_offer_sb) }));
}

export type PurchaseResult = { alreadyProcessed: boolean };

export async function purchaseListing(listingId: string, idempotencyKey: string): Promise<PurchaseResult> {
  const { data, error } = await supabase.rpc('purchase_marketplace_listing', {
    p_listing_id: listingId,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw toError(error, 'Purchase failed.');
  return { alreadyProcessed: Boolean((data as { already_processed?: boolean } | null)?.already_processed) };
}

export async function makeOffer(input: {
  listingId: string;
  offeredAssetId: string;
  cashOfferSb: number;
  message: string;
}): Promise<void> {
  const { error } = await supabase.rpc('make_marketplace_offer', {
    p_listing_id: input.listingId,
    p_offered_asset_id: input.offeredAssetId,
    p_cash_offer_sb: input.cashOfferSb,
    p_message: input.message,
  });
  if (error) throw toError(error, 'Could not send this offer.');
}

export async function respondToOffer(offerId: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc('respond_marketplace_offer', {
    p_offer_id: offerId,
    p_accept: accept,
  });
  if (error) throw toError(error, 'Could not respond to this offer.');
}

export async function cancelOffer(offerId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_marketplace_offer', { p_offer_id: offerId });
  if (error) throw toError(error, 'Could not cancel the offer.');
}

export async function setListingStatus(listingId: string, status: ListingStatus): Promise<void> {
  const { data, error } = await supabase
    .from('marketplace_listings')
    .update({ status })
    .eq('id', listingId)
    .select('id,status')
    .maybeSingle();
  if (error) throw toError(error, 'Could not update this listing.');
  if (!data) {
    throw new Error(
      'The listing was not changed. It may have been sold, or the database access policy rejected the update.',
    );
  }
}

/** Returns true when the file row was removed but its stored object could not be deleted. */
export async function removeAssetFile(file: AssetFileRow): Promise<{ storageCleanupFailed: boolean }> {
  const { error } = await supabase.from('marketplace_asset_files').delete().eq('id', file.id);
  if (error) throw toError(error, 'Could not remove this file.');
  const { error: removeError } = await supabase.storage.from(NOTES_FILE_BUCKET).remove([file.storage_path]);
  return { storageCleanupFailed: Boolean(removeError) };
}

/** A five-minute download link for a file the signed-in user owns. */
export async function createDownloadUrl(file: AssetFileRow): Promise<string> {
  const { data, error } = await supabase.storage
    .from(NOTES_FILE_BUCKET)
    .createSignedUrl(file.storage_path, SIGNED_URL_SECONDS, { download: true });
  if (error) throw toError(error, 'Could not download this file.');
  if (!data?.signedUrl) throw new Error('Could not create a download link.');
  return data.signedUrl;
}

export type SaveListingInput = {
  userId: string;
  sellerHandle: string;
  /** The listing being edited, if any. */
  existing: ListingRow | null;
  /** The item (asset) the listing sells, when it already exists. */
  assetId: string | null;
  /** The item's current name, used to decide whether to rename it. */
  assetName: string | null;
  title: string;
  description: string;
  category: string;
  tags: string[];
  price: number;
  allowTrade: boolean;
  imageUrl: string;
  imageFile: File | null;
  newFiles: File[];
  /*
   * Progress callbacks, so a retry after a later failure reuses what was
   * already written instead of creating a second item or uploading twice.
   */
  onAssetCreated?: (assetId: string) => void;
  onFilesUploaded?: () => void;
  onImageUploaded?: (url: string) => void;
};

/** Checks that need no network. Run before anything is written. */
export function validateListing(input: SaveListingInput): string | null {
  if (!input.title.trim() || !input.description.trim()) return 'Add a title and description.';
  if (!Number.isFinite(input.price) || input.price <= 0) return 'Enter a valid price in SB.';
  if (!input.assetId && input.newFiles.length === 0) return 'Choose at least one file to sell.';
  const bad = input.newFiles.find((f) => f.size <= 0 || f.size > NOTES_MAX_FILE_BYTES);
  if (bad) return bad.name + ' exceeds the 50 MB file limit.';
  if (input.imageFile) {
    if (!input.imageFile.type.startsWith('image/')) return 'The cover picture must be an image file.';
    if (input.imageFile.size > NOTES_MAX_IMAGE_BYTES) return 'Cover pictures must be 10 MB or smaller.';
  } else if (input.imageUrl.trim() && !safeImageUrl(input.imageUrl.trim())) {
    return 'Use an HTTPS picture address or upload a picture.';
  }
  return null;
}

async function uploadFiles(assetId: string, files: File[]): Promise<void> {
  const uploaded: Omit<AssetFileRow, 'id' | 'created_at'>[] = [];
  try {
    for (const file of files) {
      const path = assetId + '/' + crypto.randomUUID() + '-' + safeFilename(file.name);
      const contentType = file.type || 'application/octet-stream';
      const { error } = await supabase.storage
        .from(NOTES_FILE_BUCKET)
        .upload(path, file, { contentType, upsert: false });
      if (error) throw error;
      uploaded.push({
        asset_id: assetId,
        file_name: file.name,
        storage_path: path,
        content_type: contentType,
        size_bytes: file.size,
      });
    }
    if (uploaded.length) {
      const { error } = await supabase.from('marketplace_asset_files').insert(uploaded);
      if (error) throw error;
    }
  } catch (error) {
    if (uploaded.length) {
      await supabase.storage
        .from(NOTES_FILE_BUCKET)
        .remove(uploaded.map((x) => x.storage_path))
        .catch(() => undefined);
    }
    throw toError(error, 'A file could not be uploaded.');
  }
}

async function uploadCoverImage(userId: string, assetId: string, file: File): Promise<string> {
  const path = userId + '/' + assetId + '/' + crypto.randomUUID() + '-' + safeFilename(file.name);
  const { error } = await supabase.storage
    .from(NOTES_IMAGE_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw toError(error, 'The cover picture could not be uploaded.');
  return supabase.storage.from(NOTES_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Create or update a listing, creating its item and uploading files as needed. */
export async function saveListing(input: SaveListingInput): Promise<void> {
  const problem = validateListing(input);
  if (problem) throw new Error(problem);
  const title = input.title.trim();

  let assetId = input.assetId;
  if (!assetId) {
    const { data, error } = await supabase
      .from('marketplace_assets')
      .insert({ owner_id: input.userId, display_name: title })
      .select('id')
      .single();
    if (error) throw toError(error, 'Could not create the item.');
    assetId = data.id;
    input.onAssetCreated?.(assetId);
  }
  if (input.newFiles.length) {
    await uploadFiles(assetId, input.newFiles);
    input.onFilesUploaded?.();
  }

  let imageUrl = input.imageUrl.trim() || null;
  if (input.imageFile) {
    imageUrl = await uploadCoverImage(input.userId, assetId, input.imageFile);
    input.onImageUploaded?.(imageUrl);
  }

  // A new item already has this name, so only rename an existing one that changed.
  if (input.assetName !== null && input.assetName !== title) {
    const { error } = await supabase
      .from('marketplace_assets')
      .update({ display_name: title })
      .eq('id', assetId);
    // 42501: the rename permission is missing (see 20261213_marketplace_rename.sql).
    // The listing can still be saved under its new title.
    if (error?.code === '42501') console.warn('Item not renamed:', error.message);
    else if (error) throw toError(error);
  }

  const payload = {
    asset_id: assetId,
    seller_id: input.userId,
    seller_handle: input.sellerHandle,
    title,
    description: input.description.trim(),
    category: input.category.trim() || 'Other',
    tags: input.tags.slice(0, 12),
    image_url: imageUrl,
    image_alt: title,
    price_sb: input.price,
    allow_trade: input.allowTrade,
  };
  if (input.existing) {
    const status: ListingStatus = input.existing.status === 'withdrawn' ? 'active' : input.existing.status;
    const { error } = await supabase
      .from('marketplace_listings')
      .update({ ...payload, status })
      .eq('id', input.existing.id);
    if (error) throw toError(error, 'Could not save this listing.');
  } else {
    const { error } = await supabase.from('marketplace_listings').insert({ ...payload, status: 'active' });
    if (error) throw toError(error, 'Could not save this listing.');
  }
}

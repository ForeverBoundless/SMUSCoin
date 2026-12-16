/*
 * Public browser configuration. The anon (publishable) key is safe to ship
 * because Row Level Security and SECURITY DEFINER functions guard the data.
 * NEVER put a Supabase service_role key or database password in this repository.
 */
export const SUPABASE_URL = 'https://yxiwxrxjbuudugcnhxie.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_xEqBw9yuhYUlIKmMz2pTUw_LUWIsjpB';

/** Every new account starts with this many SmusBucks (set by the database). */
export const STARTING_SB = 10_000;

/** How often live market data refreshes, as on the original site. */
export const MARKET_REFRESH_MS = 15_000;

export const NOTES_FILE_BUCKET = 'smuscoin-marketplace-files';
export const NOTES_IMAGE_BUCKET = 'smuscoin-marketplace-images';
export const NOTES_MAX_FILE_BYTES = 52_428_800;
export const NOTES_MAX_IMAGE_BYTES = 10_485_760;

import { getSession } from '@/lib/api/auth';

/** Section anchors from the old single-page market, mapped to the new routes. */
const LEGACY_HASHES: Record<string, string> = {
  '#market': '#/market',
  '#portfolio': '#/portfolio',
  '#activity': '#/market',
  '#history': '#/portfolio',
  '#leaderboard': '#/leaderboard',
};

const AUTH_CALLBACK =
  /(^|[#&])(access_token|error_description|error_code|type=(signup|recovery|magiclink|invite|email_change))=/;

/**
 * Runs before the router starts.
 *
 * - Email confirmation links put `#access_token=…` in the hash, which the hash
 *   router would treat as a page path. Let Supabase read the token first,
 *   then reset the hash to the home page.
 * - Old bookmarks such as `/#portfolio` are moved to their new routes.
 */
export async function prepareLocation(): Promise<void> {
  const { hash, pathname, search } = window.location;
  if (AUTH_CALLBACK.test(hash)) {
    try {
      await getSession();
    } catch (error) {
      console.error('Could not finish the email sign-in link:', error);
    }
    window.history.replaceState(null, '', pathname + search + '#/');
    return;
  }
  const target = LEGACY_HASHES[hash.toLowerCase()];
  if (target) window.history.replaceState(null, '', pathname + search + target);
}

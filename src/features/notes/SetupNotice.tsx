import { Notice } from '@/components/ui';

/** Shown when the marketplace tables are missing from the Supabase project. */
export function SetupNotice() {
  return (
    <Notice tone="error" title="The notes database isn’t set up yet.">
      <p>
        Supabase has no <code className="font-mono">public.marketplace_listings</code> table. Run the marketplace
        migration after the base schema and account-reliability migration, then refresh this page.
      </p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <a
          className="text-aqua underline"
          href="https://github.com/ForeverBoundless/SMUSCoin/blob/main/supabase/migrations/20261211_marketplace.sql"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open the migration SQL
        </a>
        <a
          className="text-aqua underline"
          href="https://supabase.com/dashboard/project/yxiwxrxjbuudugcnhxie/sql/new"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open the Supabase SQL Editor
        </a>
      </p>
    </Notice>
  );
}

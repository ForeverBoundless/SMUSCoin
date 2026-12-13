-- Lets owners rename their own digital items.
-- The marketplace migration granted this and then revoked it again with a
-- table-wide REVOKE UPDATE. Row-level security still limits it to the owner.
-- Safe to run more than once.
grant update (display_name) on public.marketplace_assets to authenticated;

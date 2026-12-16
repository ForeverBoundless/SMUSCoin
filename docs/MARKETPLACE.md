# SMUSCoin Notes marketplace

The Notes marketplace lives at `#/notes`. Students sell their own class notes for SMUSBucks (SB) and spend SB on notes from other students. It is built on the existing digital-file marketplace tables and database functions; nothing about the database changed in the rebuild.

It handles downloadable files only. There are no physical items, real-money payments, deposits, withdrawals, wallets or blockchain transfers.

## What may be sold

- **Only your own work.** Your own notes, summaries, study guides and flashcards.
- **No teacher materials**: no handouts, slides, tests, quizzes, assignments or answer keys.
- **Nothing about specific, identifiable people.**

Before publishing, the seller must tick: “These are my own notes. No teacher materials, tests or answers, and nothing about specific people.” The form will not submit without it. (This is a client-side check; the database is unchanged.)

## Tabs

- **Browse**: search, filter by course and category, sort by newest or price, and load more.
- **My listings**: edit a listing, take it off sale or put it back on sale.
- **My files**: download files you own, or sell one.
- **Offers**: swap offers you've received and sent. Accept, decline or cancel.

## Course and category

There is no course column in the database, so the course is stored in the listing's existing `tags` field as a `course:<name>` tag (first tag, at most 40 characters). Browse filters on it with a `tags` contains query. The category defaults to **Notes**; other suggestions are Study guide, Flashcards, Summary and Other. The course is required when the category is Notes.

## Data model

- `marketplace_assets`: the item and its current owner. Ownership changes only inside the purchase or accepted-swap database functions.
- `marketplace_asset_files`: metadata for the item's files. The files themselves are in a private Storage bucket.
- `marketplace_listings`: title, description, category, tags (including the course tag), image, SB price, seller snapshot, swap preference and status.
- `marketplace_offers`: a swap offer with one of the buyer's own items, optional extra SB and a note.
- `marketplace_transactions`: purchase and swap history for both people.

## Buying

The app calls `purchase_marketplace_listing(listing_id, idempotency_key)`. In one transaction the database checks the listing and both balances, moves the SB, transfers the item and marks the listing sold. The idempotency key is kept in session storage per listing, so a retry after a dropped connection returns the original receipt instead of charging twice. The files then appear under My files.

## Swapping

If a listing allows swaps, a buyer can offer one of their own items, with some SB added if they like (`make_marketplace_offer`). SB is checked when the offer is made and again when it's accepted; it isn't held in between. The seller accepts or declines (`respond_marketplace_offer`); the buyer can cancel (`cancel_marketplace_offer`). On acceptance both items change owner and the SB moves in one transaction.

## Files

- `smuscoin-marketplace-files` is private. Paths start with the item's UUID and Storage policies check the current owner. Downloads use a five-minute signed URL.
- `smuscoin-marketplace-images` is public because cover pictures must show before purchase.
- Files up to 50 MB each; cover pictures up to 10 MB, or a public HTTPS picture URL instead.

## Setup

The marketplace needs `supabase/migrations/20261211_marketplace.sql` (and `20261213_marketplace_rename.sql`). See [`supabase/README.md`](../supabase/README.md) for the order.

If the database doesn't have the tables yet, the API returns `PGRST205` and the Notes page shows a setup panel instead of an error. To fix it, a project owner runs the migration in the Supabase SQL editor, checks `select to_regclass('public.marketplace_listings');`, and if needed runs `notify pgrst, 'reload schema';`.

All functions that move SB or ownership are `SECURITY DEFINER`, check `auth.uid()` and can't be called by anonymous users. The browser can't insert transactions or change owners directly.

# SMUSCoin digital marketplace

The marketplace is served at `/marketplace/`. It is a peer-to-peer transfer system for downloadable digital files only. It does not handle physical items, real-money transactions, deposits, withdrawals, wallets or blockchain transfers.

## Data model

- `marketplace_assets`: the digital item identity and its current owner. Ownership changes only inside the purchase or accepted-barter database functions.
- `marketplace_asset_files`: metadata for one or more files that belong to the item. File objects live in a private Storage bucket.
- `marketplace_listings`: public listing title, description, category, tags, image, SB price, seller snapshot, trade preference and status. A file-count trigger keeps the public file count in sync.
- `marketplace_offers`: a barter offer containing an owned digital item, an optional extra SB amount and a note. Offers can be accepted, declined or cancelled.
- `marketplace_transactions`: immutable purchase and barter history for both participants.

## Purchase flow

A buyer calls `purchase_marketplace_listing(listing_id, idempotency_key)`. In one database transaction, the function locks the listing and asset, checks that the listing is active and still owned by the seller, confirms that at least one file exists, locks both account profiles, checks the buyer's SB balance, debits the buyer, credits the seller, transfers the digital asset's owner and marks the listing sold.

The request key is unique per buyer. A network retry returns the original receipt rather than charging twice. A sold listing remains in history; the new owner can publish a fresh listing for the asset.

## Barter flow

A user offers one of their own digital assets against a listing that accepts barter, optionally adding SB. The offer is visible only to the two participants. SB is checked when the offer is made and checked again at acceptance; it is not reserved while the offer is pending.

When accepted, the database transfers ownership of both digital assets, applies the optional SB transfer, closes the target listing, withdraws any other open listings for the two assets, expires other pending offers on the target listing and records the barter transaction atomically. Declined or cancelled offers do not transfer assets or currency.

## File access

- `smuscoin-marketplace-files` is private. Object paths begin with the asset UUID. Storage read, upload and delete policies check the asset's current owner.
- `smuscoin-marketplace-images` is public because listing thumbnails must be visible before purchase. Upload paths begin with the uploader's user UUID.
- The page requests a five-minute signed URL for a private file only after querying file metadata for an asset the current user owns.
- After a sale or accepted barter, the previous owner loses access to the private asset files and the new owner gains it through the asset ownership record.

Files are limited to 50 MB each. Images are limited to 10 MB. The listing form supports a public HTTPS image URL as an alternative to uploading a thumbnail.

## Apply the migration

Run `supabase/migrations/20261211_marketplace.sql` in the SMUSCoin Supabase SQL Editor after the original SMUSCoin schema and existing reliability migrations. This creates the marketplace tables, indexes, RLS policies, Storage buckets and transaction functions. It does not alter existing balances, market reserves, trades or purchases.

The browser cannot insert marketplace transactions or change asset owners. Do not grant public clients broader table or Storage permissions than the migration specifies. All functions that move SB or ownership are `SECURITY DEFINER`, validate `auth.uid()`, use a fixed empty search path, and have execution revoked from `PUBLIC` and `anon`.

## Seller workflow

1. Open Marketplace → Create listing.
2. Add a title, description, category, optional tags, an SB price and at least one digital file. A thumbnail is optional.
3. Choose whether to accept barter offers.
4. Publish. The listing appears in Browse and under My listings.
5. Edit the description, image or price at any time, or withdraw the listing. Relist a withdrawn item when ready.
6. Sold or bartered assets move to the new owner's My digital items tab. The new owner can create a new listing for them.

Only list files that you created or have permission to redistribute. Describe format, version, license and usage limitations accurately. The marketplace does not currently implement refunds or dispute resolution; a completed purchase is an ownership transfer recorded in the database.

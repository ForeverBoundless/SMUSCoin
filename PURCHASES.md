# SMUSCoin digital store

The storefront lives at `/purchases/`. The page is intentionally empty until catalogue records are published. The page reads product metadata from Supabase; product delivery data is kept separate and is not readable until an account has purchased the item.

## Architecture

- `products`: public catalogue metadata. Includes slug, name, short and full descriptions, category, tags, image URL/alt text/gallery, price in SB, featured flag, editorial popularity score, unique buyer count, ordering, repeat-purchase setting, status, and timestamps. The gallery is a JSON array of image URLs or objects such as `{ "url": "/assets/products/alt.webp", "alt": "Alternate product view" }`.
- `purchases`: private per-account purchase records. The purchase function stores a snapshot of the listing and its price, so the account's receipt remains meaningful if the catalogue listing later changes.
- `product_deliverables`: private fulfilment manifest. A product can have multiple file, external-link, or instruction entries.
- `smuscoin-product-images`: public image bucket for listing thumbnails and galleries.
- `smuscoin-deliverables`: private bucket for purchased files. The browser asks Supabase Storage for a 5-minute signed download URL only after the purchaser's entitlement is checked.

The catalogue's `popularity_score` is an editorial ranking input (0–1000). `buyer_count` is maintained by a database trigger and counts distinct users with a completed purchase, not downloads or repeat orders.

## Purchase security

The browser never updates `profiles.cash_balance` or inserts a purchase directly. It calls `purchase_smus_product(product_id, idempotency_key)`; the database locks the user's profile, checks the published listing and balance, prevents a duplicate purchase when repeat purchases are disabled, deducts SB, snapshots the product, and creates the entitlement in one transaction. The idempotency key prevents a retry after a network timeout from charging twice.

RLS limits purchase history to its owner. Deliverable metadata and private files are visible only when the current account has a completed purchase for that product. Product file downloads use short-lived signed URLs. An external link can be copied after a buyer opens it; for resources that must not be shared, use a destination that has its own account-level access control rather than relying on an unlisted URL.

No product records are inserted by the migration. Product management is intentionally not exposed to public browser clients; add or update catalogue records using the Supabase dashboard or a trusted server-side admin workflow.

## Product publishing example

The migration intentionally creates no catalogue records. Once it is applied, a future listing can be added with a draft-first workflow:

```sql
insert into public.products (
  slug, name, short_description, description, category, tags,
  image_url, image_alt, price_sb, popularity_score, sort_order, status
) values (
  'example-resource',
  'Example resource',
  'A short card description.',
  'The full product description shown in the details dialog.',
  'Study resources',
  array['PDF', 'Reference'],
  '/assets/products/example-resource.webp',
  'Cover image for Example resource',
  125.00,
  0,
  100,
  'draft'
)
returning id;
```

Use the returned product ID to add one or more `product_deliverables` rows. For a file, upload the file to the private `smuscoin-deliverables` bucket first, then record its exact object path. For a link, store an HTTPS URL in `external_url`; for text-only fulfilment, store the text in `instructions`. After checking that every delivery target works, publish the listing by setting `status = 'published'` and `published_at = now()`. This example is documentation only; it does not create a product when the migration runs.

## Apply the migration

Run `supabase/migrations/20261211_purchases_storefront.sql` in the SMUSCoin Supabase SQL Editor after the base schema and the existing exchange, leaderboard, and reliability migrations. It creates the empty catalogue tables, RLS policies, private/public buckets, and atomic purchase function. It does not reset or modify existing profiles, balances, market state, trades, or purchase history.

The migration explicitly grants the browser roles the minimum table reads needed by the page. Supabase projects with Data API exposure restrictions may also need the `public` schema enabled in **Project Settings → API → Data API**.

## Add a product

1. Upload one or more catalogue images to the public `smuscoin-product-images` bucket, or commit an image under the site's public assets. Set `image_url` to the full public URL or a site-root-relative path such as `/assets/products/study-planner.webp`. Set a useful `image_alt`.
2. Insert the listing as `draft`. Keep the public-facing title, description, category, tags, image fields, SB price, optional featured flag, popularity score, display order, and repeat-purchase setting together in `products`.
3. Upload downloadable files to the private `smuscoin-deliverables` bucket. Use stable paths such as `products/<slug>/download.pdf`. Insert one or more `product_deliverables` rows using `delivery_type = 'file'`, `storage_bucket = 'smuscoin-deliverables'`, and the exact `storage_path`. For an external resource, use `delivery_type = 'link'` and an HTTPS `external_url`. For text-only fulfilment, use `delivery_type = 'instructions'` with `instructions`.
4. Set `status = 'published'` and `published_at = now()` only after the listing and its delivery entries are ready.

A product can have several deliverables, for example a PDF plus a companion website link. Keep delivery targets out of `products`: the catalogue is public, while `product_deliverables` is purchaser-only.

## Data fields used by the page

The renderer is data-driven. It does not contain hard-coded product names, prices, images, categories, badges, descriptions, buyer totals, or fulfilment URLs. The selected sort mode maps to database ordering; categories come from the loaded catalogue; card and detail views read the same product object. Add a new optional display field by extending the column selection and card/detail renderers in `purchases/purchases.js`, not by duplicating product-specific markup.

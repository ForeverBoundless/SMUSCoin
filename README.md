# SMUSCoin

Vivat SMUSCoinitas.

SMUSCoin is an unofficial, non-tradable parody and paper-trading simulator. Users trade fictional SMUS against fictional SMUS Bucks (SB). It is not a cryptocurrency, does not connect to a blockchain, and has no real-money value.

## Features

- Supabase email/password accounts with public trader handles.
- Each new account receives 10,000 fictional SMUS Bucks once.
- Shared virtual constant-product market pool with 0.5% in-game fee.
- Buy and sell paper trades; the price moves with trade activity.
- Price history chart with 1H/24H/7D/30D/all ranges, simulated market cap, 24-hour high/low/volume/trade count, portfolio performance estimates, per-account trade history, a server-ranked all-account leaderboard, and public trade tape.
- Slippage tolerance and database-enforced minimum-received protection against unexpected price movement.
- Atomic database-side trades; browser clients cannot directly change balances, pool reserves, or trade history.

## Supabase setup

A separate Supabase project is required. Create a new project for SMUSCoin in the Supabase dashboard.

1. Open SQL Editor and create a new query.
2. Paste and run the complete file at supabase/schema.sql.
3. Open Project Settings, API, and copy the Project URL and public anon/publishable key.
4. Put those two values in supabase-config.js, replacing the placeholders. Only the public anon/publishable key belongs there. Never use the service_role key in browser code.
5. In Authentication, URL Configuration, add the deployed GitHub Pages URL to the allowed redirect URLs, for example https://foreverboundless.github.io/SMUSCoin/** and the custom domain if configured.
6. If email confirmation is enabled, users must confirm their email before signing in.

## Game model

The virtual pool starts with 100,000 SB and 1,000,000 SMUS, so the initial simulated spot price is 0.1 SB per SMUS. Each trade is processed by the place_smus_trade PostgreSQL function in one transaction. The function locks the market row, validates the signed-in user and balance, checks the minimum received amount, updates the pool and profile, and writes a trade and price-history tick.

## Important

All balances, supply, orders, prices, volume, and performance are fictional game data. No deposits, withdrawals, payment, real-world redemption, blockchain, or actual token exist. SMUSCoin is an unofficial parody and is not affiliated with or endorsed by St. Michaels University School.


## Updating an existing installation

If you already ran the original `supabase/schema.sql`, run `supabase/migrations/20261211_exchange_enhancements.sql` once in the Supabase SQL Editor. This replaces the trade function with a version that enforces the quote's minimum received amount inside the same database transaction. The front end calls the updated three-argument function.


## Leaderboard update

For an existing installation, run supabase/migrations/20261211_leaderboard.sql once in the Supabase SQL Editor. It creates a database function that values every account at the current simulated market price, ranks all accounts, and returns the top 10. Until the migration is applied, the app uses a temporary client-side fallback over up to 1,000 profiles.


## Beauty page

The top-left portrait links to the beauty page. It uses smooth RGB colour cycling and an original browser-generated beat. Audio stays off until the visitor presses Start; volume is adjustable, the output gain is capped, and the page respects reduced-motion preferences.


## Existing database reliability update

For an existing installation, run supabase/migrations/20261211_reliability_fixes.sql once in the Supabase SQL Editor. It repairs missing profiles for existing auth users, adds a safe authenticated profile-repair function, installs the all-account leaderboard RPC, and adds server-side 24-hour market aggregates. Existing profile balances are not changed.

## Digital purchases

The empty digital storefront is available at `/purchases/`. After running `supabase/migrations/20261211_purchases_storefront.sql`, users can browse published listings, purchase with fictional SB through an atomic database function, and access fulfilled files or links in My library. No products are seeded. See [PURCHASES.md](PURCHASES.md) for the product data model, delivery workflow, storage buckets, and publishing instructions.

## Peer-to-peer digital marketplace

The marketplace lives at `/marketplace/`. Members can publish digital-file listings, purchase them with SB, transfer item ownership, withdraw or relist their own items, and make barter offers that exchange two owned digital assets with an optional SB addition. The database migration is `supabase/migrations/20261211_marketplace.sql`; see [MARKETPLACE.md](MARKETPLACE.md) for the workflow, data model and access rules.

## SmooCoin Casino

SmooCoin Casino lives at `/casino/` as a free-play arcade with Smoo 21, Five Dice: Flux and Pair Panic. It does not accept wagers, SB stakes or Smoobox stakes, and does not pay out currency or prizes. Game scores are only for the current browser session. See [CASINO.md](CASINO.md) for rules.

# Database

This folder holds the SMUSCoin database: `schema.sql` and the migrations in `migrations/`. The front-end rebuild did **not** change any of it. The app calls only the tables and functions the old site already used, with the same arguments.

Run SQL here only in the Supabase SQL editor, as a project owner. Never put the `service_role` key in this repository or in browser code.

## Fresh project

1. `schema.sql`: profiles, the market pool, trades and price ticks, plus `place_smus_trade` (with minimum-received protection), `get_smus_leaderboard`, `get_smus_market_24h_stats` and `ensure_smus_profile`.
2. `migrations/20261211_reliability_fixes.sql`: repairs missing profiles and (re)installs the profile, leaderboard and 24-hour stats functions. Harmless on a fresh project.
3. `migrations/20261211_profile_race_hardening.sql`: makes profile creation safe under concurrent requests. Needs step 2.
4. `migrations/20261211_marketplace.sql`: the Notes marketplace tables, Storage buckets, `purchase_marketplace_listing` and the offer functions.
5. `migrations/20261213_marketplace_rename.sql`: lets owners rename their items. Needs step 4.
6. `migrations/20261212_casino_betting.sql`: `smus_casino_state`, `smus_casino_start` and `smus_casino_action`. The app now uses only `smus_casino_state` and `smus_casino_action`, to let players finish SB rounds left open on the old casino. Luck games are otherwise practice-only.

## Older projects

- `migrations/20261211_exchange_enhancements.sql` and `migrations/20261211_leaderboard.sql` are upgrades for installations created before `schema.sql` included minimum-received protection and the server-ranked leaderboard. Apply them before steps 2 and 3 if needed.
- **The live project** answers `PGRST202` for `get_smus_leaderboard`, `get_smus_market_24h_stats` and `ensure_smus_profile`, so steps 2 and 3 haven't been applied there. The app works without them (see below), but applying them gives a server-ranked leaderboard and removes the 404s in the browser console.
- `migrations/20261211_purchases_storefront.sql` is an earlier digital-purchases catalogue that the marketplace replaced. The app doesn't use it; it isn't needed on a fresh project.

Apply only what a project hasn't had yet. Never reset the database or overwrite balances; every migration here is written to leave existing balances alone.

## Functions the app calls

| Area | Tables | Functions |
|---|---|---|
| Accounts | `profiles` | `ensure_smus_profile` |
| Market | `market_state`, `trades`, `market_ticks`, `profiles` | `place_smus_trade`, `get_smus_leaderboard`, `get_smus_market_24h_stats` |
| Notes | `marketplace_assets`, `marketplace_asset_files`, `marketplace_listings`, `marketplace_offers`, Storage buckets | `purchase_marketplace_listing`, `make_marketplace_offer`, `respond_marketplace_offer`, `cancel_marketplace_offer` |
| Arcade | | `smus_casino_state`, `smus_casino_action` |

If one of the leaderboard, 24-hour stats or profile functions is missing (the API answers `PGRST202`), the app falls back to computing the same numbers from the tables, as the old site did, and stops asking for that function for the rest of the visit.

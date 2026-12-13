# SMUSCoin

Vivat SMUSCoinitas.

SMUSCoin is an unofficial SMUS-themed paper market and browser arcade. It lets members trade a fictional asset called **SMUS** using a fictional account balance called **SMUSBucks (SB)**.

SMUS and SB have no real-world monetary value. The project is not a cryptocurrency: it has no blockchain, external wallets, deposits, withdrawals, cash-outs or real-money payments. SMUSCoin is a parody project and is not affiliated with, endorsed by or operated by St. Michaels University School.

## Features

### Paper exchange

- Supabase email/password accounts with public trader handles.
- New accounts receive **10,000 fictional SB** once.
- A shared constant-product market pool. It starts with 100,000 SB and 1,000,000 SMUS, giving an initial simulated price of 0.1 SB per SMUS.
- Buy and sell trades with a 0.5% in-game trading fee.
- Slippage tolerance and database-enforced minimum-received protection.
- Price chart with 1H, 24H, 7D, 30D and all-time ranges.
- Simulated market cap, 24-hour high/low, volume and trade count.
- Portfolio estimates, individual trade history, public trade activity and a server-ranked leaderboard.

### Digital marketplace

The marketplace at `/marketplace/` supports downloadable digital files only. Members can create listings, buy listed items with SB, transfer ownership, withdraw or relist their own items, and make barter offers that exchange two digital assets with an optional SB addition.

Marketplace files are kept in private Supabase Storage. Access follows the asset's current owner. The marketplace does not support physical goods, real-money payments, refunds or dispute resolution.

See [MARKETPLACE.md](MARKETPLACE.md) for its workflow, database model, file-access rules and setup.

### Browser arcade

The arcade at `/casino/` contains six games:

- SMUS 21
- Five Dice: Flux
- Pair Panic
- Baccarat
- Five-Card Draw
- Craps

The games have separate rules, controls and session records. Pair Panic is a skill-based matching puzzle. The arcade uses fictional SMUSBucks only; it does not accept money or offer cash-out. Session records reset when the page is reloaded.

See [CASINO.md](CASINO.md) for the rules and game details.

### Beauty page

The top-left portrait links to `/beauty/`, a visual Easter egg with smooth RGB colour cycling and an original browser-generated beat. Audio starts only after the visitor presses Start. The page includes volume control, a capped output level and reduced-motion support.

## Technology

The front end is built with HTML, CSS and JavaScript. Supabase provides authentication, PostgreSQL data and file storage.

Database functions handle trade settlement and marketplace purchases or barters. These operations validate the signed-in user and update balances and ownership on the server; browser code cannot directly edit balances, market reserves, trade history or asset ownership. Casino game state and outcomes are also handled by database functions.

## Setup

A separate Supabase project is required.

1. Create a new project in the Supabase dashboard.
2. Open **SQL Editor** and run the complete [`supabase/schema.sql`](supabase/schema.sql) file.
3. Run the additional migrations listed below, in order, to enable the account-reliability updates, marketplace and arcade integration.
4. Open **Project Settings → API** and copy the Project URL and public anon/publishable key.
5. Put those values in `supabase-config.js`, replacing the placeholders. Only the public anon/publishable key belongs in browser code. **Never put the `service_role` key in this repository or any client-side file.**
6. In **Authentication → URL Configuration**, add the deployed site URL to the allowed redirect URLs. For a GitHub Pages deployment, this may look like `https://foreverboundless.github.io/SMUSCoin/**`; add the custom domain as well if one is configured.
7. If email confirmation is enabled, users must confirm their email address before signing in.

### Migrations

For a fresh project using the current `schema.sql`, run these migrations after the base schema:

| Migration | Purpose |
|---|---|
| `20261211_reliability_fixes.sql` | Repairs missing account profiles, adds a safe profile-repair function, installs the server-ranked leaderboard and adds 24-hour market aggregates. |
| `20261211_profile_race_hardening.sql` | Makes profile creation and repair safe under concurrent requests. Run after the reliability migration. |
| `20261211_marketplace.sql` | Creates the digital marketplace tables, access policies, Storage buckets and purchase/barter functions. |
| `20261212_casino_betting.sql` | Adds the database-backed casino round and settlement functions. |
| `20261213_marketplace_rename.sql` | Lets owners rename their marketplace items. Run after the marketplace migration. |

The current `schema.sql` already includes the minimum-received trade protection and server-ranked leaderboard. The migrations `20261211_exchange_enhancements.sql` and `20261211_leaderboard.sql` are upgrade files for older installations that do not yet have those changes. Apply them to an older installation before the reliability and profile-hardening migrations if needed.

For an existing installation, apply only migrations it has not already received. Do not reset the database or replace existing profile balances as part of an upgrade. The profile-reliability migrations are designed to preserve existing balances.

## Market model

The virtual pool starts with 100,000 SB and 1,000,000 SMUS. Each trade is processed by the PostgreSQL function `place_smus_trade` in one database transaction. The function locks the relevant market and profile rows, validates the account and available balance, checks the minimum amount received, updates the pool and account, and records the trade and price-history tick.

All balances, supply, orders, prices, volume and performance figures are fictional game data. They cannot be exchanged for money or redeemed outside the application.

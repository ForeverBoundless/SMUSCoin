# SMUSCoin

Vivat SMUSCoinitas.

SMUSCoin is an unofficial campus knowledge-economy game. You earn **SMUSBucks (SB)** by sharing your own class notes and spend them on notes from other students. Around that sit a paper market for a made-up coin, **SMUS**, and an arcade.

SB and SMUS have no real-world value. SMUSCoin is a game, not a cryptocurrency: there is no blockchain, no wallet, no deposit, no withdrawal and no cash-out. It is not affiliated with, endorsed by or run by St. Michaels University School.

## What's in it

- **Notes** (`#/notes`): sell your own notes for SB, buy other students' notes, swap files, and download what you own. Built on the existing digital marketplace. See [docs/MARKETPLACE.md](docs/MARKETPLACE.md).
- **Market** (`#/market`): trade SMUS against a shared pool with a live price chart, plus your **Portfolio** (`#/portfolio`) and the **Leaderboard** (`#/leaderboard`).
- **Arcade: Luck** (`#/arcade`): SMUS 21, Five Dice: Flux, Baccarat, Five-Card Draw and Craps. Practice play only.
- **Arcade: Skill**: Pair Panic, just for fun for now. See [docs/ARCADE.md](docs/ARCADE.md).
- **Beauty** (`#/beauty`): the Easter egg behind the brand image in the header.

## Rules

1. SB and SMUS never touch real money. No deposits, withdrawals, cash-out, wallets or blockchain.
2. Luck games never take or pay SB. The only SB the arcade touches is a round a player had already started on the old casino, which they can finish; nobody can start a new one.
3. No SB bets between players.
4. Notes must be the seller's own work. No teacher materials, tests, assignments or answer keys, and nothing about specific, identifiable people. Sellers confirm this before publishing.
5. The disclaimer stays: unofficial, not affiliated with St. Michaels University School, no real-world value.

More in [docs/RULES.md](docs/RULES.md).

## Stack

- React 19, TypeScript and Vite
- Tailwind CSS 4, with one set of design tokens in `src/styles/tokens.css`
- React Router (hash routes, so GitHub Pages needs no server rewrites)
- TanStack Query for server data
- Supabase for accounts, the PostgreSQL database and file storage

Every balance change happens inside a database function (`place_smus_trade`, `purchase_marketplace_listing`, the offer functions, `smus_casino_action`). The browser can't edit balances, reserves, trades or ownership directly.

## Repository layout

```
.github/workflows/deploy.yml   build, lint, test, then deploy to GitHub Pages
docs/                          ARCADE.md, MARKETPLACE.md, RULES.md
public/404.html                sends old links (/marketplace/, /casino/, /beauty/) to the new pages
src/
  app/                         entry, router, layout (header, footer, disclaimer), home, rules, 404
  assets/brand.png             the brand image, unchanged
  components/ui/               shared UI: buttons, cards, dialogs, fields, tabs, tables, toasts
  features/
    account/                   balance pill and account menu
    arcade/                    hub, game pages, luck/ (rules + tables), skill/ (Pair Panic)
    auth/                      sign-in and sign-up
    beauty/                    the Easter egg and its audio engine
    leaderboard/
    market/                    price chart, trade form, recent trades
    notes/                     browse, sell, my listings, my files, offers
    portfolio/
  lib/
    api/                       the only code that talks to Supabase
    config.ts                  Supabase URL and anon key (the only place they live)
    supabase.ts                the typed Supabase client
  styles/                      Tailwind entry and tokens
  types/database.ts            database types
supabase/                      schema and migrations (unchanged; see supabase/README.md)
```

Lint rules stop components from importing the Supabase client or calling `.rpc()` outside `src/lib/api`.

## Local development

Requires Node 20.19 or newer (22 recommended).

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173/SMUSCoin/. The app talks to the live Supabase project configured in `src/lib/config.ts`.

Other scripts:

| Command             | What it does                                  |
| ------------------- | --------------------------------------------- |
| `npm run build`     | type-checks and builds to `dist/`             |
| `npm run preview`   | serves the production build locally           |
| `npm run lint`      | ESLint                                        |
| `npm run typecheck` | TypeScript only                               |
| `npm test`          | unit tests (game rules, pricing, course tags) |
| `npm run format`    | Prettier                                      |

## Supabase

The app uses the existing Supabase project. To point it at another one, set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `src/lib/config.ts` and run the SQL in `supabase/` in the order given in [supabase/README.md](supabase/README.md). Only the public anon (publishable) key belongs in this repository. **Never add a `service_role` key.**

In Supabase, under **Authentication → URL Configuration**, allow the deployed URLs as redirect URLs, for example `https://foreverboundless.github.io/SMUSCoin/**` and `https://smuscoin.vercel.app/**`.

## Deployment

**GitHub Pages.** `.github/workflows/deploy.yml` runs on every pull request (lint, format check, tests, build) and, on pushes to `main`, deploys `dist/` to Pages. The repository's **Settings → Pages → Source** must be set to **GitHub Actions**. The site is served from `/SMUSCoin/`, which is Vite's `base`.

**Vercel.** `vercel.json` tells Vercel to build with Vite and serve `dist/`. Vercel sets `VERCEL=1` during its builds, and `vite.config.ts` then builds for the domain root instead of `/SMUSCoin/`. It also redirects the old `/marketplace/`, `/purchases/`, `/casino/` and `/beauty/` paths.

Old bookmarks keep working: `#market`, `#portfolio`, `#activity`, `#history` and `#leaderboard` on the home page open the matching new pages, and `public/404.html` redirects the old folder paths on GitHub Pages.

## License

MIT. See [LICENSE](LICENSE).

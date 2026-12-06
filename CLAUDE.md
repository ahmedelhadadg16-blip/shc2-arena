# SHC2 Arena — notes for Claude

Map ban/pick drafts, random map sets, a map-rule randomizer and tournaments for **Stronghold Crusader 2**.
Live: https://ahmedelhadadg16-blip.github.io/shc2-arena/ · Repo: github.com/ahmedelhadadg16-blip/shc2-arena
Owner / head admin: PegaSuS22 (Ahmed). The game rules below are HIS decisions — never change them without asking him.

## Commands

```
npm install
npm run dev          # test mode on http://localhost:5173 — no database, data lives in the browser (localStorage)
npx vitest run       # engine + login tests (must stay green: the deploy runs them)
npx tsc -b           # type check
npm run build        # production build (uses .env.production → talks to the real Supabase)
npm run preview      # serve that build on :4173
npx oxlint           # lint (the "set-state-in-effect" warnings are known and harmless)
node scripts/build-functions.mjs   # rebuild supabase/functions/*/index.ts from entry.ts (run after ANY change in src/server or src/engine)
```

`.claude/launch.json` has a `dev` entry for the browser preview.
Add `?local` to the URL of a production build to force test mode.

## How it fits together

- **React 19 + Vite + TypeScript**, hash routes (`#/draft/…`) so GitHub Pages needs no server config. No CSS framework: `src/styles.css`.
- **Supabase** (project ref `gdwaylcbncnakltxreyi`, Frankfurt, free plan): Postgres, auth, realtime broadcast, storage bucket `maps`.
- **One rule engine, two places.** `src/server/logic.ts` (`handle(store, req, user)`) checks every fair-play rule:
  turns, timers, random rolls, who may report/confirm/edit. The browser runs it in test mode with `src/lib/localStore.ts`;
  the `api` edge function runs the SAME code with the database (`supabase/functions/api/entry.ts`, bundled to `index.ts`).
- `src/engine/` is pure and tested: `draft.ts` (draft + series), `tournament.ts` (formats, brackets, standings,
  tie-breaks, P1/P2), `randomizer.ts` (map-rule randomizer + value budget), `setmaker.ts`, `rng.ts`.
- `src/lib/api.ts` — `call(op, payload)` → local handler or the `api` function; fast public reads go straight to tables;
  `subscribe()` = realtime broadcast (`d:<draftId>`, `t:<tournamentId>`, `content`); `serverNow()` = server clock for timers.
- Site content (maps, map types, presets, set rules, randomizer configs, rules page, past results, player aliases, site links)
  is JSON in the `content` table, edited in **Admin**. `src/data/catalogue.json` + `src/data/defaults.ts` are only the
  first-run seed — **the online database is the source of truth** (Ahmed may have edited maps there).
- Drafts: private player links carry a token (`?t=…`); tokens are in `drafts.secrets`, never sent to watchers.
  `D.publicView` hides blind bans until revealed. Every random roll happens on the server and is logged in `rolls`.
- Tables + RLS + storage policies: `supabase/schema.sql` (safe to run again). The public can only READ maps/content,
  tournaments, sets and profiles; every write goes through the `api` function (service role).
- First account ever created became head admin (done: PegaSuS22). Head admin makes other admins in Admin → Admins.

## Deploying

- **Site:** push to `main` → GitHub Actions (`.github/workflows/deploy.yml`) runs the tests, builds, publishes Pages (~1 min).
- **Edge functions** (only when `src/server`, `src/engine` or `supabase/functions` changed):
  1. `node scripts/build-functions.mjs`
  2. Supabase dashboard → Edge Functions → `api` or `steam-login` → Code → paste the whole `index.ts` → Deploy,
     or with the CLI (needs `npx supabase login` by the account owner):
     `npx supabase functions deploy api --project-ref gdwaylcbncnakltxreyi` and
     `npx supabase functions deploy steam-login --project-ref gdwaylcbncnakltxreyi --no-verify-jwt`
  - `steam-login` must keep **Verify JWT = off** (Steam redirects players to it directly).
  - Function secret `SITE_URLS` = the site address(es), comma separated (Steam login only returns there).
  - Supabase → Authentication → URL configuration: Site URL / redirect URLs = the site address (email + Discord logins).
- Keys: `.env.production` holds only the PUBLIC anon key (safe in the browser). The service-role key exists only inside
  Supabase. Never put a secret key in the repo — it is public.

## Ahmed's rules (decided — do not change without him)

- Bo5 preset "Arena Bo5": P1 ban, P2 ban, P2 pick, P1 pick, P2 ban, P1 ban, P1 pick, P2 pick (2 bans + 2 picks each).
  The map left is game 1; if several are left the site draws one (normal randomizer); more maps needed → drawn from what is left.
- Variant: 8-map draft pool + separate 8-map pool for the map-rule randomizer, which gives game 1. One set code can hold both pools.
- After game 1 the LOSER chooses the next map among the drafted maps not played yet; the chooser can't choose his position
  (the other player does). After a draw the player who did NOT choose that map chooses (drawn game 1 → coin flip).
- Results: one player reports, the other confirms; disagreement stops the set (saved; organizer/admin decides).
- Tournament scoring (Arena round robin): points per GAME (win 1, draw ½); series wins are not points.
  Ties: +½ to the head-to-head series winner → if that was 2½–2½, +½ to who lost fewer games → Bo1 on a random 220 map
  of the tournament (draw → next 220 map). 3+ tied → head-to-head mini table first.
- P2 = the player who placed higher in the last official tournament both played; no tournament before → P1; neither → coin.
- Tournament pool: 9 maps = 4 eco + 3 220 + 2 unique, at most 2 maps with 10-min peace, rolled live on stream.
- Host: agreed, else organizer names one; ping difference > 40 → host swap: each hosts the map the OTHER picked;
  P1 chooses 1 of the 3 220 maps (ignores bans, may repeat) as game 1, hosted by P2; then loser chooses.
- Time: only the first long game of a series may run to 75 min after peace; all others end at 60 (limit reached = draw).
- Map-rule randomizer: real lobby gold values only (500, 625, 750, 1000, 1250, 1500, 2500 — 2000 does not exist);
  peace 5 or 10; food/resources/weapons none…very high; total starting value (gold + market value of goods,
  from the game files) must stay inside min/max (default 1500–9000); maps with their own limits in their rules text are followed.
- Map types: 1v1 eco, 220, hybrid, unique, random, basic, with advantage, 2v1, 3v1, 2v2, FFA.

## Updating maps from Steam

- Collections: eco 3846523130, 220 3846523943, hybrid 3850092261 (hidden from the API — ask Ahmed), random 3474020136.
  Read them with the public Steam API (no key): `ISteamRemoteStorage/GetCollectionDetails/v1` and `GetPublishedFileDetails/v1`
  (POST). The workshop web pages often answer 429 to automated fetches.
- Files: `C:\Program Files (x86)\Steam\steamapps\workshop\content\232890\<id>\*.shmap` (a zip). `briefing` = the map's
  `briefing_text.dat` (4-byte length + text); thumb = its `map_preview_400.jpg` → 400×400 webp in `public/maps/thumbs`.
- Rules text "NO Economy Buildings, Houses" = 220; "NO tax or food buildings" + houses = hybrid.
- Ship it: change `src/data/catalogue.json` + `public/maps`, add an entry to `src/data/mapUpdates.ts`, deploy, then an admin
  clicks **Apply** in Admin → Maps (the online list is the source of truth; photos/rules/positions set there are kept).

## Style of the site

- Plain, short English: many players are not native speakers. Say what happens, not how it works inside.
- Dark lapis/sand look (`--lapis`, `--sand`, P1 blue `--p1`, P2 orange `--p2`, ban red `--ban`, site/random teal `--roll`).
- Keep it smooth on phones (map tiles are 2 per row under 560 px) and usable on stream (`#/stream/draft/<id>`, `#/stream/set/<code>`).

## Open work

See `docs/TODO.md`.

# SHC2 Arena

Map drafts, random sets, the map-rule randomizer and tournaments for **Stronghold Crusader 2**.
Made by PegaSuS22.

- **Draft maker** — ban/pick maps over private player links (P1 / P2 / watch / stream overlay), presets, timers, blind bans, random steps, series with loser-chooses, result reporting + confirmation.
- **Set maker** — the site draws a set by map type and limits (e.g. 4 eco + 3 220 + 2 unique, at most 2 maps with 10 min peace), plus a separate pool for the map-rule randomizer; short codes.
- **Map-rule randomizer** — map + peace time + gold/food/resources/weapons (+ trade rule, positions) inside a value budget; follows each map's own limits.
- **Tournaments** — Arena round robin (game points, ½ head-to-head tie-break, fewer losses, 220 playoff), round robin, single/double elimination, Swiss, groups + playoffs; P1/P2 from past results; host swap on ping veto; organizer result editing.
- **Admin** — maps (3 photos, file, Steam id, own randomizer limits), map types, presets, set rules, randomizer budget, rules page, past results, admins, all drafts, roll log.

## Run it

```
npm install
npm run dev        # test mode (data in the browser)
npx vitest run     # engine tests
```

Online mode: put `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.production`, run `supabase/schema.sql` in the Supabase SQL editor, and deploy the two functions in `supabase/functions` (`node scripts/build-functions.mjs` makes the single-file versions).

Every rule that must be fair (turn order, timers, random rolls, who may report or edit) runs on the server in `src/server/logic.ts` — the same code runs in the browser in test mode.

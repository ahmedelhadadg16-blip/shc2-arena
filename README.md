# SHC2 Arena

Map drafts, random sets, the map-rule randomizer and tournaments for **Stronghold Crusader 2**.
Made by PegaSuS22 · live at https://ahmedelhadadg16-blip.github.io/shc2-arena/

- **Draft maker** — ban/pick maps over private player links (P1 / P2 / watch / stream overlay), presets, timers, blind bans,
  random steps, series with loser-chooses, result reporting + confirmation. "Your turn" sound and desktop alert,
  click-then-confirm (no misclicks), timers on the server clock, "continue a draft" for players who closed the tab.
- **Set maker** — the site draws a set by map type and limits (e.g. 4 eco + 3 220 + 2 unique, at most 2 maps with 10 min peace),
  plus a separate pool for the map-rule randomizer; short codes; live reveal for stream.
- **Map-rule randomizer** — map + peace time + gold/food/resources/weapons (+ trade rule, positions) inside a value budget;
  follows each map's own limits.
- **Tournaments** — Arena round robin (game points, ½ head-to-head tie-break, fewer losses, 220 playoff), round robin,
  single/double elimination, Swiss, groups + playoffs; P1/P2 from past results; host swap on ping veto; organizer result editing.
- **Maps** — rules, up to 3 photos, download, Steam link, shareable link per map.
- **Admin** — maps, map types, presets, set rules, randomizer budget, rules page, past results, admins, all drafts, roll log.

## Run it

```
npm install
npm run dev        # test mode (data in the browser) — http://localhost:5173
npx vitest run     # tests
npm run build      # production build (online mode)
```

Pushing to `main` deploys the site (GitHub Actions → Pages). Server functions, database setup and the rules the site
must follow are explained in **[CLAUDE.md](CLAUDE.md)**; open work is in **[docs/TODO.md](docs/TODO.md)**.

Every rule that must be fair (turn order, timers, random rolls, who may report or edit) runs on the server in
`src/server/logic.ts` — the same code runs in the browser in test mode.

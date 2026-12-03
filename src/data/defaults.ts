// First-run content. Admins change all of this in the admin panel.
import type { Category, HistoryEntry, PlayerAlias, SetTemplate } from '../engine/types';
import { DEFAULT_PRESETS } from '../engine/draft';
import { DEFAULT_RR_CONFIG } from '../engine/randomizer';
import catalogue from './catalogue.json';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'eco', name: '1v1 Eco', short: 'Eco', color: '#7c9a4b', sort: 1 },
  { id: '220', name: '1v1 220', short: '220', color: '#c0573e', sort: 2 },
  { id: 'hybrid', name: '1v1 Hybrid', short: 'Hybrid', color: '#b58a3c', sort: 3 },
  { id: 'unique', name: '1v1 Unique', short: 'Unique', color: '#6b6fb0', sort: 4 },
  { id: 'random', name: '1v1 Random', short: 'Random', color: '#3f8f8a', sort: 5 },
  { id: 'basic', name: '1v1 Basic', short: 'Basic', color: '#8a8378', sort: 6 },
  { id: 'advantage', name: '1v1 with advantage', short: 'Advantage', color: '#9b5d8b', sort: 7 },
  { id: '2v1', name: '2v1', short: '2v1', color: '#5b7fa6', sort: 8 },
  { id: '3v1', name: '3v1', short: '3v1', color: '#4f6d8f', sort: 9 },
  { id: '2v2', name: '2v2', short: '2v2', color: '#3d5f7f', sort: 10 },
  { id: 'ffa', name: 'FFA', short: 'FFA', color: '#a0743a', sort: 11 },
  { id: 'unsorted', name: 'Not sorted yet', short: 'Unsorted', color: '#6d6a64', sort: 99 },
];

export const DEFAULT_TEMPLATES: SetTemplate[] = [
  {
    id: 'tour9', name: 'Tournament 9 (4 eco · 3 220 · 2 unique)',
    groups: [{ category: 'eco', count: 4 }, { category: '220', count: 3 }, { category: 'unique', count: 2 }],
    limits: [{ attr: 'pt', equals: 10, max: 2 }], onlyActive: true,
  },
  {
    id: 'draft8-rr8', name: 'Draft 8 + randomizer 8 (eco)',
    groups: [{ category: 'eco', count: 8 }], limits: [{ attr: 'pt', equals: 10, max: 3 }],
    rrGroups: [{ category: 'eco', count: 8 }], onlyActive: true,
  },
  { id: 'eco9', name: '9 eco maps', groups: [{ category: 'eco', count: 9 }], limits: [{ attr: 'pt', equals: 10, max: 3 }], onlyActive: true },
  { id: 'any12', name: '12 maps of any type', groups: [{ category: '*', count: 12 }], limits: [], onlyActive: true },
];

export const DEFAULT_HISTORY: HistoryEntry[] = [
  {
    tournamentId: 'winter-2025', name: 'Winter Championship 2025', date: '2025-04-10', official: true,
    placements: [
      { name: 'PegaSuS22', place: 1 }, { name: 'Letonetma', place: 2 }, { name: 'Hakerxus', place: 3 }, { name: 'Chezzi', place: 4 },
      { name: 'ILLYRIAN', place: 5 }, { name: 'AB', place: 6 }, { name: 'Lightning', place: 6 }, { name: 'Stalin', place: 6 },
      { name: 'Xeon', place: 9 }, { name: 'CasusObliquus', place: 9 }, { name: 'nsvsochi', place: 9 }, { name: 'Gioni', place: 9 },
    ],
  },
  {
    tournamentId: 'winter-2023', name: 'Winter Championship 2023', date: '2023-12-12', official: true,
    placements: [
      { name: 'Hawt', place: 1 }, { name: 'Letonetma', place: 2 }, { name: 'Hakerxus', place: 3 }, { name: 'PegaSuS22', place: 4 },
      { name: 'Chezzi', place: 5 }, { name: 'Falcon', place: 6 }, { name: 'Albercikk', place: 7 }, { name: 'Thunder', place: 8 },
    ],
  },
];

export const DEFAULT_PLAYERS: PlayerAlias[] = [
  { name: 'PegaSuS22', aliases: ['Ahmed', 'Ahmed/PegaSuS22'], steam: 'https://steamcommunity.com/profiles/76561199489952592/' },
  { name: 'ILLYRIAN', aliases: ['--ILLYRIAN--'] },
  { name: 'Hakerxus', aliases: ['Hakeruxs'] },
];

export const DEFAULT_SITE = {
  name: 'SHC2 Arena',
  tagline: 'Map drafts, randomizers and tournaments for Stronghold Crusader 2',
  discord: '',
  steamGroup: 'https://steamcommunity.com/chat/invite/d8meFu7z',
  youtube: 'https://www.youtube.com/@Letonetma',
};

export const DEFAULT_RULES = `# Tournament rules

These rules apply to every official SHC2 Arena tournament. A tournament page can add its own rules on top; a map's own rules (shown on its card) override the general settings below.

## Format
- Official format: **Arena round robin** — everyone plays everyone once, **Bo5**.
- Every **game** won is 1 point, a draw is ½ point. Series wins are not points.
- A series ends when one player passes 2½ points, or after 5 games (2½–2½ is possible).

## Ties in the table
1. The player who won the head-to-head series gets **+½** (only added when players are tied).
2. If their series was 2½–2½: the player who **lost fewer games** gets +½.
3. Still tied: a **Bo1 on a random 220 map** from the tournament's three. A draw → play the next 220 map, until someone wins.
4. Three or more players tied: the head-to-head series among them decide first, then the steps above.

## Player 1 and Player 2
- **Player 2** is the player who placed higher in the last official tournament both played.
- A player with no official tournament before is **Player 1**.
- If neither has played one (or they never played the same one), the site flips a coin.

## Map pool and draft
- The pool is **9 maps: 4 eco, 3 220 and 2 unique**, drawn by the site's randomizer live on stream when the tournament is announced.
- Draft order: P1 ban · P2 ban · P2 pick · P1 pick · P2 ban · P1 ban · P1 pick · P2 pick.
- The map left after the draft is **game 1**. Positions on it are random.
- After each game the **loser chooses** the next map from the drafted maps not played yet. The player who chose a map **cannot choose his position** on it — the other player does.
- After a draw the player who did not choose that map chooses the next one (after a drawn game 1 the site flips a coin).

## Hosting
- The host is agreed between the players. No agreement → the organizer names a host.
- A player may **veto** the host if the ping difference between the two players and the host is more than 40. Then the **host swap** system is used:
  - The draft is the same, but each player hosts the map the **other** player picked.
  - Instead of the leftover map, **Player 1 chooses one of the three 220 maps** (it may repeat a drafted map and ignores bans). Player 2 hosts it as game 1. Then the loser chooses as usual.

## Time limits
- At most 2 of the 9 maps have 10 minutes of peace; the rest have 5, 1 or 0.
- Only the **first long game** of a series may go on to **75 minutes after peace**. Every other game ends at **60 minutes after peace**.
- A game that reaches its limit is a **draw** (½–½). A game ends when a lord dies.

## Game settings
- "All on" allows every unit and building; "All off" disables the special ones.
- No tax rolling. No catapults against units unless the map allows them.
- Army limit 250 and building limit 100 unless the map says otherwise; add AI or watchers to fill empty slots.
- Removing or destroying markets outside the map is not allowed.
- The long trebuchet bug is allowed. The tower bug only during peace time; stone structures can't be built on units, but you may remove structures from under units.
- Not allowed during peace: assassin moves into enemy land, blocking neutral resources or taking more than half of them.
- Not allowed at any time: boosting army protection without special units, long shooters, free stone walls, and any bug listed by the admins.

## Reporting and proof
- After each game either player reports the result on the site; the other player confirms it.
- If a player disagrees, the series stops and the organizer decides.
- Keep a screenshot of every end screen. Important or disputed games should be watched or streamed.
- Admins have the final say. If you are not sure something is allowed, ask before the game.
`;

export const DEFAULT_CONTENT: Record<string, unknown> = {
  maps: catalogue,
  categories: DEFAULT_CATEGORIES,
  presets: DEFAULT_PRESETS,
  rrConfigs: [DEFAULT_RR_CONFIG],
  templates: DEFAULT_TEMPLATES,
  history: DEFAULT_HISTORY,
  players: DEFAULT_PLAYERS,
  rules: DEFAULT_RULES,
  site: DEFAULT_SITE,
};

// Shared types for SHC2 Arena. Pure data — used by the browser and the server function.

export type Side = 1 | 2;
export type Level = 'none' | 'vlow' | 'low' | 'med' | 'high' | 'vhigh';
export const LEVELS: Level[] = ['none', 'vlow', 'low', 'med', 'high', 'vhigh'];
export const LEVEL_NAMES: Record<Level, string> = {
  none: 'None', vlow: 'Very low', low: 'Low', med: 'Medium', high: 'High', vhigh: 'Very high',
};

export interface MapSettings {
  gold?: number | null;
  res?: Level | null;
  food?: Level | null;
  weap?: Level | null;
  pt?: number | null;
  notes?: string;
  source?: string;
}

export interface MapDef {
  id: string;
  name: string;
  edition?: string;
  workshopId?: string;
  category: string;          // category id, 'unsorted' until the admin classifies it
  players: string;           // '1v1', '2v2', 'FFA' ...
  thumb?: string;
  photos?: string[];         // up to 3 photos (first = main)
  file?: string;
  fileSize?: number;
  briefing?: string;         // the rules text written inside the map file
  rules?: string;            // extra rules written by an admin
  positions: string[];       // start position names, e.g. ['Top', 'Bottom']
  settings?: MapSettings | null;
  pt?: number | null;        // peace time in minutes (used by set rules)
  rr?: MapRanges;            // this map's own randomizer limits (from its rules text)
  active: boolean;
  current?: boolean;         // latest version from the Steam workshop
}

export type TradeRule = 'no_res_buy' | 'no_food_buy' | 'no_weap_buy' | 'all';
export const TRADE_NAMES: Record<TradeRule, string> = { no_res_buy: 'No resources buy', no_food_buy: 'No food buy', no_weap_buy: 'No weapons buy', all: 'All trade allowed' };
export interface MapRanges { gold?: [number, number]; goods?: [Level, Level]; pt?: number[]; trade?: TradeRule[] }

export interface Category { id: string; name: string; short?: string; color?: string; sort: number }

/* ---------------- Draft presets ---------------- */

// side 0 = the site (system), 3 = both players at once (blind)
export type StepSide = 0 | 1 | 2 | 3;
export type StepKind = 'ban' | 'pick';
export interface Step { side: StepSide; kind: StepKind; hidden?: boolean }

export type DeciderMode =
  | 'leftover'          // the map(s) left after all steps: the site picks one at random → game 1
  | 'map_rule'          // game 1 comes from the map-rule randomizer (its own pool)
  | 'none';             // no decider: games are only the picks

export interface Preset {
  id: string;
  name: string;
  description?: string;
  official?: boolean;
  bestOf: number;               // 1, 3, 5, 7
  steps: Step[];
  turnSeconds: number;          // 0 = no timer
  onTimeout: 'random' | 'wait';
  decider: DeciderMode;
  fillRandom: boolean;          // when more maps are needed, the site draws them from what is left
  loserChooses: boolean;        // after game 1 the loser chooses the next map from the drafted maps
  poolSize?: number;            // suggested pool size (help text only)
  rrConfigId?: string;          // map-rule randomizer settings used when decider = 'map_rule'
}

/* ---------------- Map-rule randomizer ---------------- */

export interface RandomizerConfig {
  id: string;
  name: string;
  pt: number[];                      // allowed peace times, e.g. [5, 10]
  gold: number[];                    // allowed gold values (real lobby values)
  food: Level[];
  res: Level[];
  weap: Level[];
  values: { res: number[]; food: number[]; weap: number[] }; // worth of each level (index = LEVELS order)
  minTotal: number;
  maxTotal: number;
  randomPositions: boolean;
  useMapRanges: boolean;             // follow each map's own limits when it has them
  trade: TradeRule[];                // trade rule options when the map has none ([] = no trade roll)
}

export interface RolledRules {
  mapId: string;
  pt: number;
  gold: number;
  food: Level;
  res: Level;
  weap: Level;
  total: number;
  trade?: TradeRule;
  positions?: { 1: string; 2: string };
  note?: string;
}

/* ---------------- Set maker ---------------- */

export interface SetGroup { category: string; count: number }
export interface SetLimit { attr: 'pt' | 'category' | 'players' | 'edition'; equals: string | number; max?: number; min?: number }
export interface SetTemplate {
  id: string;
  name: string;
  groups: SetGroup[];                 // e.g. 4 eco + 3 220 + 2 unique
  limits: SetLimit[];                 // e.g. at most 2 maps with pt = 10
  rrGroups?: SetGroup[];              // optional second pool for the map-rule randomizer
  rrLimits?: SetLimit[];
  exclude?: string[];
  onlyActive?: boolean;
}

export interface MapSet {
  code: string;
  name?: string;
  maps: string[];        // draft pool
  rrMaps?: string[];     // map-rule randomizer pool (separate)
  templateId?: string;
  createdAt: number;
  seed?: string;
}

/* ---------------- Draft + series ---------------- */

export interface DraftAction {
  step: number;
  side: Side | 0;
  kind: StepKind;
  mapId: string;
  auto?: 'timeout' | 'system';
  hidden?: boolean;
  at: number;
}

export type GameSource = 'decider' | 'map_rule' | 'pick' | 'extra' | 'host_swap_220' | 'loser' | 'replay';

export interface GameReport { by: Side; result: Side | 'draw'; at: number; capReached?: boolean }

export interface Game {
  n: number;
  mapId: string | null;
  source: GameSource;
  chooser: Side | 0;                 // who chose this map (0 = nobody / the site)
  pickedBy?: Side | 0;               // who drafted the map (for host swap)
  positionChooser: Side | 0;         // 0 = random
  positions?: { 1: string; 2: string };
  rules?: RolledRules;               // for map-rule randomizer games
  host?: Side | 0;
  report?: GameReport;
  result?: Side | 'draw';            // confirmed result
  disputed?: boolean;
  editedBy?: string;
}

export type DraftStatus = 'lobby' | 'drafting' | 'series' | 'done' | 'stopped';

export interface HostSettings { mode: 'agreed' | 'organizer' | 'swap'; host?: Side | 0; note?: string; swap220?: string[] }

export interface DraftState {
  id: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  title?: string;
  preset: Preset;
  names: { 1: string; 2: string };
  joined: { 1: boolean; 2: boolean };
  ready: { 1: boolean; 2: boolean };
  pool: string[];
  rrPool?: string[];
  rrConfig?: RandomizerConfig;
  setCode?: string;
  rrSetCode?: string;
  status: DraftStatus;
  stepIndex: number;
  pendingBoth?: { 1?: string; 2?: string };   // hidden simultaneous choices waiting for the other player
  turnStartedAt: number | null;
  actions: DraftAction[];
  games: Game[];
  host?: HostSettings;
  tournament?: { id: string; matchId: string };
  playAll?: boolean;          // every game of the series is played (tournament setting)
  stopReason?: string;
  log: { at: number; text: string }[];
}

/* ---------------- Tournaments ---------------- */

export type FormatId = 'single_elim' | 'double_elim' | 'round_robin' | 'swiss' | 'groups' | 'arena_rr';

export type TieBreak =
  | 'h2h_half'        // Ahmed's rule: +1/2 to the head-to-head series winner (only when tied)
  | 'h2h_table'       // mini table of head-to-head results among the tied players
  | 'fewer_losses'    // fewer games lost
  | 'game_diff'
  | 'games_won'
  | 'series_wins'
  | 'buchholz'
  | 'seed';

export interface Scoring {
  mode: 'per_game' | 'per_series';
  win: number; draw: number; loss: number;     // per game or per series
}

export interface Stage {
  id: string;
  name: string;
  format: FormatId;
  bestOf: number;
  finalBestOf?: number;
  presetId?: string;
  doubleRound?: boolean;       // round robin twice
  groupCount?: number;         // groups stage
  advance?: number;            // players advancing per group
  playoffFormat?: 'single_elim' | 'double_elim';
  swissRounds?: number;
  thirdPlace?: boolean;
  grandFinalReset?: boolean;
  playAllGames?: boolean;      // every game of a series is played (each game counts)
  scoring: Scoring;
  tiebreaks: TieBreak[];
}

export interface Entrant { id: string; name: string; profileId?: string; seed?: number; dropped?: boolean; steam?: string }

export interface MatchRef { match: string; take: 'winner' | 'loser' }

export interface Match {
  id: string;
  stage: string;
  bracket?: 'W' | 'L' | 'GF' | 'GF2' | '3rd' | 'RR' | 'SW' | 'PO';
  group?: number;
  round: number;
  order: number;
  a?: string | null;           // entrant ids; a = P1 side, b = P2 side once sides are set
  b?: string | null;
  srcA?: MatchRef;
  srcB?: MatchRef;
  bestOf: number;
  draftId?: string;
  games: { mapId?: string; result: Side | 'draw' }[];
  scoreA: number;
  scoreB: number;
  winner?: 'a' | 'b' | 'draw' | null;
  status: 'waiting' | 'ready' | 'live' | 'done' | 'bye';
  sidesSet?: boolean;
  sideReason?: string;
  host?: HostSettings;
  deadline?: string;
  forfeit?: 'a' | 'b';
  note?: string;
  editedBy?: string;
}

export interface Tournament {
  id: string;
  name: string;
  official: boolean;
  ownerId?: string;
  ownerName?: string;
  status: 'setup' | 'registration' | 'running' | 'finished';
  createdAt: number;
  startsAt?: string;
  description?: string;
  rules?: string;
  setCode?: string;
  pool: string[];
  rrPool?: string[];         // map-rule randomizer pool
  rr220?: string[];         // 220 maps used for host swap game 1 and the tie-break playoff
  presetId?: string;
  entrants: Entrant[];
  stages: Stage[];
  matches: Match[];
  placements?: { entrantId: string; place: number }[];
  registrationOpen?: boolean;
  log: { at: number; text: string; by?: string }[];
  deleted?: boolean;
  version?: number;
}

export interface HistoryEntry { tournamentId: string; name: string; date: string; official: boolean; placements: { name: string; place: number }[] }
export interface PlayerAlias { name: string; aliases: string[]; steam?: string }

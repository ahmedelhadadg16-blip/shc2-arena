// Map-rule randomizer: one map + peace time + starting gold/food/resources/weapons + positions,
// with the total starting value kept inside a min/max budget.
import { LEVELS, type Level, type MapDef, type RandomizerConfig, type RolledRules, type TradeRule } from './types';
import { pick, shuffle, type Rng } from './rng';

// Market BUY value of each starting-goods level (SHC2 game files: game_settings.lua × rules.xml prices)
export const MARKET_VALUES = {
  res: [0, 500, 560, 1440, 3840, 7900],
  food: [0, 60, 170, 430, 1560, 3900],
  weap: [0, 80, 160, 600, 1480, 3680],
};

// Gold values the SHC2 lobby really offers (all advantage tables) — 2000 does not exist
export const LOBBY_GOLD = [0, 50, 75, 100, 125, 150, 180, 250, 320, 375, 500, 625, 750, 1000, 1250, 1500, 2500, 3750, 5000, 6250, 7500];
export const PEACE_OPTIONS = [0, 1, 5, 10, 15, 20, 30];

export const DEFAULT_RR_CONFIG: RandomizerConfig = {
  id: 'rr-default',
  name: 'Tournament randomizer',
  pt: [5, 10],
  gold: [500, 625, 750, 1000, 1250, 1500, 2500],
  food: ['none', 'vlow', 'low', 'med', 'high'],
  res: ['none', 'vlow', 'low', 'med', 'high', 'vhigh'],
  weap: ['none', 'vlow', 'low', 'med', 'high', 'vhigh'],
  values: MARKET_VALUES,
  minTotal: 1500,
  maxTotal: 9000,
  randomPositions: true,
  useMapRanges: true,
  trade: [],
};

const li = (l: Level) => LEVELS.indexOf(l);

export function valueOf(cfg: RandomizerConfig, r: { gold: number; food: Level; res: Level; weap: Level }): number {
  return r.gold + (cfg.values.food[li(r.food)] ?? 0) + (cfg.values.res[li(r.res)] ?? 0) + (cfg.values.weap[li(r.weap)] ?? 0);
}

export interface Combo { gold: number; food: Level; res: Level; weap: Level; total: number }

export function validCombos(cfg: RandomizerConfig): Combo[] {
  const out: Combo[] = [];
  for (const gold of cfg.gold) for (const food of cfg.food) for (const res of cfg.res) for (const weap of cfg.weap) {
    const total = valueOf(cfg, { gold, food, res, weap });
    if (total >= cfg.minTotal && total <= cfg.maxTotal) out.push({ gold, food, res, weap, total });
  }
  return out;
}

/** How often each option shows up when rolling (for the admin preview). */
export function distribution(cfg: RandomizerConfig) {
  const all = cfg.gold.length * cfg.food.length * cfg.res.length * cfg.weap.length;
  const v = validCombos(cfg);
  const count = <K extends keyof Combo>(k: K, vals: Combo[K][]) =>
    vals.map((x) => ({ value: x, pct: v.length ? (100 * v.filter((c) => c[k] === x).length) / v.length : 0 }));
  return {
    all, valid: v.length, validPct: all ? (100 * v.length) / all : 0,
    gold: count('gold', cfg.gold), food: count('food', cfg.food), res: count('res', cfg.res), weap: count('weap', cfg.weap),
    min: v.length ? Math.min(...v.map((c) => c.total)) : 0,
    max: v.length ? Math.max(...v.map((c) => c.total)) : 0,
  };
}

/** The config narrowed to one map's own limits (gold range, goods range, peace options, trade). */
export function configForMap(cfg: RandomizerConfig, map: MapDef): { cfg: RandomizerConfig; trade: TradeRule[]; note?: string } {
  const r = cfg.useMapRanges ? map.rr : undefined;
  if (!r) return { cfg, trade: cfg.trade };
  const out = { ...cfg };
  if (r.gold) {
    const inside = (g: number) => g >= r.gold![0] && g <= r.gold![1];
    out.gold = cfg.gold.filter(inside);
    if (!out.gold.length) out.gold = LOBBY_GOLD.filter(inside);
  }
  if (r.goods) {
    const lo = li(r.goods[0]), hi = li(r.goods[1]);
    const cut = (ls: Level[]) => { const x = ls.filter((l) => li(l) >= lo && li(l) <= hi); return x.length ? x : LEVELS.filter((l) => li(l) >= lo && li(l) <= hi); };
    out.food = cut(cfg.food); out.res = cut(cfg.res); out.weap = cut(cfg.weap);
  }
  if (r.pt?.length) { const both = cfg.pt.filter((p) => r.pt!.includes(p)); out.pt = both.length ? both : r.pt; }
  return { cfg: out, trade: r.trade?.length ? r.trade : cfg.trade, note: 'Follows this map\u2019s own limits' };
}

export function rollRules(rng: Rng, cfg: RandomizerConfig, pool: MapDef[], exclude: string[] = []): RolledRules {
  const maps = pool.filter((m) => !exclude.includes(m.id));
  if (!maps.length) throw new Error('The randomizer pool has no maps left');
  const map = pick(rng, maps);
  const fm = configForMap(cfg, map);
  let combos = validCombos(fm.cfg);
  let note = fm.note;
  if (!combos.length) {
    // the map's own limits and the value budget don't overlap: keep the map limits, drop the budget
    combos = validCombos({ ...fm.cfg, minTotal: 0, maxTotal: Number.MAX_SAFE_INTEGER });
    note = 'This map\u2019s limits are outside the value budget — budget ignored for this map';
  }
  if (!combos.length) throw new Error('No setting combination fits — check the randomizer settings');
  const c = pick(rng, combos);
  const pt = pick(rng, fm.cfg.pt.length ? fm.cfg.pt : [10]);
  const out: RolledRules = { mapId: map.id, pt, gold: c.gold, food: c.food, res: c.res, weap: c.weap, total: c.total };
  if (fm.trade.length) out.trade = pick(rng, fm.trade);
  if (note) out.note = note;
  if (cfg.randomPositions) out.positions = randomPositions(rng, map);
  return out;
}

export function randomPositions(rng: Rng, map?: MapDef | null): { 1: string; 2: string } {
  const pos = map?.positions?.length && map.positions.length >= 2 ? map.positions : ['Position 1', 'Position 2'];
  const [a, b] = shuffle(rng, pos);
  return { 1: a, 2: b };
}

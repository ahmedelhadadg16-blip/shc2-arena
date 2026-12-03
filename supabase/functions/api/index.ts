// GENERATED from entry.ts by scripts/build-functions.mjs — do not edit by hand
// @ts-nocheck

// supabase/functions/api/entry.ts
import { createClient } from "npm:@supabase/supabase-js@2";

// src/engine/rng.ts
function makeSeed() {
  const a = new Uint32Array(4);
  globalThis.crypto.getRandomValues(a);
  return Array.from(a, (x) => x.toString(36)).join("");
}
function hashSeed(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = h << 13 | h >>> 19;
  }
  return h >>> 0;
}
function rngFrom(seed = makeSeed()) {
  let a = hashSeed(seed);
  return () => {
    a |= 0;
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function pick(rng, arr) {
  if (!arr.length) throw new Error("Nothing left to choose from");
  return arr[Math.floor(rng() * arr.length)];
}
function shuffle(rng, arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
var ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function shortCode(len = 6, rng = rngFrom()) {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHA[Math.floor(rng() * ALPHA.length)];
  return s;
}
function uid(prefix = "") {
  return prefix + makeSeed().slice(0, 12);
}

// src/engine/types.ts
var LEVELS = ["none", "vlow", "low", "med", "high", "vhigh"];

// src/engine/randomizer.ts
var MARKET_VALUES = {
  res: [0, 500, 560, 1440, 3840, 7900],
  food: [0, 60, 170, 430, 1560, 3900],
  weap: [0, 80, 160, 600, 1480, 3680]
};
var LOBBY_GOLD = [0, 50, 75, 100, 125, 150, 180, 250, 320, 375, 500, 625, 750, 1e3, 1250, 1500, 2500, 3750, 5e3, 6250, 7500];
var DEFAULT_RR_CONFIG = {
  id: "rr-default",
  name: "Tournament randomizer",
  pt: [5, 10],
  gold: [500, 625, 750, 1e3, 1250, 1500, 2500],
  food: ["none", "vlow", "low", "med", "high"],
  res: ["none", "vlow", "low", "med", "high", "vhigh"],
  weap: ["none", "vlow", "low", "med", "high", "vhigh"],
  values: MARKET_VALUES,
  minTotal: 1500,
  maxTotal: 9e3,
  randomPositions: true,
  useMapRanges: true,
  trade: []
};
var li = (l) => LEVELS.indexOf(l);
function valueOf(cfg, r) {
  return r.gold + (cfg.values.food[li(r.food)] ?? 0) + (cfg.values.res[li(r.res)] ?? 0) + (cfg.values.weap[li(r.weap)] ?? 0);
}
function validCombos(cfg) {
  const out = [];
  for (const gold of cfg.gold) for (const food of cfg.food) for (const res of cfg.res) for (const weap of cfg.weap) {
    const total = valueOf(cfg, { gold, food, res, weap });
    if (total >= cfg.minTotal && total <= cfg.maxTotal) out.push({ gold, food, res, weap, total });
  }
  return out;
}
function configForMap(cfg, map) {
  const r = cfg.useMapRanges ? map.rr : void 0;
  if (!r) return { cfg, trade: cfg.trade };
  const out = { ...cfg };
  if (r.gold) {
    const inside = (g) => g >= r.gold[0] && g <= r.gold[1];
    out.gold = cfg.gold.filter(inside);
    if (!out.gold.length) out.gold = LOBBY_GOLD.filter(inside);
  }
  if (r.goods) {
    const lo = li(r.goods[0]), hi = li(r.goods[1]);
    const cut = (ls) => {
      const x = ls.filter((l) => li(l) >= lo && li(l) <= hi);
      return x.length ? x : LEVELS.filter((l) => li(l) >= lo && li(l) <= hi);
    };
    out.food = cut(cfg.food);
    out.res = cut(cfg.res);
    out.weap = cut(cfg.weap);
  }
  if (r.pt?.length) {
    const both = cfg.pt.filter((p) => r.pt.includes(p));
    out.pt = both.length ? both : r.pt;
  }
  return { cfg: out, trade: r.trade?.length ? r.trade : cfg.trade, note: "Follows this map\u2019s own limits" };
}
function rollRules(rng, cfg, pool, exclude = []) {
  const maps = pool.filter((m) => !exclude.includes(m.id));
  if (!maps.length) throw new Error("The randomizer pool has no maps left");
  const map = pick(rng, maps);
  const fm = configForMap(cfg, map);
  let combos = validCombos(fm.cfg);
  let note = fm.note;
  if (!combos.length) {
    combos = validCombos({ ...fm.cfg, minTotal: 0, maxTotal: Number.MAX_SAFE_INTEGER });
    note = "This map\u2019s limits are outside the value budget \u2014 budget ignored for this map";
  }
  if (!combos.length) throw new Error("No setting combination fits \u2014 check the randomizer settings");
  const c = pick(rng, combos);
  const pt = pick(rng, fm.cfg.pt.length ? fm.cfg.pt : [10]);
  const out = { mapId: map.id, pt, gold: c.gold, food: c.food, res: c.res, weap: c.weap, total: c.total };
  if (fm.trade.length) out.trade = pick(rng, fm.trade);
  if (note) out.note = note;
  if (cfg.randomPositions) out.positions = randomPositions(rng, map);
  return out;
}
function randomPositions(rng, map) {
  const pos = map?.positions?.length && map.positions.length >= 2 ? map.positions : ["Position 1", "Position 2"];
  const [a, b] = shuffle(rng, pos);
  return { 1: a, 2: b };
}

// src/engine/draft.ts
var DraftError = class extends Error {
};
var fail = (msg) => {
  throw new DraftError(msg);
};
var other = (s) => s === 1 ? 2 : 1;
var clone = (x) => JSON.parse(JSON.stringify(x));
var P1B = { side: 1, kind: "ban" };
var P2B = { side: 2, kind: "ban" };
var P1P = { side: 1, kind: "pick" };
var P2P = { side: 2, kind: "pick" };
var DEFAULT_PRESETS = [
  {
    id: "arena-bo5",
    name: "Arena Bo5",
    official: true,
    bestOf: 5,
    description: "2 bans + 2 picks each. The map left is game 1; if more than one is left the site draws one. Then the loser chooses.",
    steps: [P1B, P2B, P2P, P1P, P2B, P1B, P1P, P2P],
    turnSeconds: 90,
    onTimeout: "random",
    decider: "leftover",
    fillRandom: true,
    loserChooses: true,
    poolSize: 9
  },
  {
    id: "arena-bo5-rr",
    name: "Arena Bo5 + map-rule randomizer",
    official: true,
    bestOf: 5,
    description: "Same 8 steps on an 8-map pool; game 1 comes from the map-rule randomizer and its own pool.",
    steps: [P1B, P2B, P2P, P1P, P2B, P1B, P1P, P2P],
    turnSeconds: 90,
    onTimeout: "random",
    decider: "map_rule",
    fillRandom: true,
    loserChooses: true,
    poolSize: 8,
    rrConfigId: "rr-default"
  },
  {
    id: "arena-bo3",
    name: "Arena Bo3",
    official: true,
    bestOf: 3,
    description: "1 pick each after 2 bans each; the site draws game 1 from what is left.",
    steps: [P1B, P2B, P2P, P1P, P2B, P1B],
    turnSeconds: 90,
    onTimeout: "random",
    decider: "leftover",
    fillRandom: true,
    loserChooses: true,
    poolSize: 7
  },
  {
    id: "arena-bo1",
    name: "Bo1 ban-out",
    official: true,
    bestOf: 1,
    description: "Players ban in turns until one map is left.",
    steps: [P1B, P2B, P1B, P2B, P1B, P2B],
    turnSeconds: 60,
    onTimeout: "random",
    decider: "leftover",
    fillRandom: true,
    loserChooses: false,
    poolSize: 7
  },
  {
    id: "blind-bo5",
    name: "Blind bans Bo5",
    official: false,
    bestOf: 5,
    description: "Both players ban at the same time (hidden), then 2 picks each, then the site draws game 1.",
    steps: [{ side: 3, kind: "ban", hidden: true }, { side: 3, kind: "ban", hidden: true }, P1P, P2P, P2P, P1P],
    turnSeconds: 60,
    onTimeout: "random",
    decider: "leftover",
    fillRandom: true,
    loserChooses: true,
    poolSize: 11
  }
];
function validatePreset(p) {
  const errs = [];
  if (![1, 3, 5, 7, 9].includes(p.bestOf)) errs.push("Best of must be 1, 3, 5, 7 or 9.");
  if (!p.steps.length && p.decider !== "map_rule") errs.push("Add at least one step.");
  p.steps.forEach((s, i) => {
    if (s.side === 3 && s.kind === "pick") errs.push(`Step ${i + 1}: "both at once" only works for bans.`);
    if (s.hidden && s.kind === "pick") errs.push(`Step ${i + 1}: hidden steps only work for bans.`);
  });
  return errs;
}
function poolNeeds(p) {
  let picks = 0, bans = 0;
  for (const s of p.steps) {
    const n = s.side === 3 ? 2 : 1;
    if (s.kind === "pick") picks += n;
    else bans += n;
  }
  const deciderFromPool = p.decider === "leftover" ? 1 : 0;
  return { min: picks + bans + deciderFromPool, picks, bans };
}
function requiredPool(p) {
  const n = poolNeeds(p);
  const fromDecider = p.decider === "leftover" ? 1 : 0;
  const gamesFromPool = p.fillRandom ? Math.max(n.picks + fromDecider, p.bestOf - (p.decider === "map_rule" ? 1 : 0)) : n.picks + fromDecider;
  return n.bans + gamesFromPool;
}
function createDraft(o, now) {
  const errs = validatePreset(o.preset);
  if (errs.length) fail(errs[0]);
  if (new Set(o.pool).size !== o.pool.length) fail("The pool has the same map twice.");
  const required = requiredPool(o.preset);
  if (o.pool.length < required) fail(`This preset needs at least ${required} maps in the pool for Bo${o.preset.bestOf} (it has ${o.pool.length}).`);
  if (o.preset.decider === "map_rule" && !(o.rrPool && o.rrPool.length)) fail("This preset uses the map-rule randomizer \u2014 add its pool (second set code).");
  return {
    id: uid("d"),
    version: 1,
    createdAt: now,
    updatedAt: now,
    title: o.title,
    preset: clone(o.preset),
    names: { 1: o.names[1] || "Player 1", 2: o.names[2] || "Player 2" },
    joined: { 1: false, 2: false },
    ready: { 1: false, 2: false },
    pool: o.pool.slice(),
    rrPool: o.rrPool?.slice(),
    rrConfig: o.rrConfig ? clone(o.rrConfig) : void 0,
    setCode: o.setCode,
    rrSetCode: o.rrSetCode,
    status: "lobby",
    stepIndex: 0,
    turnStartedAt: null,
    actions: [],
    games: [],
    host: o.host ?? { mode: "agreed" },
    tournament: o.tournament,
    log: [{ at: now, text: "Draft created" }]
  };
}
var touch = (s, now, text) => {
  s.version++;
  s.updatedAt = now;
  if (text) s.log.push({ at: now, text });
};
function join(st, side, now, name) {
  const s = clone(st);
  if (name && name.trim() && s.status === "lobby") s.names[side] = name.trim().slice(0, 32);
  if (!s.joined[side]) {
    s.joined[side] = true;
    touch(s, now, `${s.names[side]} joined`);
  }
  return s;
}
function setReady(st, side, ready, now, rng, maps) {
  if (st.status !== "lobby") fail("The draft has already started.");
  const s = clone(st);
  s.joined[side] = true;
  s.ready[side] = ready;
  touch(s, now, `${s.names[side]} is ${ready ? "ready" : "not ready"}`);
  if (s.ready[1] && s.ready[2]) {
    s.status = "drafting";
    s.stepIndex = 0;
    s.turnStartedAt = now;
    s.log.push({ at: now, text: "Draft started" });
    runSystem(s, now, rng, maps);
  }
  return s;
}
function currentStep(s) {
  return s.status === "drafting" ? s.preset.steps[s.stepIndex] ?? null : null;
}
function removed(s) {
  return new Set(s.actions.map((a) => a.mapId));
}
function remaining(s) {
  const r = removed(s);
  for (const g of s.games) if (g.mapId) r.add(g.mapId);
  return s.pool.filter((m) => !r.has(m));
}
function waitingFor(s) {
  const st = currentStep(s);
  if (!st) return [];
  if (st.side === 0) return [];
  if (st.side === 3) return [1, 2].filter((x) => !s.pendingBoth?.[x]);
  return [st.side];
}
function hiddenRunEnd(steps, i) {
  let j = i;
  while (j + 1 < steps.length && steps[j + 1].hidden) j++;
  return j;
}
function isRevealed(s, a) {
  if (!a.hidden) return true;
  if (s.status !== "drafting") return true;
  return s.stepIndex > hiddenRunEnd(s.preset.steps, a.step);
}
function act(st, side, mapId, now, rng, maps, auto) {
  const step = currentStep(st);
  if (!step) fail("No draft step is waiting.");
  if (!waitingFor(st).includes(side)) fail(`It is not ${st.names[side]}'s turn.`);
  if (!st.pool.includes(mapId)) fail("That map is not in this pool.");
  const s = clone(st);
  const r = removed(s);
  if (r.has(mapId)) {
    const hit = s.actions.filter((a) => a.mapId === mapId);
    const okDup = step.kind === "ban" && step.hidden && hit.every((a) => a.hidden && a.side !== side && !isRevealed(s, a));
    if (!okDup) fail("That map is already banned or picked.");
  }
  if (step.side === 3) {
    s.pendingBoth = { ...s.pendingBoth ?? {}, [side]: mapId };
    touch(s, now, auto ? `${s.names[side]} ran out of time \u2014 the site chose for them` : void 0);
    if (s.pendingBoth[1] && s.pendingBoth[2]) {
      for (const x of [1, 2]) {
        s.actions.push({ step: s.stepIndex, side: x, kind: step.kind, mapId: s.pendingBoth[x], hidden: step.hidden, at: now, auto });
      }
      s.pendingBoth = void 0;
      advance(s, now, rng, maps);
    }
    return s;
  }
  s.actions.push({ step: s.stepIndex, side, kind: step.kind, mapId, hidden: step.hidden, at: now, auto });
  touch(s, now, auto ? `${s.names[side]} ran out of time \u2014 the site chose for them` : void 0);
  advance(s, now, rng, maps);
  return s;
}
function advance(s, now, rng, maps) {
  s.stepIndex++;
  s.turnStartedAt = now;
  runSystem(s, now, rng, maps);
}
function runSystem(s, now, rng, maps) {
  while (s.status === "drafting") {
    const st = s.preset.steps[s.stepIndex];
    if (!st) {
      finishDraft(s, now, rng, maps);
      return;
    }
    if (st.side !== 0) return;
    const left = remaining(s);
    if (!left.length) {
      s.stepIndex++;
      continue;
    }
    const m = pick(rng, left);
    s.actions.push({ step: s.stepIndex, side: 0, kind: st.kind, mapId: m, auto: "system", at: now });
    s.log.push({ at: now, text: `The site ${st.kind === "ban" ? "banned" : "picked"} ${maps(m)?.name ?? m} at random` });
    s.stepIndex++;
    s.turnStartedAt = now;
  }
}
function timeout(st, now, rng, maps, graceMs = 1500) {
  const step = currentStep(st);
  if (!step || !st.preset.turnSeconds || st.preset.onTimeout !== "random" || st.turnStartedAt == null) fail("Nothing to time out.");
  if (now < st.turnStartedAt + st.preset.turnSeconds * 1e3 + graceMs) fail("There is still time left.");
  let s = st;
  for (const side of waitingFor(st)) {
    const left = remaining(s).filter((m) => !(s.pendingBoth && Object.values(s.pendingBoth).includes(m)));
    if (!left.length) break;
    s = act(s, side, pick(rng, left), now, rng, maps, "timeout");
  }
  return s;
}
function picksOf(s) {
  return s.actions.filter((a) => a.kind === "pick");
}
function finishDraft(s, now, rng, maps) {
  s.status = "series";
  s.turnStartedAt = null;
  const p = s.preset;
  const games = [];
  let left = remaining(s);
  const swap = s.host?.mode === "swap" && (s.host.swap220?.length ?? 0) > 0;
  if (swap) {
    games.push({ n: 1, mapId: null, source: "host_swap_220", chooser: 1, pickedBy: 0, positionChooser: 2, host: 2 });
    s.log.push({ at: now, text: `Host swap: ${s.names[1]} chooses one of the 220 maps for game 1, ${s.names[2]} hosts it` });
  } else if (p.decider === "leftover") {
    if (left.length) {
      const m = pick(rng, left);
      left = left.filter((x) => x !== m);
      games.push({ n: 1, mapId: m, source: "decider", chooser: 0, pickedBy: 0, positionChooser: 0, positions: randomPositions(rng, maps(m)) });
      s.log.push({ at: now, text: left.length + 1 > 1 ? `The site drew ${maps(m)?.name ?? m} from the ${left.length + 1} maps left \u2014 game 1` : `${maps(m)?.name ?? m} is the map left \u2014 game 1` });
    }
  } else if (p.decider === "map_rule" && s.rrConfig && s.rrPool?.length) {
    const pool = s.rrPool.map((id) => maps(id)).filter(Boolean);
    const r = rollRules(rng, s.rrConfig, pool);
    games.push({ n: 1, mapId: r.mapId, source: "map_rule", chooser: 0, pickedBy: 0, positionChooser: 0, rules: r, positions: r.positions });
    s.log.push({ at: now, text: `Map-rule randomizer rolled ${maps(r.mapId)?.name ?? r.mapId} for game 1` });
  }
  const have = games.length + picksOf(s).length;
  if (p.fillRandom && have < p.bestOf) {
    for (let i = have; i < p.bestOf && left.length; i++) {
      const m = pick(rng, left);
      left = left.filter((x) => x !== m);
      s.actions.push({ step: -1, side: 0, kind: "pick", mapId: m, auto: "system", at: now });
      s.log.push({ at: now, text: `Not enough picks for Bo${p.bestOf}: the site added ${maps(m)?.name ?? m}` });
    }
  }
  if (!games.length) {
    const dm = draftedMaps(s);
    if (dm.length) {
      const m = pick(rng, dm);
      games.push({ n: 1, mapId: m, source: "pick", chooser: 0, pickedBy: pickedBy(s, m), positionChooser: 0, positions: randomPositions(rng, maps(m)) });
    }
  }
  if (!swap) for (const g of games) g.host = s.host?.host ?? 0;
  s.games = games;
  s.log.push({ at: now, text: "Draft finished \u2014 the series starts" });
}
function draftedMaps(s) {
  return s.actions.filter((a) => a.kind === "pick").map((a) => a.mapId);
}
function pickedBy(s, mapId) {
  const a = s.actions.find((x) => x.kind === "pick" && x.mapId === mapId);
  return a?.side ?? 0;
}
function unplayedDrafted(s) {
  const played = new Set(s.games.filter((g) => g.source !== "host_swap_220").map((g) => g.mapId).filter(Boolean));
  return draftedMaps(s).filter((m) => !played.has(m));
}
function score(s) {
  const sc = { 1: 0, 2: 0, draws: 0 };
  for (const g of s.games) {
    if (g.result === "draw") {
      sc[1] += 0.5;
      sc[2] += 0.5;
      sc.draws++;
    } else if (g.result) sc[g.result] += 1;
  }
  return sc;
}
function seriesOver(s, playAll = false) {
  const done = s.games.filter((g) => g.result).length;
  if (done >= s.preset.bestOf) return true;
  if (playAll) return false;
  const sc = score(s);
  const half = s.preset.bestOf / 2;
  return sc[1] > half || sc[2] > half;
}
function seriesWinner(s) {
  if (!seriesOver(s)) return null;
  const sc = score(s);
  return sc[1] === sc[2] ? "draw" : sc[1] > sc[2] ? 1 : 2;
}
function currentGame(s) {
  return s.games.find((g) => !g.result) ?? null;
}
function chooseMap(st, side, mapId, now, maps) {
  if (st.status !== "series") fail("The series is not running.");
  const s = clone(st);
  const g = currentGame(s);
  if (!g || g.mapId) fail("There is no map to choose now.");
  if (g.chooser !== side) fail(`${s.names[g.chooser] ?? "The other player"} chooses this map.`);
  if (g.source === "host_swap_220") {
    if (!s.host?.swap220?.includes(mapId)) fail("Choose one of the 220 maps.");
  } else if (g.source === "replay") {
    if (!draftedMaps(s).includes(mapId)) fail("Choose one of the drafted maps.");
  } else if (!unplayedDrafted(s).includes(mapId)) fail("Choose one of the drafted maps that has not been played.");
  g.mapId = mapId;
  if (g.source !== "host_swap_220") g.pickedBy = pickedBy(s, mapId);
  if (s.host?.mode === "swap" && g.source !== "host_swap_220") g.host = g.pickedBy ? other(g.pickedBy) : other(side);
  touch(s, now, `${s.names[side]} chose ${maps(mapId)?.name ?? mapId} for game ${g.n}`);
  return s;
}
function choosePosition(st, side, position, now, maps) {
  const s = clone(st);
  const g = currentGame(s);
  if (!g || !g.mapId) fail("Choose the map first.");
  if (g.positions) fail("Positions are already set.");
  if (g.positionChooser !== side) fail("The other player chooses the position on this map.");
  const all = maps(g.mapId)?.positions?.length ? maps(g.mapId).positions : ["Position 1", "Position 2"];
  if (!all.includes(position)) fail("Unknown position.");
  const rest = all.filter((p) => p !== position);
  g.positions = side === 1 ? { 1: position, 2: rest[0] } : { 1: rest[0], 2: position };
  touch(s, now, `${s.names[side]} takes ${position} on game ${g.n}`);
  return s;
}
function report(st, side, result, now, capReached = false) {
  if (st.status !== "series") fail("The series is not running.");
  if (result !== 1 && result !== 2 && result !== "draw") fail("Unknown result.");
  const s = clone(st);
  const g = currentGame(s);
  if (!g || !g.mapId) fail("There is no game to report.");
  if (g.report && !g.disputed) fail("This game is already reported \u2014 waiting for the other player.");
  g.report = { by: side, result, at: now, capReached };
  g.disputed = false;
  const txt = result === "draw" ? "a draw" : `${s.names[result]} won`;
  touch(s, now, `${s.names[side]} reported game ${g.n}: ${txt}`);
  return s;
}
function confirm(st, side, agree, now, rng, maps, playAll = false) {
  if (st.status !== "series") fail("The series is not running.");
  const s = clone(st);
  const g = currentGame(s);
  if (!g?.report) fail("Nothing to confirm.");
  if (g.report.by === side) fail("The other player has to confirm your report.");
  if (!agree) {
    g.disputed = true;
    s.status = "stopped";
    s.stopReason = `${s.names[side]} disagreed with the result of game ${g.n}`;
    touch(s, now, s.stopReason);
    return s;
  }
  g.result = g.report.result;
  touch(s, now, `Game ${g.n} confirmed`);
  nextGame(s, now, rng, maps, playAll);
  return s;
}
function setResult(st, gameIndex, result, by, now, rng, maps, playAll = false) {
  const s = clone(st);
  const g = s.games[gameIndex];
  if (!g) fail("No such game.");
  if (result === null) {
    s.games = s.games.slice(0, gameIndex + 1);
    delete g.result;
    delete g.report;
    g.disputed = false;
    s.status = "series";
    touch(s, now, `${by} cleared the result of game ${g.n}`);
    return s;
  }
  g.result = result;
  g.report = { by: 1, result, at: now };
  g.disputed = false;
  g.editedBy = by;
  s.games = s.games.slice(0, gameIndex + 1);
  s.status = "series";
  s.stopReason = void 0;
  touch(s, now, `${by} set game ${g.n}: ${result === "draw" ? "draw" : s.names[result] + " won"}`);
  nextGame(s, now, rng, maps, playAll);
  return s;
}
function nextGame(s, now, rng, maps, playAll) {
  if (seriesOver(s, playAll)) {
    s.status = "done";
    const w = seriesWinner(s);
    const sc = score(s);
    s.log.push({ at: now, text: w === "draw" || w === null ? `Series ends ${sc[1]}\u2013${sc[2]}` : `${s.names[w]} wins the series ${sc[1]}\u2013${sc[2]}` });
    return;
  }
  const last = s.games[s.games.length - 1];
  let chooser;
  if (last.result === "draw") chooser = last.chooser ? other(last.chooser) : rng() < 0.5 ? 1 : 2;
  else chooser = other(last.result);
  const n = s.games.length + 1;
  const pool = unplayedDrafted(s);
  if (!pool.length) {
    s.games.push({ n, mapId: null, source: "replay", chooser, positionChooser: other(chooser) });
    return;
  }
  const g = { n, mapId: null, source: "loser", chooser, positionChooser: other(chooser) };
  if (!s.preset.loserChooses) {
    g.mapId = pick(rng, pool);
    g.chooser = 0;
    g.positionChooser = 0;
    g.positions = randomPositions(rng, maps(g.mapId));
  } else if (pool.length === 1) {
    g.mapId = pool[0];
  }
  if (g.mapId) {
    g.pickedBy = pickedBy(s, g.mapId);
    g.host = s.host?.mode === "swap" ? g.pickedBy ? other(g.pickedBy) : other(chooser) : s.host?.host ?? 0;
  }
  s.games.push(g);
}
function publicView(s, viewer) {
  const v = clone(s);
  v.actions = v.actions.map((a) => isRevealed(s, a) || a.side === viewer ? a : { ...a, mapId: "?" });
  if (s.pendingBoth) {
    const pb = {};
    for (const x of [1, 2]) if (s.pendingBoth[x]) pb[x] = x === viewer ? s.pendingBoth[x] : "?";
    v.pendingBoth = pb;
  }
  return v;
}

// src/engine/tournament.ts
var TIEBREAK_NAMES = {
  h2h_half: "+\xBD to the head-to-head winner",
  h2h_table: "Head-to-head results among tied players",
  fewer_losses: "Fewer games lost",
  game_diff: "Game difference",
  games_won: "More games won",
  series_wins: "More series won",
  buchholz: "Opponents\u2019 points (Buchholz)",
  seed: "Better seed"
};
function defaultStage(format, id = "s1") {
  const base = {
    id,
    name: "Main stage",
    format,
    bestOf: 5,
    presetId: "arena-bo5",
    scoring: { mode: "per_game", win: 1, draw: 0.5, loss: 0 },
    tiebreaks: ["h2h_half", "fewer_losses"]
  };
  if (format === "round_robin") return { ...base, scoring: { mode: "per_series", win: 3, draw: 1, loss: 0 }, tiebreaks: ["h2h_table", "game_diff", "games_won"] };
  if (format === "swiss") return { ...base, swissRounds: 5, scoring: { mode: "per_series", win: 1, draw: 0.5, loss: 0 }, tiebreaks: ["buchholz", "game_diff", "h2h_table"] };
  if (format === "groups") return { ...base, name: "Groups", groupCount: 2, advance: 2, playoffFormat: "single_elim", scoring: { mode: "per_game", win: 1, draw: 0.5, loss: 0 } };
  if (format === "single_elim" || format === "double_elim") return { ...base, name: "Bracket", thirdPlace: false, grandFinalReset: true, tiebreaks: [] };
  return base;
}
function matchResult(m) {
  if (m.winner === "a") return { winnerId: m.a ?? null, loserId: m.b ?? null };
  if (m.winner === "b") return { winnerId: m.b ?? null, loserId: m.a ?? null };
  return { winnerId: null, loserId: null };
}
function resolve(t) {
  const byId = new Map(t.matches.map((m) => [m.id, m]));
  let changed = true, guard = 0;
  while (changed && guard++ < 200) {
    changed = false;
    for (const m of t.matches) {
      if (m.status === "done" || m.forfeit) continue;
      for (const k of ["A", "B"]) {
        const src = k === "A" ? m.srcA : m.srcB;
        const key = k === "A" ? "a" : "b";
        if (!src || m[key] !== void 0) continue;
        const sm = byId.get(src.match);
        if (!sm || sm.status !== "done" && sm.status !== "bye") continue;
        const r = matchResult(sm);
        m[key] = src.take === "winner" ? r.winnerId : r.loserId;
        changed = true;
      }
      if (m.bracket === "GF2") continue;
      const known = (m.srcA ? m.a !== void 0 : true) && (m.srcB ? m.b !== void 0 : true);
      if (!known) continue;
      if (m.status === "waiting" || m.status === "bye") {
        if (m.a && m.b) {
          m.status = "ready";
          changed = true;
        } else if (m.status !== "bye") {
          m.status = "bye";
          m.winner = m.a ? "a" : m.b ? "b" : null;
          changed = true;
        }
      }
    }
    const gf = t.matches.find((m) => m.bracket === "GF"), gf2 = t.matches.find((m) => m.bracket === "GF2");
    if (gf && gf2 && gf.status === "done" && gf2.status === "waiting") {
      const lbChamp = gf.srcB ? matchResult(byId.get(gf.srcB.match)).winnerId : null;
      if (lbChamp && matchResult(gf).winnerId === lbChamp) {
        gf2.a = gf.a;
        gf2.b = gf.b;
        gf2.sidesSet = gf.sidesSet;
        gf2.sideReason = gf.sideReason;
        gf2.status = "ready";
        changed = true;
      } else {
        gf2.status = "bye";
        gf2.winner = null;
        gf2.note = "Not needed \u2014 the upper-bracket player won";
        changed = true;
      }
    }
  }
  return t;
}
function resetDownstream(t, matchId) {
  const warn = [];
  for (const m of t.matches) {
    for (const k of ["A", "B"]) {
      const src = k === "A" ? m.srcA : m.srcB;
      if (src?.match !== matchId) continue;
      const played = m.status === "done" || m.status === "live" || !!m.draftId || m.games.length > 0;
      if (played) {
        warn.push(m.id);
        continue;
      }
      if (k === "A") m.a = void 0;
      else m.b = void 0;
      m.status = "waiting";
      m.winner = null;
      m.sidesSet = false;
      m.sideReason = void 0;
      warn.push(...resetDownstream(t, m.id).filter((x) => x !== m.id));
    }
  }
  return warn;
}
function applyGames(m, games, bestOf, playAll = false, elimination = false) {
  m.games = games;
  let a = 0, b = 0;
  for (const g of games) {
    if (g.result === "draw") {
      a += 0.5;
      b += 0.5;
    } else if (g.result === 1) a++;
    else if (g.result === 2) b++;
  }
  m.scoreA = a;
  m.scoreB = b;
  const half = bestOf / 2;
  const over = games.length >= bestOf || !playAll && (a > half || b > half);
  if (over) {
    if (a === b && elimination) {
      m.winner = null;
      m.status = "live";
      m.note = "Level after all games \u2014 play a tie-break game on a random 220 map";
    } else {
      m.winner = a === b ? "draw" : a > b ? "a" : "b";
      m.status = "done";
    }
  } else {
    m.winner = null;
    m.status = games.length ? "live" : m.status === "live" ? "ready" : m.status;
  }
  return m;
}
function standings(t, stage, onlyIds, group) {
  const ms = t.matches.filter((m) => m.stage === stage.id && m.bracket !== "PO" && (group === void 0 || m.group === group));
  const ids = onlyIds ?? Array.from(new Set(ms.flatMap((m) => [m.a, m.b]).filter(Boolean)));
  const name = (id) => t.entrants.find((e) => e.id === id)?.name ?? id;
  const rows = new Map(ids.map((id) => [id, { id, name: name(id), played: 0, sW: 0, sD: 0, sL: 0, gW: 0, gD: 0, gL: 0, points: 0, bonus: 0, buchholz: 0, notes: [], place: 0 }]));
  const sc = stage.scoring;
  for (const m of ms) {
    if (m.status === "bye" && (m.a || m.b) && stage.format === "swiss") {
      const r = rows.get(m.a ?? m.b);
      if (r) {
        r.sW++;
        r.played++;
        r.points += sc.mode === "per_series" ? sc.win : sc.win * Math.ceil(m.bestOf / 2);
      }
      continue;
    }
    if (m.status !== "done" || !m.a || !m.b) continue;
    const A = rows.get(m.a), B = rows.get(m.b);
    if (!A || !B) continue;
    A.played++;
    B.played++;
    for (const g of m.games) {
      if (g.result === "draw") {
        A.gD++;
        B.gD++;
      } else if (g.result === 1) {
        A.gW++;
        B.gL++;
      } else if (g.result === 2) {
        B.gW++;
        A.gL++;
      }
    }
    if (m.winner === "a") {
      A.sW++;
      B.sL++;
    } else if (m.winner === "b") {
      B.sW++;
      A.sL++;
    } else {
      A.sD++;
      B.sD++;
    }
  }
  for (const r of rows.values()) {
    r.points = sc.mode === "per_game" ? r.gW * sc.win + r.gD * sc.draw + r.gL * sc.loss : r.sW * sc.win + r.sD * sc.draw + r.sL * sc.loss;
  }
  for (const r of rows.values()) {
    r.buchholz = ms.filter((m) => m.status === "done" && (m.a === r.id || m.b === r.id)).reduce((s, m) => s + (rows.get(m.a === r.id ? m.b : m.a)?.points ?? 0), 0);
  }
  const all = Array.from(rows.values());
  const seedOf = (id) => t.entrants.find((e) => e.id === id)?.seed ?? 999;
  const h2h = (x, y) => ms.filter((m) => m.status === "done" && (m.a === x && m.b === y || m.a === y && m.b === x));
  const seriesWinsAmong = (id, group2) => group2.reduce((s, o) => s + (o === id ? 0 : h2h(id, o).filter((m) => m.a === id && m.winner === "a" || m.b === id && m.winner === "b").length), 0);
  const h2hPointsAmong = (id, group2) => group2.reduce((s, o) => s + (o === id ? 0 : h2h(id, o).reduce((p, m) => p + (m.a === id && m.winner === "a" || m.b === id && m.winner === "b" ? sc.mode === "per_series" ? sc.win : 1 : m.winner === "draw" ? sc.mode === "per_series" ? sc.draw : 0.5 : 0), 0)), 0);
  const key = (tb, r, group2) => {
    switch (tb) {
      case "h2h_half":
        return 0.5 * seriesWinsAmong(r.id, group2);
      case "h2h_table":
        return h2hPointsAmong(r.id, group2);
      case "fewer_losses":
        return -r.gL;
      case "game_diff":
        return r.gW - r.gL;
      case "games_won":
        return r.gW;
      case "series_wins":
        return r.sW;
      case "buchholz":
        return r.buchholz;
      case "seed":
        return -seedOf(r.id);
    }
  };
  let tieId = 0;
  const rank = (group2, chain) => {
    if (group2.length <= 1 || !chain.length) {
      if (group2.length > 1) {
        const id = ++tieId;
        group2.forEach((r) => {
          r.tiedForPlayoff = true;
          r.tieGroup = id;
        });
      }
      return group2;
    }
    const [tb, ...rest] = chain;
    const ids2 = group2.map((r) => r.id);
    const k = new Map(group2.map((r) => [r.id, key(tb, r, ids2)]));
    const sorted = group2.slice().sort((x, y) => k.get(y.id) - k.get(x.id));
    const out = [];
    for (let i = 0; i < sorted.length; ) {
      let j = i;
      while (j + 1 < sorted.length && k.get(sorted[j + 1].id) === k.get(sorted[i].id)) j++;
      const sub = sorted.slice(i, j + 1);
      if (sub.length < group2.length) {
        if (tb === "h2h_half") for (const r of sub) {
          const b = k.get(r.id);
          if (b) {
            r.bonus += b;
            r.notes.push(`+${b === 0.5 ? "\xBD" : b} head-to-head`);
          }
        }
        else if (sub.length === 1 && sorted.length > 1) sub[0].notes.push(TIEBREAK_NAMES[tb]);
      }
      out.push(...sub.length > 1 ? rank(sub, sub.length < group2.length && tb.startsWith("h2h") ? chain : rest) : sub);
      i = j + 1;
    }
    return out;
  };
  const byPts = all.sort((x, y) => y.points - x.points);
  const result = [];
  for (let i = 0; i < byPts.length; ) {
    let j = i;
    while (j + 1 < byPts.length && byPts[j + 1].points === byPts[i].points) j++;
    result.push(...rank(byPts.slice(i, j + 1), stage.tiebreaks));
    i = j + 1;
  }
  const setPlaces = () => result.forEach((r, i) => {
    r.place = i > 0 && r.tiedForPlayoff && result[i - 1].tieGroup === r.tieGroup ? result[i - 1].place : i + 1;
  });
  setPlaces();
  const po = t.matches.filter((m) => m.stage === stage.id && m.bracket === "PO" && m.status === "done");
  for (const m of po) {
    const w = matchResult(m).winnerId, l = matchResult(m).loserId;
    const iw = result.findIndex((r) => r.id === w), il = result.findIndex((r) => r.id === l);
    if (iw < 0 || il < 0 || !result[iw].tieGroup || result[iw].tieGroup !== result[il].tieGroup) continue;
    if (iw > il) {
      const [rw] = result.splice(iw, 1);
      result.splice(il, 0, rw);
    }
    const g = result[Math.min(iw, il)].tieGroup;
    const played = po.filter((x) => [x.a, x.b].every((id) => result.find((r) => r.id === id)?.tieGroup === g));
    const members = result.filter((r) => r.tieGroup === g);
    if (played.length >= members.length * (members.length - 1) / 2) for (const r of members) r.tiedForPlayoff = false;
    setPlaces();
    result.find((r) => r.id === w)?.notes.push("won the tie-break playoff");
  }
  return result;
}
function assignSides(aName, bName, history, rng, aliases = []) {
  const canon = /* @__PURE__ */ new Map();
  for (const p of aliases) for (const n of [p.name, ...p.aliases]) canon.set(n.trim().toLowerCase(), p.name.trim().toLowerCase());
  const norm = (s) => canon.get(s.trim().toLowerCase()) ?? s.trim().toLowerCase();
  const sorted = history.filter((h) => h.official).slice().sort((x, y) => (y.date || "").localeCompare(x.date || ""));
  const placeIn = (h, n) => h.placements.find((p) => norm(p.name) === norm(n))?.place;
  for (const h of sorted) {
    const pa = placeIn(h, aName), pb = placeIn(h, bName);
    if (pa !== void 0 && pb !== void 0 && pa !== pb) {
      return pa < pb ? { p1: "b", reason: `${aName} placed higher (#${pa} vs #${pb}) in ${h.name} \u2192 ${aName} is P2` } : { p1: "a", reason: `${bName} placed higher (#${pb} vs #${pa}) in ${h.name} \u2192 ${bName} is P2` };
    }
  }
  const hasA = sorted.some((h) => placeIn(h, aName) !== void 0), hasB = sorted.some((h) => placeIn(h, bName) !== void 0);
  if (hasA && !hasB) return { p1: "b", reason: `${bName} has no tournament before \u2192 ${bName} is P1` };
  if (hasB && !hasA) return { p1: "a", reason: `${aName} has no tournament before \u2192 ${aName} is P1` };
  const p1 = rng() < 0.5 ? "a" : "b";
  return { p1, reason: `No shared tournament \u2014 the site flipped a coin: ${p1 === "a" ? aName : bName} is P1` };
}
function setSides(t, history, rng, aliases = []) {
  const name = (id) => t.entrants.find((e) => e.id === id)?.name ?? id;
  for (const m of t.matches) {
    if (m.sidesSet || m.status !== "ready" || !m.a || !m.b) continue;
    const r = assignSides(name(m.a), name(m.b), history, rng, aliases);
    if (r.p1 === "b") [m.a, m.b] = [m.b, m.a];
    m.sidesSet = true;
    m.sideReason = r.reason;
  }
  return t;
}
function elimPlacements(t, stage) {
  const ms = t.matches.filter((m) => m.stage === stage.id);
  const out = [];
  const add = (id, place2) => {
    if (id && !out.some((o) => o.id === id)) out.push({ id, place: place2 });
  };
  const gf2 = ms.find((m) => m.bracket === "GF2" && m.status === "done");
  const gf = ms.find((m) => m.bracket === "GF");
  const final = gf2 ?? gf ?? ms.filter((m) => m.bracket === "W").sort((a, b) => b.round - a.round)[0];
  if (!final || final.status !== "done") return out;
  add(matchResult(final).winnerId, 1);
  add(matchResult(final).loserId, 2);
  const third = ms.find((m) => m.bracket === "3rd" && m.status === "done");
  if (third) {
    add(matchResult(third).winnerId, 3);
    add(matchResult(third).loserId, 4);
  }
  const lost = ms.filter((m) => m.status === "done" && m.bracket !== "GF2").map((m) => ({ id: matchResult(m).loserId, bracket: m.bracket, round: m.round })).filter((x) => x.id && !out.some((o) => o.id === x.id));
  const finalOut = /* @__PURE__ */ new Map();
  for (const x of lost) {
    if (stage.format === "double_elim" && x.bracket === "W") continue;
    const v = x.bracket === "L" ? 100 + x.round : x.round;
    finalOut.set(x.id, Math.max(finalOut.get(x.id) ?? 0, v));
  }
  const rest = Array.from(finalOut.entries()).sort((a, b) => b[1] - a[1]);
  let place = out.length + 1;
  for (let i = 0; i < rest.length; ) {
    let j = i;
    while (j + 1 < rest.length && rest[j + 1][1] === rest[i][1]) j++;
    for (let k = i; k <= j; k++) add(rest[k][0], place);
    place += j - i + 1;
    i = j + 1;
  }
  return out;
}

// src/engine/setmaker.ts
function attr(m, a) {
  if (a === "pt") return m.pt ?? m.settings?.pt;
  if (a === "category") return m.category;
  if (a === "players") return m.players;
  return m.edition;
}
function matches(m, l) {
  const v = attr(m, l.attr);
  return v !== void 0 && v !== null && String(v) === String(l.equals);
}
function limitsOk(chosen, limits, final) {
  for (const l of limits) {
    const n = chosen.filter((m) => matches(m, l)).length;
    if (l.max !== void 0 && n > l.max) return false;
    if (final && l.min !== void 0 && n < l.min) return false;
  }
  return true;
}
function drawPool(rng, maps, groups, limits, exclude) {
  const slots = [];
  for (const g of groups) for (let i = 0; i < g.count; i++) slots.push(g.category);
  const byCat = /* @__PURE__ */ new Map();
  for (const g of groups) {
    const list = maps.filter((m) => (g.category === "*" || m.category === g.category) && !exclude.has(m.id));
    byCat.set(g.category, shuffle(rng, list));
    if (list.length < g.count) throw new Error(`Not enough maps of type "${g.category}" (need ${g.count}, have ${list.length})`);
  }
  for (let t = 0; t < 4e3; t++) {
    const pick2 = [];
    const usedR = /* @__PURE__ */ new Set();
    for (const g of groups) {
      const list = shuffle(rng, byCat.get(g.category).filter((m) => !usedR.has(m.id))).slice(0, g.count);
      list.forEach((m) => usedR.add(m.id));
      pick2.push(...list);
    }
    if (pick2.length === slots.length && limitsOk(pick2, limits, true)) return shuffle(rng, pick2);
  }
  const chosen = [];
  const used = /* @__PURE__ */ new Set();
  let tries = 0;
  const go = (i) => {
    if (++tries > 2e5) return false;
    if (i === slots.length) return limitsOk(chosen, limits, true);
    for (const m of byCat.get(slots[i])) {
      if (used.has(m.id)) continue;
      const prevSame = i > 0 && slots[i - 1] === slots[i] ? chosen[i - 1] : null;
      if (prevSame) {
        const list = byCat.get(slots[i]);
        if (list.indexOf(m) < list.indexOf(prevSame)) continue;
      }
      chosen.push(m);
      used.add(m.id);
      if (limitsOk(chosen, limits, false) && go(i + 1)) return true;
      chosen.pop();
      used.delete(m.id);
    }
    return false;
  };
  if (!go(0)) throw new Error("No set fits these rules \u2014 loosen a limit or add maps");
  return shuffle(rng, chosen);
}
function drawSet(rng, maps, t) {
  const usable = maps.filter((m) => (t.onlyActive === false || m.active) && !(t.exclude ?? []).includes(m.id));
  const first = drawPool(rng, usable, t.groups, t.limits, /* @__PURE__ */ new Set());
  const res = { maps: first.map((m) => m.id) };
  if (t.rrGroups?.length) {
    const second = drawPool(rng, usable, t.rrGroups, t.rrLimits ?? [], new Set(res.maps));
    res.rrMaps = second.map((m) => m.id);
  }
  return res;
}

// src/server/logic.ts
var ApiError = class extends Error {
  code;
  constructor(msg, code = 400) {
    super(msg);
    this.code = code;
  }
};
var deny = (msg = "You are not allowed to do that.") => {
  throw new ApiError(msg, 403);
};
var isAdmin = (u) => !!u && (u.role === "admin" || u.role === "head");
async function mapsOf(store2) {
  const list = await store2.getContent("maps") ?? [];
  const byId = new Map(list.map((m) => [m.id, m]));
  return { list, look: (id) => byId.get(id) };
}
function sideFromToken(sec, token) {
  if (!token) return 0;
  if (token === sec[1]) return 1;
  if (token === sec[2]) return 2;
  return 0;
}
async function tournamentRole(store2, s, user) {
  if (!s.tournament) return { t: null, organizer: isAdmin(user), side: 0 };
  const t = await store2.getTournament(s.tournament.id);
  if (!t) return { t: null, organizer: isAdmin(user), side: 0 };
  const organizer = isAdmin(user) || !!user && t.ownerId === user.id;
  const m = t.matches.find((x) => x.id === s.tournament.matchId);
  if (!m || m.draftId !== s.id) return { t: null, organizer: isAdmin(user), side: 0 };
  let side = 0;
  if (user && m) {
    const ea = t.entrants.find((e) => e.id === m.a), eb = t.entrants.find((e) => e.id === m.b);
    if (ea?.profileId === user.id) side = 1;
    else if (eb?.profileId === user.id) side = 2;
  }
  return { t, organizer, side };
}
async function syncTournament(store2, s) {
  if (!s.tournament) return;
  const t = await store2.getTournament(s.tournament.id);
  if (!t) return;
  const m = t.matches.find((x) => x.id === s.tournament.matchId);
  if (!m || m.draftId !== s.id) return;
  const stage = t.stages.find((x) => x.id === m.stage);
  const games = s.games.filter((g) => g.result).map((g) => ({ mapId: g.mapId ?? void 0, result: g.result }));
  if (m.editedBy && m.status === "done") return;
  applyGames(m, games, m.bestOf, stage?.playAllGames, stage?.format.includes("elim") || m.bracket === "PO");
  if (s.status === "stopped") m.note = `Stopped: ${s.stopReason ?? "result disputed"} \u2014 organizer must decide`;
  resolve(t);
  const history = await store2.getContent("history") ?? [];
  setSides(t, history, rngFrom(), await store2.getContent("players") ?? []);
  await finishIfDone(store2, t);
  t.version = (t.version ?? 0) + 1;
  await store2.putTournament(t);
  await store2.notify("t:" + t.id);
}
async function finishIfDone(store2, t) {
  if (t.status !== "running" || !t.matches.length) return;
  const open = t.matches.some((m) => m.status === "ready" || m.status === "live" || m.status === "waiting" && m.bracket !== "GF2");
  if (open) return;
  const last = t.stages[t.stages.length - 1];
  const stageMatches = t.matches.filter((m) => m.stage === last.id);
  if (!stageMatches.length) return;
  if (last.format === "swiss" && Math.max(...stageMatches.map((m) => m.round)) < (last.swissRounds ?? 5)) return;
  if (last.format === "groups") return;
  let places;
  if (last.format === "single_elim" || last.format === "double_elim") places = elimPlacements(t, last);
  else {
    const rows = standings(t, last);
    if (rows.some((r) => r.tiedForPlayoff)) return;
    places = rows.map((r) => ({ id: r.id, place: r.place }));
  }
  t.placements = places.map((p) => ({ entrantId: p.id, place: p.place }));
  t.status = "finished";
  t.log.push({ at: Date.now(), text: "Tournament finished" });
  if (t.official) {
    const h = await store2.getContent("history") ?? [];
    const entry = { tournamentId: t.id, name: t.name, date: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), official: true, placements: places.map((p) => ({ name: t.entrants.find((e) => e.id === p.id)?.name ?? p.id, place: p.place })) };
    await store2.setContent("history", [...h.filter((x) => x.tournamentId !== t.id), entry]);
  }
}
async function handle(store2, req, user, now = Date.now()) {
  const rng = rngFrom(makeSeed());
  const draftOp = async (fn, allowOrganizer = false) => {
    const { look } = await mapsOf(store2);
    let next = null;
    let side = 0;
    for (let attempt = 0; ; attempt++) {
      const row = await store2.getDraft(req.id);
      if (!row) throw new ApiError("Draft not found.", 404);
      side = sideFromToken(row.secrets, req.token);
      const role = await tournamentRole(store2, row.state, user);
      if (!side && role.side) side = role.side;
      if (!side && !(allowOrganizer && role.organizer)) deny("Open your own player link to do this.");
      next = fn(row.state, side, { organizer: role.organizer, look });
      try {
        await store2.putDraft(next, null, row.state.version);
        break;
      } catch (e) {
        if (attempt < 4 && /changed the draft/.test(e.message)) continue;
        throw e;
      }
    }
    await store2.notify("d:" + next.id);
    if (next.tournament) await syncTournament(store2, next);
    return publicView(next, side);
  };
  switch (req.op) {
    /* ---------- content (maps, presets, rules …) ---------- */
    case "content.get":
      return store2.getContent(req.key);
    case "content.seed": {
      if (!isAdmin(user)) deny("Only admins can do this.");
      const done = [];
      for (const [k, v] of Object.entries(req.values)) {
        if (await store2.getContent(k) == null) {
          await store2.setContent(k, v);
          done.push(k);
        }
      }
      if (done.length) await store2.notify("content");
      return { seeded: done };
    }
    case "content.set": {
      if (!isAdmin(user)) deny("Only admins can change this.");
      await store2.setContent(req.key, req.value);
      await store2.notify("content");
      return { ok: true };
    }
    /* ---------- sets + randomizer ---------- */
    case "set.roll": {
      const { list } = await mapsOf(store2);
      const tpl = req.template;
      const seed = makeSeed();
      const r = drawSet(rngFrom(seed), list, tpl);
      const set = { code: shortCode(6), name: tpl.name, maps: r.maps, rrMaps: r.rrMaps, templateId: tpl.id, createdAt: now, seed };
      await store2.putSet(set);
      await store2.addRoll("set", { code: set.code, template: tpl.name, maps: set.maps, rrMaps: set.rrMaps }, user?.name);
      return set;
    }
    case "set.save": {
      const maps = req.maps.filter(Boolean);
      if (!maps.length) throw new ApiError("Add at least one map.");
      const set = { code: shortCode(6), name: req.name, maps, rrMaps: req.rrMaps, createdAt: now };
      await store2.putSet(set);
      return set;
    }
    case "set.get": {
      const s = await store2.getSet(String(req.code).trim().toUpperCase());
      if (!s) throw new ApiError("No set with that code.", 404);
      return s;
    }
    case "rules.roll": {
      const { look } = await mapsOf(store2);
      const cfg = req.config ?? DEFAULT_RR_CONFIG;
      const pool = req.pool.map(look).filter(Boolean);
      const r = rollRules(rng, cfg, pool, req.exclude ?? []);
      await store2.addRoll("rules", { ...r, label: req.label }, user?.name);
      return r;
    }
    case "coin.flip": {
      const names = req.names;
      const p1 = rng() < 0.5 ? 0 : 1;
      const res = { p1: names[p1], p2: names[1 - p1] };
      await store2.addRoll("coin", res, user?.name);
      return res;
    }
    /* ---------- drafts ---------- */
    case "draft.create": {
      const { tournament: _ignored, ...opts } = req.opts ?? {};
      void _ignored;
      const s = createDraft(opts, now);
      const secrets = { 1: makeSeed().slice(0, 18), 2: makeSeed().slice(0, 18) };
      await store2.putDraft(s, secrets, null);
      return { id: s.id, tokens: secrets };
    }
    case "draft.get": {
      const row = await store2.getDraft(req.id);
      if (!row) throw new ApiError("Draft not found.", 404);
      let side = sideFromToken(row.secrets, req.token);
      const role = await tournamentRole(store2, row.state, user);
      if (!side && role.side) side = role.side;
      return { state: publicView(row.state, side), side, organizer: role.organizer };
    }
    case "draft.myLinks": {
      const row = await store2.getDraft(req.id);
      if (!row) throw new ApiError("Draft not found.", 404);
      const role = await tournamentRole(store2, row.state, user);
      if (role.organizer) return row.secrets;
      if (role.side) return { [role.side]: row.secrets[role.side] };
      deny();
      return null;
    }
    case "draft.join":
      return draftOp((s, side) => join(s, side, now, req.name));
    case "draft.ready":
      return draftOp((s, side, c) => setReady(s, side, !!req.ready, now, rng, c.look));
    case "draft.act":
      return draftOp((s, side, c) => act(s, side, req.mapId, now, rng, c.look));
    case "draft.chooseMap":
      return draftOp((s, side, c) => chooseMap(s, side, req.mapId, now, c.look));
    case "draft.position":
      return draftOp((s, side, c) => choosePosition(s, side, req.position, now, c.look));
    case "draft.report":
      return draftOp((s, side) => report(s, side, req.result, now, !!req.cap));
    case "draft.confirm":
      return draftOp((s, side, c) => confirm(s, side, !!req.agree, now, rng, c.look, !!s.playAll));
    case "draft.timeout": {
      const row = await store2.getDraft(req.id);
      if (!row) throw new ApiError("Draft not found.", 404);
      const { look } = await mapsOf(store2);
      const next = timeout(row.state, now, rng, look);
      await store2.putDraft(next, null, row.state.version);
      await store2.notify("d:" + next.id);
      return publicView(next, 0);
    }
    case "draft.setResult":
      return draftOp((s, _side, c) => {
        if (!c.organizer) deny("Only the tournament organizer or an admin can edit results.");
        return setResult(s, req.gameIndex, req.result, user?.name ?? "organizer", now, rng, c.look, !!s.playAll);
      }, true);
    case "draft.list": {
      if (!isAdmin(user)) deny("Only admins can see all drafts.");
      return store2.listDrafts(req.limit ?? 200);
    }
    /* ---------- tournaments ---------- */
    case "tournament.list":
      return (await store2.listTournaments()).filter((t) => !t.deleted).map((t) => ({
        id: t.id,
        name: t.name,
        official: t.official,
        status: t.status,
        createdAt: t.createdAt,
        startsAt: t.startsAt,
        ownerName: t.ownerName,
        entrants: t.entrants.length,
        format: t.stages[0]?.format
      }));
    case "tournament.get": {
      const t = await store2.getTournament(req.id);
      if (!t) throw new ApiError("Tournament not found.", 404);
      return t;
    }
    case "tournament.create": {
      if (!user) deny("Log in to create a tournament.");
      const t = {
        id: uid("t"),
        name: String(req.name || "New tournament").slice(0, 80),
        official: !!req.official && isAdmin(user),
        ownerId: user.id,
        ownerName: user.name,
        status: "setup",
        createdAt: now,
        pool: [],
        entrants: [],
        stages: [defaultStage("arena_rr")],
        matches: [],
        registrationOpen: false,
        log: [{ at: now, text: "Created", by: user.name }]
      };
      await store2.putTournament(t);
      return t;
    }
    case "tournament.save": {
      const old = await store2.getTournament(req.t.id);
      if (!old) throw new ApiError("Tournament not found.", 404);
      if (!(isAdmin(user) || old.ownerId === user?.id)) deny("Only the organizer or an admin can change this tournament.");
      const t = req.t;
      if ((t.version ?? 0) !== (old.version ?? 0)) throw new ApiError("This tournament changed while you were editing (a result came in). Reload the page and try again.", 409);
      t.version = (old.version ?? 0) + 1;
      t.ownerId = old.ownerId;
      t.ownerName = old.ownerName;
      if (!isAdmin(user)) t.official = old.official;
      const warn = [];
      for (const m of t.matches) {
        const o = old.matches.find((x) => x.id === m.id);
        if (!o) continue;
        if (o.draftId && m.editedBy === o.editedBy) Object.assign(m, { games: o.games, scoreA: o.scoreA, scoreB: o.scoreB, winner: o.winner, status: o.status, draftId: o.draftId, note: o.note });
        const changed = o.status === "done" && (o.winner !== m.winner || m.status !== "done");
        if (changed) warn.push(...resetDownstream(t, m.id));
      }
      if (warn.length) t.log.push({ at: now, text: `Result changed \u2014 check matches already played after it: ${warn.join(", ")}`, by: user?.name });
      resolve(t);
      setSides(t, await store2.getContent("history") ?? [], rng, await store2.getContent("players") ?? []);
      await finishIfDone(store2, t);
      await store2.putTournament(t);
      await store2.notify("t:" + t.id);
      return t;
    }
    case "tournament.delete": {
      const old = await store2.getTournament(req.id);
      if (!old) return { ok: true };
      if (!(isAdmin(user) || old.ownerId === user?.id)) deny();
      await store2.putTournament({ ...old, deleted: true, log: [...old.log, { at: now, text: "Deleted", by: user?.name }] });
      return { ok: true };
    }
    case "tournament.register": {
      if (!user) deny("Log in to register.");
      const t = await store2.getTournament(req.id);
      if (!t) throw new ApiError("Tournament not found.", 404);
      if (!t.registrationOpen || t.status === "running" || t.status === "finished") deny("Registration is closed.");
      if (t.entrants.some((e) => e.profileId === user.id)) return t;
      t.entrants.push({ id: uid("e"), name: user.name, profileId: user.id, seed: t.entrants.length + 1 });
      t.log.push({ at: now, text: `${user.name} registered`, by: user.name });
      t.version = (t.version ?? 0) + 1;
      await store2.putTournament(t);
      await store2.notify("t:" + t.id);
      return t;
    }
    case "tournament.veto": {
      const t = await store2.getTournament(req.id);
      if (!t) throw new ApiError("Tournament not found.", 404);
      const m = t.matches.find((x) => x.id === req.matchId);
      if (!m) throw new ApiError("Match not found.", 404);
      const mine = [m.a, m.b].some((id) => t.entrants.find((e) => e.id === id)?.profileId === user?.id);
      if (!mine && !(isAdmin(user) || t.ownerId === user?.id)) deny();
      if (m.draftId) deny("The draft already started \u2014 ask the organizer.");
      m.host = { mode: "swap", swap220: t.rr220 ?? [], note: `Ping veto by ${user?.name ?? "organizer"}` };
      t.log.push({ at: now, text: `Host swap for ${m.id} (ping veto)`, by: user?.name });
      t.version = (t.version ?? 0) + 1;
      await store2.putTournament(t);
      await store2.notify("t:" + t.id);
      return t;
    }
    case "tournament.startMatch": {
      const t = await store2.getTournament(req.id);
      if (!t) throw new ApiError("Tournament not found.", 404);
      const m = t.matches.find((x) => x.id === req.matchId);
      if (!m || m.status !== "ready" || !m.a || !m.b) throw new ApiError("This match is not ready.");
      const organizer = isAdmin(user) || t.ownerId === user?.id;
      const mine = [m.a, m.b].map((id) => t.entrants.find((e) => e.id === id)?.profileId).includes(user?.id);
      if (!organizer && !mine) deny("Only the two players or the organizer can start this match.");
      const stage = t.stages.find((s) => s.id === m.stage);
      const presets = await store2.getContent("presets") ?? DEFAULT_PRESETS;
      let preset = presets.find((p) => p.id === (stage.presetId ?? t.presetId)) ?? DEFAULT_PRESETS[0];
      preset = { ...preset, bestOf: m.bestOf };
      if (!m.draftId) {
        const name = (id) => t.entrants.find((e) => e.id === id).name;
        const rrCfgs = await store2.getContent("rrConfigs") ?? [DEFAULT_RR_CONFIG];
        const s = createDraft({
          preset,
          names: { 1: name(m.a), 2: name(m.b) },
          pool: t.pool,
          rrPool: t.rrPool,
          rrConfig: rrCfgs.find((c) => c.id === preset.rrConfigId) ?? rrCfgs[0],
          setCode: t.setCode,
          host: m.host ?? { mode: "agreed" },
          tournament: { id: t.id, matchId: m.id },
          title: `${t.name} \u2014 ${m.id}`
        }, now);
        s.playAll = !!stage.playAllGames;
        const secrets = { 1: makeSeed().slice(0, 18), 2: makeSeed().slice(0, 18) };
        await store2.putDraft(s, secrets, null);
        m.draftId = s.id;
        m.status = "live";
        t.version = (t.version ?? 0) + 1;
        await store2.putTournament(t);
        await store2.notify("t:" + t.id);
      }
      return { draftId: m.draftId };
    }
    case "tournament.history":
      return await store2.getContent("history") ?? [];
    /* ---------- admin ---------- */
    case "users.list":
      if (!isAdmin(user)) deny();
      return store2.listUsers();
    case "users.setRole": {
      if (user?.role !== "head") deny("Only the head admin can change admins.");
      if (req.role === "head") deny("There is only one head admin.");
      await store2.setRole(req.userId, req.role);
      return { ok: true };
    }
    case "rolls.list":
      if (!isAdmin(user)) deny();
      return store2.listRolls(req.limit ?? 200);
  }
  throw new ApiError("Unknown request: " + req.op);
}

// supabase/functions/api/entry.ts
var URL_ = Deno.env.get("SUPABASE_URL");
var SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
var db = createClient(URL_, SERVICE, { auth: { persistSession: false } });
var cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
var json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
var must = (r) => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};
var store = {
  async getDraft(id) {
    const d = must(await db.from("drafts").select("state, secrets").eq("id", id).maybeSingle());
    return d ? { state: d.state, secrets: d.secrets } : null;
  },
  async putDraft(state, secrets, prev) {
    if (prev === null) {
      must(await db.from("drafts").insert({ id: state.id, version: state.version, status: state.status, state, secrets }));
      return;
    }
    const patch = { version: state.version, status: state.status, state, updated_at: (/* @__PURE__ */ new Date()).toISOString() };
    if (secrets) patch.secrets = secrets;
    const rows = must(await db.from("drafts").update(patch).eq("id", state.id).eq("version", prev).select("id"));
    if (!rows || !rows.length) throw new ApiError("Someone else changed the draft at the same time \u2014 try again.", 409);
  },
  async listDrafts(limit) {
    return (must(await db.from("drafts").select("state").order("updated_at", { ascending: false }).limit(limit)) ?? []).map((r) => r.state);
  },
  async getContent(key) {
    const r = must(await db.from("content").select("value").eq("key", key).maybeSingle());
    return r?.value ?? null;
  },
  async setContent(key, value) {
    must(await db.from("content").upsert({ key, value, updated_at: (/* @__PURE__ */ new Date()).toISOString() }));
  },
  async getTournament(id) {
    const r = must(await db.from("tournaments").select("data").eq("id", id).maybeSingle());
    return r?.data ?? null;
  },
  async putTournament(t) {
    must(await db.from("tournaments").upsert({ id: t.id, owner: t.ownerId ?? null, official: t.official, deleted: !!t.deleted, data: t, updated_at: (/* @__PURE__ */ new Date()).toISOString() }));
  },
  async listTournaments() {
    return (must(await db.from("tournaments").select("data").eq("deleted", false).order("updated_at", { ascending: false }).limit(300)) ?? []).map((r) => r.data);
  },
  async putSet(s) {
    must(await db.from("sets").insert({ code: s.code, data: s }));
  },
  async getSet(code) {
    const r = must(await db.from("sets").select("data").eq("code", code).maybeSingle());
    return r?.data ?? null;
  },
  async addRoll(kind, data, by) {
    must(await db.from("rolls").insert({ kind, data, by_name: by ?? null }));
  },
  async listRolls(limit) {
    return (must(await db.from("rolls").select("at, kind, data, by_name").order("id", { ascending: false }).limit(limit)) ?? []).map((r) => ({ at: Date.parse(r.at), kind: r.kind, data: r.data, by: r.by_name ?? void 0 }));
  },
  async listUsers() {
    return must(await db.from("profiles").select("id, name, role").order("created_at")) ?? [];
  },
  async setRole(userId, role) {
    must(await db.from("profiles").update({ role }).eq("id", userId));
  },
  async notify(channel) {
    try {
      await fetch(`${URL_}/realtime/v1/api/broadcast`, {
        method: "POST",
        headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ topic: channel, event: "update", payload: {} }] })
      });
    } catch {
    }
  }
};
async function currentUser(req) {
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data } = await db.auth.getUser(jwt);
  if (!data?.user) return null;
  const p = must(await db.from("profiles").select("id, name, role").eq("id", data.user.id).maybeSingle());
  return p ? p : { id: data.user.id, name: data.user.email?.split("@")[0] ?? "Player", role: "player" };
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    const user = await currentUser(req);
    const out = await handle(store, body, user);
    return json(out ?? null);
  } catch (e) {
    const err = e;
    return json({ error: err.message || "Something went wrong" }, err instanceof ApiError ? err.code ?? 400 : 400);
  }
});

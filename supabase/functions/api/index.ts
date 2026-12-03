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
function createDraft(o, now) {
  const errs = validatePreset(o.preset);
  if (errs.length) fail(errs[0]);
  if (new Set(o.pool).size !== o.pool.length) fail("The pool has the same map twice.");
  const need = poolNeeds(o.preset);
  if (o.pool.length < need.picks + need.bans) fail(`This preset needs at least ${need.picks + need.bans} maps in the pool (it has ${o.pool.length}).`);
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
  const played = new Set(s.games.map((g) => g.mapId).filter(Boolean));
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
      if (gf.winner === "b") {
        gf2.a = gf.a;
        gf2.b = gf.b;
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
  const rank = (group2, chain) => {
    if (group2.length <= 1 || !chain.length) {
      if (group2.length > 1) group2.forEach((r) => {
        r.tiedForPlayoff = true;
      });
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
  result.forEach((r, i) => {
    r.place = i > 0 && r.tiedForPlayoff && result[i - 1].tiedForPlayoff && result[i - 1].points + result[i - 1].bonus === r.points + r.bonus ? result[i - 1].place : i + 1;
  });
  const po = t.matches.filter((m) => m.stage === stage.id && m.bracket === "PO" && m.status === "done");
  for (const m of po) {
    const w = matchResult(m).winnerId, l = matchResult(m).loserId;
    const iw = result.findIndex((r) => r.id === w), il = result.findIndex((r) => r.id === l);
    if (iw > il && il >= 0) {
      const [rw] = result.splice(iw, 1);
      result.splice(il, 0, rw);
    }
    for (const r of result) if (r.id === w || r.id === l) r.tiedForPlayoff = false;
    result.forEach((r, i) => {
      if (!r.tiedForPlayoff) r.place = i + 1;
    });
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
  if (!m) return;
  const stage = t.stages.find((x) => x.id === m.stage);
  const games = s.games.filter((g) => g.result).map((g) => ({ mapId: g.mapId ?? void 0, result: g.result }));
  if (m.editedBy && m.status === "done") return;
  applyGames(m, games, m.bestOf, stage?.playAllGames, stage?.format.includes("elim") || m.bracket === "PO");
  if (s.status === "stopped") m.note = `Stopped: ${s.stopReason ?? "result disputed"} \u2014 organizer must decide`;
  resolve(t);
  const history = await store2.getContent("history") ?? [];
  setSides(t, history, rngFrom(), await store2.getContent("players") ?? []);
  await finishIfDone(store2, t);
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
    const row = await store2.getDraft(req.id);
    if (!row) throw new ApiError("Draft not found.", 404);
    let side = sideFromToken(row.secrets, req.token);
    const role = await tournamentRole(store2, row.state, user);
    if (!side && role.side) side = role.side;
    if (!side && !(allowOrganizer && role.organizer)) deny("Open your own player link to do this.");
    const { look } = await mapsOf(store2);
    const next = fn(row.state, side, { organizer: role.organizer, look });
    await store2.putDraft(next, null, row.state.version);
    await store2.notify("d:" + next.id);
    if (next.tournament) await syncTournament(store2, next);
    return publicView(next, side);
  };
  switch (req.op) {
    /* ---------- content (maps, presets, rules …) ---------- */
    case "content.get":
      return store2.getContent(req.key);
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
      const s = createDraft(req.opts, now);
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
      return draftOp((s, side, c) => confirm(s, side, !!req.agree, now, rng, c.look));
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
        return setResult(s, req.gameIndex, req.result, user?.name ?? "organizer", now, rng, c.look);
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
      t.ownerId = old.ownerId;
      t.ownerName = old.ownerName;
      if (!isAdmin(user)) t.official = old.official;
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
      t.entrants.push({ id: uid("e"), name: req.name || user.name, profileId: user.id, seed: t.entrants.length + 1 });
      t.log.push({ at: now, text: `${user.name} registered`, by: user.name });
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
        const secrets = { 1: makeSeed().slice(0, 18), 2: makeSeed().slice(0, 18) };
        await store2.putDraft(s, secrets, null);
        m.draftId = s.id;
        m.status = "live";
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

// src/data/catalogue.json
var catalogue_default = [
  {
    id: "1x1-arena",
    name: "1x1 Arena",
    edition: "",
    workshopId: "3602945634",
    category: "220",
    players: "1v1",
    thumb: "maps/thumbs/1x1-arena.webp",
    file: "maps/files/1x1-arena.shmap",
    fileSize: 576219,
    briefing: "How to play? \nJust set to 7x taxes and fight!\n+220 Popularity, which means you dont need to reduce taxes to build an army quickly\nNO Economy Buildings, Houses, Big Towers, Barricades, Slaves, Conscripts\nSupply caches give 40 stone, 10 armor, 7 maces, and 400 gold  to the each players every 30 seconds \n2k gold at the start\n10 Crossbowmen at the start\nGold caches outside give 60 gold per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 2e3,
      res: null,
      food: null,
      weap: null,
      pt: null,
      notes: "+220 popularity",
      source: "Steam"
    },
    pt: null,
    active: true,
    current: true
  },
  {
    id: "600-0",
    name: "600 0",
    edition: "",
    workshopId: "3412561421",
    category: "unique",
    players: "1v1",
    thumb: "maps/thumbs/600-0.webp",
    file: "maps/files/600-0.shmap",
    fileSize: 578490,
    briefing: "600k 0 peace time 0 food / no food buy all on catapult vs troops allowed",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 6e5,
      res: "med",
      food: "none",
      weap: null,
      pt: 0,
      notes: "0 food + no food buy. All on. Catapults vs troops allowed. The player who picks it must play the top position.",
      source: "2025"
    },
    active: true,
    pt: 0,
    current: true
  },
  {
    id: "aldeias",
    name: "Aldeias",
    edition: "",
    workshopId: "3457863048",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/aldeias.webp",
    file: "maps/files/aldeias.shmap",
    fileSize: 2047823,
    briefing: "NO Burning Carts, Conscripts, Slaves, Big Towers\n36 Trees\n20 Crossbowmen\nWeapon caches give 3 armor per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "arena-of-valor-2024",
    name: "Arena of Valor",
    edition: "2024",
    workshopId: "3308939123",
    category: "eco",
    players: "1v1",
    thumb: "maps/thumbs/arena-of-valor-2024.webp",
    file: "maps/files/arena-of-valor-2024.shmap",
    fileSize: 819110,
    briefing: "NO: pikes workshop, fletcher, trebuchet, towers / fire ( (don't block fire in game / Balista vs buildings is not allowed)\nStarting goods: 1000 gold, low res, low food, no weapons, 20 houses\nPeace: 10\nintended difficulty level: 3",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "low",
      food: "low",
      weap: "none",
      pt: 10,
      notes: "",
      source: "map file"
    },
    active: true,
    pt: 10,
    current: true
  },
  {
    id: "around-the-volcano-2023",
    name: "Around the Volcano",
    edition: "",
    workshopId: "3113849362",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/around-the-volcano-2023.webp",
    file: "maps/files/around-the-volcano-2023.shmap",
    fileSize: 1083397,
    briefing: "NO Big Towers, Conscripts, Barricades, Slaves\n36 Trees\n15 Crossbowmen\nWeapon caches give 3 armor per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 500,
      res: "med",
      food: "med",
      weap: "med",
      pt: 10,
      notes: "All on. No trebuchet bug.",
      source: "2023"
    },
    active: true,
    pt: 10,
    current: true
  },
  {
    id: "around-the-volcano-2024",
    name: "Around the Volcano",
    edition: "2024",
    workshopId: "3440808920",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/around-the-volcano-2024.webp",
    file: "maps/files/around-the-volcano-2024.shmap",
    fileSize: 1049105,
    briefing: "NO: buying weapons / food buildings / tax buildings (there are inn and church) / fire (don't block fire in game / Balista vs buildings is not allowed) \nStarting goods: 2500 gold, no res, no food, no weapons, 18 houses\nPeace: 10\nintended difficulty level: 4",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 2500,
      res: "none",
      food: "none",
      weap: "none",
      pt: 10,
      notes: "",
      source: "map file"
    },
    active: false,
    pt: 10,
    current: false
  },
  {
    id: "barren-lands-2023",
    name: "Barren Lands",
    edition: "",
    workshopId: "3092113828",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/barren-lands-2023.webp",
    file: "maps/files/barren-lands-2023.shmap",
    fileSize: 850169,
    briefing: "NO Conscripts, Slaves, Burning Carts, Big Towers\n15 Crossbowmen in the base, 5 Crossbowmen on the hill\nResource caches give 6 iron per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 7500,
      res: "high",
      food: "high",
      weap: "high",
      pt: 10,
      notes: "All on. No trebuchet bug.",
      source: "2023"
    },
    active: true,
    pt: 10,
    current: true
  },
  {
    id: "basin",
    name: "Basin",
    edition: "",
    workshopId: "3632625032",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/basin.webp",
    file: "maps/files/basin.shmap",
    fileSize: 881130,
    briefing: "NO Towers, Stairs, Walls, Conscripts, Slaves, Horse Archers, Burning Carts, Mantlets\n36 Trees\nWeapon caches give 2 swords per 90 seconds\nResources cache give 50 wood per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "battleground",
    name: "Battleground",
    edition: "",
    workshopId: "",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/battleground.webp",
    file: "maps/files/battleground.shmap",
    fileSize: 732507,
    briefing: "NO Big Towers, Barricades, Conscripts\nGold caches give 40 gold per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: false,
    pt: null,
    current: false
  },
  {
    id: "border-dispute",
    name: "Border Dispute",
    edition: "",
    workshopId: "3477149796",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/border-dispute.webp",
    file: "maps/files/border-dispute.shmap",
    fileSize: 745353,
    briefing: "NO Trebuchets, Burning carts, Conscripts\nBoth players have 45 trees\nResources caches give 4 iron per min",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: false,
    pt: null,
    current: false
  },
  {
    id: "cauldron",
    name: "Cauldron",
    edition: "",
    workshopId: "3042564329",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/cauldron.webp",
    file: "maps/files/cauldron.shmap",
    fileSize: 2351114,
    briefing: "NO Burning Carts, Conscripts\n20 Trees\nBoth players have 12 crosbowmen and 8 swordsmen\nSiege camps can be built outside the bases",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 0,
      notes: "All on. Catapults vs troops allowed.",
      source: "2023"
    },
    active: true,
    pt: 0,
    current: true
  },
  {
    id: "cauldron-2024",
    name: "Cauldron",
    edition: "2024",
    workshopId: "3277951402",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/cauldron-2024.webp",
    file: "maps/files/cauldron-2024.shmap",
    fileSize: 2157666,
    briefing: "NO: fire (don't block fire in game)\nStarting goods: 1500 gold, med goods, 3 houses\nPeace: 0\nintended difficulty: 4",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1500,
      res: "med",
      food: "med",
      weap: "med",
      pt: 0,
      notes: "All on.",
      source: "2025"
    },
    active: false,
    pt: 0,
    current: false
  },
  {
    id: "crownhill",
    name: "Crownhill",
    edition: "",
    workshopId: "3575087150",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/crownhill.webp",
    file: "maps/files/crownhill.shmap",
    fileSize: 1133420,
    briefing: "No Big towers, Conscripts, Slaves\n30 Crossbowmen\n40 Trees\nGold cache gives 120 gold per minute\nResource caches give 6 iron and 40 wood per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "daruun",
    name: "Daruun",
    edition: "",
    workshopId: "3631798101",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/daruun.webp",
    file: "maps/files/daruun.shmap",
    fileSize: 964123,
    briefing: "NO Towers, Burning Carts, Conscripts, Slaves, Horse Archers\n5 Crossbowmen\nBoth players receive 8 spears per minute\nWeapon caches give 2 swords per 90 seconds\nResource caches give 3 iron per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "death-in-the-sand-2023",
    name: "Death in the Sand",
    edition: "",
    workshopId: "3092102068",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/death-in-the-sand-2023.webp",
    file: "maps/files/death-in-the-sand-2023.shmap",
    fileSize: 1531304,
    briefing: "NO Conscripts, Burning Carts, Big Towers\n20 Trees\nBoth players receive 2 armor, 2 maces, and 2 swords per minute\nBoth players have 5 crossbowmen\nSiege camps can be built outside",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 500,
      res: "low",
      food: "low",
      weap: "low",
      pt: 5,
      notes: "All on.",
      source: "2023"
    },
    active: true,
    pt: 5,
    current: true
  },
  {
    id: "death-maze",
    name: "Death Maze",
    edition: "",
    workshopId: "3844866481",
    category: "hybrid",
    players: "1v1",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 2500,
      res: "high",
      food: "none",
      weap: "high",
      pt: 1,
      source: "map file"
    },
    pt: 1,
    active: true,
    thumb: "maps/thumbs/death-maze.webp",
    file: "maps/files/death-maze.shmap",
    fileSize: 420141,
    briefing: "Rules: 2500 gold, high goods, no food, 1m peace time. +220 Popularity\nNO tax or food buildings, Big Towers, Barricades, Slaves, Conscripts, pikes, fire carts\nSupply caches give 300 wood, 30 stone, 6 maces, 60 gold every 30s / Supply caches in maze gives 1 iron every 20s / supply cahces outside the maze gives 15 wood every 15s",
    current: true
  },
  {
    id: "desert-arena-2024",
    name: "Desert arena",
    edition: "2024",
    workshopId: "",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/desert-arena-2024.webp",
    file: "maps/files/desert-arena-2024.shmap",
    fileSize: 541825,
    briefing: "NO:big towers / buying weapons / fire carts\nStarting goods: 0 gold, high res, high food, high weapons, 3 houses, 8 crossbow and 4 pikes, stocks in base give 6 spears, 3 armor, 2 swords, 1 pike, 1 mace, stocks around middle give 1 mace, stocks close to corners give 2 maces\nPeace: 5",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 0,
      res: "high",
      food: "high",
      weap: "high",
      pt: 5,
      notes: "",
      source: "map file"
    },
    active: false,
    pt: 5,
    current: false
  },
  {
    id: "desert-bandits",
    name: "Desert Bandits",
    edition: "",
    workshopId: "3846225103",
    category: "220",
    players: "1v1",
    thumb: "maps/thumbs/desert-bandits.webp",
    file: "maps/files/desert-bandits.shmap",
    fileSize: 429848,
    briefing: "Rules: 1000 gold, medium goods, 1m peace time. +220 Popularity\nNO Economy Buildings, Houses, Big Towers, Barricades, Slaves, Conscripts, pikes, towers, assasins \nSupply caches give 15 stone, 5 armorer, 10 archer, 10 maces, 450 gold every 30s / Supply caches in black island give 1 armorer every90s, other supply caches in green land gives 1 mace every 90s / supply caches in brown land gives 1 bow, 1 xbow every 90s",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 1,
      notes: "+220 popularity",
      source: "map file"
    },
    pt: 1,
    active: true,
    current: true
  },
  {
    id: "desert-master-2024",
    name: "Desert Master",
    edition: "2024",
    workshopId: "3276858481",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/desert-master-2024.webp",
    file: "maps/files/desert-master-2024.shmap",
    fileSize: 544992,
    briefing: "NO: buying weapons\nStarting goods: 500 gold, med res, med food, high weapons, 5 houses \nPeace: 5\nintended difficulty level: 3",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 500,
      res: "med",
      food: "med",
      weap: "high",
      pt: 5,
      notes: "",
      source: "map file"
    },
    active: false,
    pt: 5,
    current: false
  },
  {
    id: "desert-spires-2024",
    name: "Desert Spires",
    edition: "2024",
    workshopId: "3430640748",
    category: "eco",
    players: "1v1",
    thumb: "maps/thumbs/desert-spires-2024.webp",
    file: "maps/files/desert-spires-2024.shmap",
    fileSize: 533188,
    briefing: "NO: fire carts  / horse archer / cons / slaves / big towers\nStarting goods: 5000 gold, high res, high food, no weapons, 15 houses, stocks give 2 maces\nPeace: 10",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 5e3,
      res: "high",
      food: "high",
      weap: "none",
      pt: 10,
      notes: "All on. Catapults vs troops allowed. No fire carts.",
      source: "map file"
    },
    active: true,
    pt: 10,
    current: true
  },
  {
    id: "desert-winds",
    name: "Desert Winds",
    edition: "",
    workshopId: "3013753337",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/desert-winds.webp",
    file: "maps/files/desert-winds.shmap",
    fileSize: 1109403,
    briefing: "NO Fire carts, Conscripts\nBoth players have 20 crossbowmen\nSiege camps can be built outside the bases",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "divided-land",
    name: "Divided Land",
    edition: "",
    workshopId: "3461016777",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/divided-land.webp",
    file: "maps/files/divided-land.shmap",
    fileSize: 1000354,
    briefing: "NO Conscripts, Big towers, Pikes workshops, Barricades, Burning Carts\n14 Houses\n20 Crossbowmen\n44 Trees\nWeapon caches give 2 maces per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "duel-in-the-middle",
    name: "Duel in the Middle",
    edition: "",
    workshopId: "3039932229",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/duel-in-the-middle.webp",
    file: "maps/files/duel-in-the-middle.shmap",
    fileSize: 1696849,
    briefing: "",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1500,
      res: "high",
      food: "high",
      weap: "high",
      pt: 10,
      notes: "All on. No barricades. Building limit 100. Catapults vs troops allowed.",
      source: "2023"
    },
    active: false,
    pt: 10,
    current: false
  },
  {
    id: "enclosed",
    name: "Enclosed",
    edition: "",
    workshopId: "3457761580",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/enclosed.webp",
    file: "maps/files/enclosed.shmap",
    fileSize: 698219,
    briefing: "NO Big Towers, Conscripts, Slaves, Barricades, Horse archers\n9 Houses\n20 Trees\nGold cache gives 100 gold per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "fernir",
    name: "Fernir",
    edition: "",
    workshopId: "3084023988",
    category: "unique",
    players: "1v1",
    thumb: "maps/thumbs/fernir.webp",
    file: "maps/files/fernir.shmap",
    fileSize: 2265291,
    briefing: "FerniR\nA remake of the Nobuynosell map, adapted from 2v2 to a competitive 1v1 version. Rules: No Buy, No Sell, 1k Gold, Medium Resources, No Weapons, 5-Minute Peace Time (All On), No Shields, No Recruits, No Archers.\n\nMade by Letonetma",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "none",
      pt: 5,
      notes: "No buy / no sell. All on.",
      source: "2025"
    },
    active: true,
    pt: 5,
    current: true
  },
  {
    id: "fortress",
    name: "Fortress",
    edition: "",
    workshopId: "3474007406",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/fortress.webp",
    file: "maps/files/fortress.shmap",
    fileSize: 650143,
    briefing: "NO Conscripts, Slaves, Burning Carts, Pikemen, Big Towers, \nGold caches give 70 gold per minute\nResource caches in the middle give 50 wood per minute\n20 Crossbowmen\n40 Trees",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "galatia-2023",
    name: "Galatia",
    edition: "",
    workshopId: "3091954772",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/galatia-2023.webp",
    file: "maps/files/galatia-2023.shmap",
    fileSize: 1282562,
    briefing: "NO Burning carts, Barricades, Man trap, Pikes workshops\nGold caches give 40 gold per minute\n38 Trees",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 100,
      res: "vlow",
      food: "vlow",
      weap: "vlow",
      pt: 15,
      notes: "No burning carts, no barricades, no man traps. Catapults vs troops allowed.",
      source: "2023"
    },
    active: true,
    pt: 15,
    current: true
  },
  {
    id: "gloomy",
    name: "Gloomy",
    edition: "",
    workshopId: "3473384544",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/gloomy.webp",
    file: "maps/files/gloomy.shmap",
    fileSize: 689261,
    briefing: "NO Burning Carts, Towers, Conscripts, Slaves\nResources cache give 6 iron per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "glory-heights-2024",
    name: "Glory Heights",
    edition: "2024",
    workshopId: "3443257893",
    category: "eco",
    players: "1v1",
    thumb: "maps/thumbs/glory-heights-2024.webp",
    file: "maps/files/glory-heights-2024.shmap",
    fileSize: 515306,
    briefing: "NO:church, inn / walls / towers / fire carts / cons / slaves / pikes ws\nStarting goods: 3750 gold, low res, high food, very high weapons weapons, 16 houses, 12 crossbows, stocks in middle give 8 iron, stocks in sides give 2 maces\nPeace: 5",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 3750,
      res: "low",
      food: "high",
      weap: "vhigh",
      pt: 5,
      notes: "",
      source: "map file"
    },
    active: true,
    pt: 5,
    current: true
  },
  {
    id: "gorge-2024",
    name: "Gorge",
    edition: "2024",
    workshopId: "3322307997",
    category: "eco",
    players: "1v1",
    thumb: "maps/thumbs/gorge-2024.webp",
    file: "maps/files/gorge-2024.shmap",
    fileSize: 535477,
    briefing: "NO: pikes ws, horse archers\nStarting goods: 3750 gold, high res, high food, high weapons, 18 houses, stocks in middle give 3 pikes, in very sides give 1 pike, rest give 2 \nPeace: 10",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 3750,
      res: "high",
      food: "high",
      weap: "high",
      pt: 10,
      notes: "",
      source: "map file"
    },
    active: true,
    pt: 10,
    current: true
  },
  {
    id: "grasslands-2023",
    name: "Grasslands",
    edition: "2023",
    workshopId: "3092096605",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/grasslands-2023.webp",
    file: "maps/files/grasslands-2023.shmap",
    fileSize: 1202418,
    briefing: "",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 250,
      res: "med",
      food: "med",
      weap: "med",
      pt: 5,
      notes: "All on. No trebuchet bug. Building limit 100.",
      source: "2023"
    },
    active: false,
    pt: 5,
    current: false
  },
  {
    id: "hakerxus-archer",
    name: "Hakerxus Archer",
    edition: "",
    workshopId: "3428767715",
    category: "unique",
    players: "1v1",
    thumb: "maps/thumbs/hakerxus-archer.webp",
    file: "maps/files/hakerxus-archer.shmap",
    fileSize: 4931378,
    briefing: "Hakerxus-Archer map -- 7,5k 5pt / very high food / medium weapons / medium resources / medium starting army / no catapults vs troops / all off",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 7500,
      res: "med",
      food: "vhigh",
      weap: "med",
      pt: 5,
      notes: "Medium starting army. All off.",
      source: "2025"
    },
    active: true,
    pt: 5,
    current: true
  },
  {
    id: "hamada",
    name: "Hamada",
    edition: "",
    workshopId: "3453702823",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/hamada.webp",
    file: "maps/files/hamada.shmap",
    fileSize: 568835,
    briefing: "NO Slaves, Horse Archers, Arabian Archers, Burning Carts, Conscripts\n- 10 Trees\n- 3 Houses\n- 5 Armor and 5 crossbows at the start\n- Resource caches give 4 iron per minute\n- Siege camps can be built outside",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "igi-1v1-jf",
    name: "Igi 1v1 JF",
    edition: "",
    workshopId: "3504479556",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/igi-1v1-jf.webp",
    file: "maps/files/igi-1v1-jf.shmap",
    fileSize: 1270992,
    briefing: "NO Conscript, Big Towers, Barricades",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: false,
    pt: null,
    current: false
  },
  {
    id: "igi-balance-2023",
    name: "Igi Balance",
    edition: "2023",
    workshopId: "3091132657",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/igi-balance-2023.webp",
    file: "maps/files/igi-balance-2023.shmap",
    fileSize: 980636,
    briefing: "NO Conscript, Big Towers, Barricades",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 15,
      notes: "All on. No barricades. Building limit 100.",
      source: "2023"
    },
    active: false,
    pt: 15,
    current: false
  },
  {
    id: "inflation",
    name: "Inflation",
    edition: "",
    workshopId: "3846332293",
    category: "220",
    players: "1v1",
    thumb: "maps/thumbs/inflation.webp",
    file: "maps/files/inflation.shmap",
    fileSize: 437121,
    briefing: "Rules: 1000 gold, medium goods, 1m peace time. +220 Popularity\nNO Economy Buildings, Houses, Big Towers, Barricades, Slaves, Conscripts, cata, xbows, horse archers, assassins \nSupply caches give 50 stone, 1000  gold every 30s / supply caches out the main base all give 30 gold every 60s",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 1,
      notes: "+220 popularity",
      source: "map file"
    },
    pt: 1,
    active: true,
    current: true
  },
  {
    id: "iron-warriors-2024",
    name: "Iron Warriors",
    edition: "2024",
    workshopId: "3278140824",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/iron-warriors-2024.webp",
    file: "maps/files/iron-warriors-2024.shmap",
    fileSize: 478213,
    briefing: "NO: pikes ws / armorer / fire (don't block fire in game)\nStarting goods: 7500 gold, low res, low food, no weapons, 15 houses\nPeace: 10\nintended difficulty level: 2",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 7500,
      res: "low",
      food: "low",
      weap: "none",
      pt: 10,
      notes: "",
      source: "map file"
    },
    active: false,
    pt: 10,
    current: false
  },
  {
    id: "iron-will",
    name: "Iron Will",
    edition: "",
    workshopId: "3580161916",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/iron-will.webp",
    file: "maps/files/iron-will.shmap",
    fileSize: 638405,
    briefing: "NO Big Towers, Conscripts, Horse Archers, Slaves, Burning Carts\n12 Trees near the bases, 42 trees in the corners\nWeapon caches give 2 swords per minute\nWeapon cache in the pit gives 2 armor per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "king-of-the-hill",
    name: "King of the Hill",
    edition: "",
    workshopId: "3843919989",
    category: "220",
    players: "1v1",
    thumb: "maps/thumbs/king-of-the-hill.webp",
    file: "maps/files/king-of-the-hill.shmap",
    fileSize: 417584,
    briefing: "Rules: 1000 gold, medium goods, 1m peace time. +220 Popularity\nNO Economy Buildings, Houses, Big Towers, Barricades, Slaves, Conscripts, archer, arabian archer, xbows, pikes \nSupply caches give 30 stone, 15 armor, 5 maces, 20 swords, 450 gold every 30s / Supply caches around hill gives 1 armorer per minute / Supply caches away from the hill gives 2 swaords per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 1,
      notes: "+220 popularity",
      source: "map file"
    },
    pt: 1,
    active: true,
    current: true
  },
  {
    id: "kurgan",
    name: "Kurgan",
    edition: "",
    workshopId: "3477165793",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/kurgan.webp",
    file: "maps/files/kurgan.shmap",
    fileSize: 771701,
    briefing: "NO Conscripts, Towers, Slaves, Pikemen\n50 Trees\n15 Armor and 15 crossbow at the start\nGold caches give 40 gold per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "land-of-chivalry-2024",
    name: "Land of Chivalry",
    edition: "2024",
    workshopId: "3278057507",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/land-of-chivalry-2024.webp",
    file: "maps/files/land-of-chivalry-2024.shmap",
    fileSize: 628530,
    briefing: "NO: towers / armorer ws / pikes / cata vs troops / treb / fire / horse archer / cons / slaves / wagons\nStarting goods:3750 gold, low res, very high food, no weapons, 28 houses, stocks give 8 iron / in base give 300 gold / 10 sassnid\nPeace: 10",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 3750,
      res: "low",
      food: "vhigh",
      weap: "none",
      pt: 10,
      notes: "All off.",
      source: "2025"
    },
    active: false,
    pt: 10,
    current: false
  },
  {
    id: "land-of-chivalry",
    name: "Land of Chivalry",
    edition: "",
    workshopId: "3844577693",
    category: "hybrid",
    players: "1v1",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 2500,
      res: "high",
      food: "none",
      weap: "high",
      pt: 1,
      source: "map file"
    },
    pt: 1,
    active: true,
    thumb: "maps/thumbs/land-of-chivalry.webp",
    file: "maps/files/land-of-chivalry.shmap",
    fileSize: 444042,
    briefing: "Rules: 2500 gold, high goods, no food, 1m peace time. +220 Popularity, 10 houses\nNO tax or food buildings, armorer workshop, Big Towers, Barricades, Slaves, Conscripts, pikes, horse archer, engine towers, trebs, towers\nSupply caches give 250 wood, 50 stone, 5 armorer, 250 gold every 30s / Supply caches in the map give 1 armorer each 60s, in blank land it is 1 armorer every 30s",
    current: true
  },
  {
    id: "land-of-freedom-2024",
    name: "Land of Freedom",
    edition: "2024",
    workshopId: "3309112594",
    category: "eco",
    players: "1v1",
    thumb: "maps/thumbs/land-of-freedom-2024.webp",
    file: "maps/files/land-of-freedom-2024.shmap",
    fileSize: 871436,
    briefing: "NO: armorer / slaves / cons \nStarting goods: 1500 gold, med res, med food, no weapons, 5 houses, +20, stocks give 4 iron, in base they give 150 stone \nPeace: 10",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1500,
      res: "med",
      food: "med",
      weap: "none",
      pt: 10,
      notes: "5 houses. All on.",
      source: "map file"
    },
    active: true,
    pt: 10,
    current: true
  },
  {
    id: "lowland",
    name: "Lowland",
    edition: "",
    workshopId: "2950628234",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/lowland.webp",
    file: "maps/files/lowland.shmap",
    fileSize: 1372540,
    briefing: "NO Burning Carts, Conscripts\nResource cache give 10  iron and 40 stone per minute\nBoth players have 84 trees\nBoth players have 20 crossbowmen",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 10,
      notes: "All off.",
      source: "2023"
    },
    active: true,
    pt: 10,
    current: true
  },
  {
    id: "mars",
    name: "Mars",
    edition: "",
    workshopId: "3425103316",
    category: "unique",
    players: "1v1",
    thumb: "maps/thumbs/mars.webp",
    file: "maps/files/mars.shmap",
    fileSize: 2125034,
    briefing: "Mars FWW 2018 remake for competitive 1vs1\nRules: 7,5k Max Resuources 10 peace time All Off Catapults vs Troops On",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 75e3,
      res: "vhigh",
      food: "vhigh",
      weap: null,
      pt: 10,
      notes: "All off.",
      source: "map file"
    },
    active: true,
    pt: 10,
    current: true
  },
  {
    id: "mars-1v1-with-2-villages-2023",
    name: "Mars 1v1 with 2 Villages",
    edition: "2023",
    workshopId: "3092119159",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/mars-1v1-with-2-villages-2023.webp",
    file: "maps/files/mars-1v1-with-2-villages-2023.shmap",
    fileSize: 1680351,
    briefing: "",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 7500,
      res: "vhigh",
      food: "vhigh",
      weap: "vhigh",
      pt: 10,
      notes: "All on. No buy weapons. Building limit 100. Catapults vs troops allowed.",
      source: "2023"
    },
    active: false,
    pt: 10,
    current: false
  },
  {
    id: "mars-wood-2023",
    name: "Mars Wood",
    edition: "2023",
    workshopId: "3092077249",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/mars-wood-2023.webp",
    file: "maps/files/mars-wood-2023.shmap",
    fileSize: 2212213,
    briefing: "",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 0,
      res: "low",
      food: "vlow",
      weap: "vhigh",
      pt: 0,
      notes: "All on. No trade.",
      source: "2023"
    },
    active: false,
    pt: 0,
    current: false
  },
  {
    id: "merjanada",
    name: "Merjanada",
    edition: "",
    workshopId: "3481934255",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/merjanada.webp",
    file: "maps/files/merjanada.shmap",
    fileSize: 2074461,
    briefing: "NO Conscirpts\nResource cache gives 5 iron per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: false,
    pt: null,
    current: false
  },
  {
    id: "migration",
    name: "Migration",
    edition: "2024",
    workshopId: "3278015683",
    category: "eco",
    players: "1v1",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 5e3,
      res: "low",
      food: "high",
      weap: "none",
      pt: 10,
      notes: "",
      source: "map file"
    },
    pt: 10,
    active: true,
    thumb: "maps/thumbs/migration.webp",
    file: "maps/files/migration.shmap",
    fileSize: 630602,
    briefing: "NO: workshops \nStarting goods: 5000 gold, low res, high food, no weapons, 20 houses\nPeace: 10\nintended difficulty level: 3",
    current: true
  },
  {
    id: "mongolian-land",
    name: "Mongolian Land",
    edition: "",
    workshopId: "3838837241",
    category: "220",
    players: "1v1",
    thumb: "maps/thumbs/mongolian-land.webp",
    file: "maps/files/mongolian-land.shmap",
    fileSize: 419270,
    briefing: "Rules: 1000 gold, medium goods, 1m peace time. +220 Popularity\nNO Economy Buildings, Houses, Big Towers, Barricades, Slaves, Conscripts, pikes \nSupply caches give 25 stone, 5 armor, 10 maces, 250 gold every 30s / Supply caches in black island give 1 mace every 90s, other supply caches gives 1 armorer every 120s",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 1,
      notes: "+220 popularity",
      source: "map file"
    },
    pt: 1,
    active: true,
    current: true
  },
  {
    id: "monolith",
    name: "Monolith",
    edition: "2024",
    workshopId: "3320841957",
    category: "eco",
    players: "1v1",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 3750,
      res: "low",
      food: "high",
      weap: "none",
      pt: 10,
      notes: "",
      source: "map file"
    },
    pt: 10,
    active: true,
    thumb: "maps/thumbs/monolith.webp",
    file: "maps/files/monolith.shmap",
    fileSize: 487113,
    briefing: "NO: crossbow / church / inn / hop farms / cons / slaves / manlets \nStarting goods: 3750 gold, low res, high food, no weapons, 16 houses, 40 populairty / stocks in base give 100 stone, 5 pikes, 5 armorer, 10 maces, 10 swords / stocks around middle gives 3 maces / stocks in sides give 2 swords\nPeace: 10",
    current: true
  },
  {
    id: "moon-map",
    name: "Moon Map",
    edition: "",
    workshopId: "",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/moon-map.webp",
    file: "maps/files/moon-map.shmap",
    fileSize: 326169,
    briefing: "",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 2500,
      res: "high",
      food: "high",
      weap: "high",
      pt: 5,
      notes: "All on. No grand towers. Catapults vs troops allowed. No trebuchet bug.",
      source: "2023"
    },
    active: false,
    pt: 5,
    current: false
  },
  {
    id: "mountain-pass",
    name: "Mountain Pass",
    edition: "",
    workshopId: "3838792515",
    category: "eco",
    players: "1v1",
    thumb: "maps/thumbs/mountain-pass.webp",
    file: "maps/files/mountain-pass.shmap",
    fileSize: 749229,
    briefing: "NO: big towers / pike ws\nStarting goods: 5000, high res, high weapons, high food / 18 houses / stocks gives 5 maces \nPeace: 10",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 5e3,
      res: "high",
      food: "high",
      weap: "high",
      pt: 10,
      notes: "All on. Catapults vs troops allowed. No weapons buy.",
      source: "map file"
    },
    active: true,
    pt: 10,
    current: true
  },
  {
    id: "mountain-range",
    name: "Mountain Range",
    edition: "",
    workshopId: "3838805265",
    category: "eco",
    players: "1v1",
    thumb: "maps/thumbs/mountain-range.webp",
    file: "maps/files/mountain-range.shmap",
    fileSize: 979146,
    briefing: "NO: Fire, walls, gates, big towers \nStarting goods: 500, low res, low food, low weapons / 6 houses / stocks in base area gives 2 maces / stocks in middle give 1 mace \nPeace: 10",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 500,
      res: "low",
      food: "low",
      weap: "low",
      pt: 10,
      notes: "All on. No European archers, no fire carts. Catapults vs troops allowed.",
      source: "map file"
    },
    active: true,
    pt: 10,
    current: true
  },
  {
    id: "muspelheim",
    name: "Muspelheim",
    edition: "",
    workshopId: "3461443429",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/muspelheim.webp",
    file: "maps/files/muspelheim.shmap",
    fileSize: 1619912,
    briefing: "NO Horse Archers\n\nResources cache gives 3 iron per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: false,
    pt: null,
    current: false
  },
  {
    id: "necropolis",
    name: "Necropolis",
    edition: "",
    workshopId: "3473452627",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/necropolis.webp",
    file: "maps/files/necropolis.shmap",
    fileSize: 785240,
    briefing: "NO Conscripts, Armourer Workshops, Weaponsmith Workshops, Big Towers, Barricades, Slaves\n57 Trees\nGold cache give 50 gold per minute\nWeapon cache give 3 armour per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "oasis-2023",
    name: "Oasis",
    edition: "2023",
    workshopId: "3092109106",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/oasis-2023.webp",
    file: "maps/files/oasis-2023.shmap",
    fileSize: 638943,
    briefing: "",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 50,
      res: "vlow",
      food: "vlow",
      weap: "vlow",
      pt: 0,
      notes: "No trebuchets, no fire, no towers.",
      source: "2023"
    },
    active: false,
    pt: 0,
    current: false
  },
  {
    id: "piedmont",
    name: "Piedmont",
    edition: "",
    workshopId: "3461027044",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/piedmont.webp",
    file: "maps/files/piedmont.shmap",
    fileSize: 2599989,
    briefing: "NO Conscripts, Big Towers, Slaves\n15 crossbowmen in the bases and 15 on the big towers\n54 Trees",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "prairie-2024",
    name: "Prairie",
    edition: "2024",
    workshopId: "3433511941",
    category: "eco",
    players: "1v1",
    thumb: "maps/thumbs/prairie-2024.webp",
    file: "maps/files/prairie-2024.shmap",
    fileSize: 694395,
    briefing: "NO: buying weapons / fire (don't block fire in game / Balista vs buildings is not allowed)\nStarting goods: 5000 gold, low res, low food, very high weapons, 18 houses\nPeace: 5\nintended difficulty level: 4",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 5e3,
      res: "low",
      food: "low",
      weap: "vhigh",
      pt: 5,
      notes: "",
      source: "map file"
    },
    active: true,
    pt: 5,
    current: true
  },
  {
    id: "prisa",
    name: "Prisa",
    edition: "",
    workshopId: "3445090738",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/prisa.webp",
    file: "maps/files/prisa.shmap",
    fileSize: 1558752,
    briefing: "NO Trebuchets, Big Towers, Barricades, Conscripts, Slaves, Burning Carts\n32 Trees\n30 Crossbowmen\nResources caches give 12 iron per minute\nWeapon caches give 2 swords and 1 crossbow per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "riverbed",
    name: "Riverbed",
    edition: "",
    workshopId: "3481942385",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/riverbed.webp",
    file: "maps/files/riverbed.shmap",
    fileSize: 1021766,
    briefing: "NO Barricades, Conscripts, Horse Archers\n60 Trees\nGold caches give 30 gold per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "rush-to-the-villages",
    name: "Rush to the Villages",
    edition: "",
    workshopId: "3016653093",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/rush-to-the-villages.webp",
    file: "maps/files/rush-to-the-villages.shmap",
    fileSize: 658139,
    briefing: "NO Conscripts, Dairy Farms, Apple Farms, Meat Farms\nBoth players have 45 trees \nApple villages give 55 apple, Dairy gives 45 cheese, Meat gives 55 meat per minute\nResources cache gives 8 iron per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 7500,
      res: "vhigh",
      food: "vhigh",
      weap: "vhigh",
      pt: 5,
      notes: "All on. No barricades.",
      source: "2023"
    },
    active: false,
    pt: 5,
    current: false
  },
  {
    id: "scorched-valley-2024",
    name: "Scorched Valley",
    edition: "2024",
    workshopId: "3445139364",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/scorched-valley-2024.webp",
    file: "maps/files/scorched-valley-2024.shmap",
    fileSize: 558055,
    briefing: "NO: selling food / armorer / fletcher / cons / slaves / horse archers / fire carts / arbian archers / spears / tax buildings \nStarting goods: 1500, no res, no weapons, endless food / +80 / 12 houses / stocks in upper land gives 4 armor / stocks in lowland gives 40 gold / in base they give 50 stone and 10 iron / stock in middle square give 15 iron each 2m \nPeace: 5",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1500,
      res: "none",
      food: null,
      weap: "none",
      pt: 5,
      notes: "",
      source: "map file"
    },
    active: false,
    pt: 5,
    current: false
  },
  {
    id: "scorched-valley",
    name: "Scorched Valley",
    edition: "",
    workshopId: "3848028722",
    category: "hybrid",
    players: "1v1",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 1,
      source: "map file"
    },
    pt: 1,
    active: true,
    thumb: "maps/thumbs/scorched-valley.webp",
    file: "maps/files/scorched-valley.shmap",
    fileSize: 554379,
    briefing: "Rules: 1000 gold, medium goods, 1m peace time. +220 Popularity, 6 houses\nNO tax or food buildings, armorer workshop, pike workshop, Big Towers, Barricades, Slaves, Conscripts, horse archer \nSupply caches give 150 wood, 20 stone, 4 armorer, 0 gold every 30s / Supply caches in upper land gives 15 wood every 20s / supply cashes in lower land gives 1 iron every 12s",
    current: true
  },
  {
    id: "siamese",
    name: "Siamese",
    edition: "",
    workshopId: "3440045920",
    category: "unique",
    players: "1v1",
    thumb: "maps/thumbs/siamese.webp",
    file: "maps/files/siamese.shmap",
    fileSize: 6597086,
    briefing: "Siamese rules:1k gold medium res medium weapons 0 peace time all on , catapults vs troops allowed tax -7 max pop 8 +220 popularity",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: null,
      weap: "med",
      pt: 0,
      notes: "All on. Catapults vs troops allowed.",
      source: "map file"
    },
    active: true,
    pt: 0,
    current: true
  },
  {
    id: "slopes",
    name: "Slopes",
    edition: "",
    workshopId: "3507881057",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/slopes.webp",
    file: "maps/files/slopes.shmap",
    fileSize: 1112839,
    briefing: "NO Big towers, Barricades, Conscripts, Slaves, Horse Archers\n60 Trees\nResource caches give 50 wood per minute\nGold cache gives 60 gold per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "stone-pass",
    name: "Stone Pass",
    edition: "",
    workshopId: "2946136152",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/stone-pass.webp",
    file: "maps/files/stone-pass.shmap",
    fileSize: 1371527,
    briefing: "NO Pike Workshops, Conscripts, Barricades, Big Towers\n- 48 Trees\n- 20 Crossbowmen\n- Resource caches give 50 stone per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "encirpit",
    name: "Sunkenlands",
    edition: "",
    workshopId: "3618235015",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/encirpit.webp",
    file: "maps/files/encirpit.shmap",
    fileSize: 1069836,
    briefing: "NO Big Towers, Conscripts, Crossbowmen, Slaves, Barricades\nWeapon caches in sides give 2 swords, in the middle gives 3 swords per minute\n50 Trees\n20 Crossbowmen",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true,
    rr: {
      gold: [
        500,
        3750
      ],
      goods: [
        "low",
        "high"
      ],
      pt: [
        1,
        5,
        10
      ],
      trade: [
        "no_res_buy",
        "no_food_buy",
        "no_weap_buy",
        "all"
      ]
    },
    rules: "Steam page: Gold min 500 / max 3.75k \xB7 Goods min low / max high \xB7 Peace 1 / 5 / 10 \xB7 Trade: no resources buy, no food buy, no weapons buy, or all"
  },
  {
    id: "supremacy",
    name: "Supremacy",
    edition: "",
    workshopId: "3461426643",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/supremacy.webp",
    file: "maps/files/supremacy.shmap",
    fileSize: 1361726,
    briefing: "NO Conscripts, Slaves, Burning Carts\n10 Crossbows and 10 armor at the start\n30 Trees\nWeapon caches give 2 swords per 90 seconds",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "swamp-of-blood-red-veins",
    name: "Swamp of Blood-Red Veins",
    edition: "",
    workshopId: "",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/swamp-of-blood-red-veins.webp",
    file: "maps/files/swamp-of-blood-red-veins.shmap",
    fileSize: 2606541,
    briefing: "",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: false,
    pt: null,
    current: false
  },
  {
    id: "tales-of-the-dervishes",
    name: "Tales of the Dervishes",
    edition: "",
    workshopId: "",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/tales-of-the-dervishes.webp",
    file: "maps/files/tales-of-the-dervishes.shmap",
    fileSize: 3815547,
    briefing: "Rescue your troops from the attacker and then defend your ground at the front wall. Protect the city by using the special rushing abitlity of your Whirling Dervishes as often as you can.\n\nmade by bartelbi",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: false,
    pt: null,
    current: false
  },
  {
    id: "the-blacksmith-2024",
    name: "The Blacksmith",
    edition: "2024",
    workshopId: "3278129155",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/the-blacksmith-2024.webp",
    file: "maps/files/the-blacksmith-2024.shmap",
    fileSize: 499363,
    briefing: "NO: crossbow\nStarting goods: 2500, low res, low food, no weapons, 10 houses\nPeace: 15\nintended difficulty level: 2",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 2500,
      res: "low",
      food: "low",
      weap: "none",
      pt: 15,
      notes: "",
      source: "map file"
    },
    active: false,
    pt: 15,
    current: false
  },
  {
    id: "the-colosseum-2023",
    name: "The Colosseum",
    edition: "2023",
    workshopId: "3092086125",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/the-colosseum-2023.webp",
    file: "maps/files/the-colosseum-2023.shmap",
    fileSize: 1352110,
    briefing: "NO Burning Carts, Big towers, Conscripts\nThere are 50 trees in the bases",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "vhigh",
      food: "vhigh",
      weap: "vhigh",
      pt: 0,
      notes: "No burning cart, no trebuchets, no buy. Building limit 100.",
      source: "2023"
    },
    active: false,
    pt: 0,
    current: false
  },
  {
    id: "the-colosseum-2024",
    name: "The Colosseum",
    edition: "2024",
    workshopId: "3276652369",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/the-colosseum-2024.webp",
    file: "maps/files/the-colosseum-2024.shmap",
    fileSize: 612130,
    briefing: "NO: buying / cata vs troops / Fire carts\nStarting goods: 1000 gold, very high goods, 5 houses \nPeace: 0\nintended difficulty: 4",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "vhigh",
      food: "vhigh",
      weap: "vhigh",
      pt: 0,
      notes: "All on. No buy.",
      source: "2025"
    },
    active: false,
    pt: 0,
    current: false
  },
  {
    id: "the-colosseum",
    name: "The Colosseum",
    edition: "",
    workshopId: "3612791439",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/the-colosseum.webp",
    file: "maps/files/the-colosseum.shmap",
    fileSize: 1391590,
    briefing: "NO Burning Carts, Big towers, Conscripts, Slaves\n45 Trees\n20 armor and 20 crossbows at the start",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    pt: null,
    active: true,
    current: true,
    rr: {
      gold: [
        0,
        1e3
      ],
      goods: [
        "low",
        "high"
      ],
      pt: [
        1,
        5
      ],
      trade: [
        "no_res_buy",
        "no_food_buy",
        "no_weap_buy",
        "all"
      ]
    },
    rules: "Steam page: Gold 0 - 1k \xB7 Goods min low / max high \xB7 Peace 1 / 5 \xB7 Trade: no resources buy, no food buy, no weapons buy, or all \xB7 Original map by Letonetma"
  },
  {
    id: "the-court-2024",
    name: "The Court",
    edition: "2024",
    workshopId: "3278118268",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/the-court-2024.webp",
    file: "maps/files/the-court-2024.shmap",
    fileSize: 551192,
    briefing: "NO: buying weapons / fire (don't block fire in game)\nStarting goods: 2500 gold, high res, low food, very high weapons, 15 houses\nPeace: 5\nintended difficulty level: 4",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 2500,
      res: "high",
      food: "low",
      weap: "vhigh",
      pt: 5,
      notes: "",
      source: "map file"
    },
    active: false,
    pt: 5,
    current: false
  },
  {
    id: "the-great-bay",
    name: "The Great Bay",
    edition: "",
    workshopId: "3844757506",
    category: "220",
    players: "1v1",
    thumb: "maps/thumbs/the-great-bay.webp",
    file: "maps/files/the-great-bay.shmap",
    fileSize: 538230,
    briefing: "Rules: 1000 gold, medium goods, 1m peace time. +220 Popularity\nNO Economy Buildings, Houses, Big Towers, Barricades, Slaves, Conscripts, horse archer \nSupply caches give 20 stone,15 maces, 500 gold every 30s / Supply caches in villages give 1 armorer per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 1,
      notes: "+220 popularity",
      source: "map file"
    },
    pt: 1,
    active: true,
    current: true
  },
  {
    id: "the-last-stand",
    name: "The Last Stand",
    edition: "",
    workshopId: "3847588576",
    category: "220",
    players: "1v1",
    thumb: "maps/thumbs/the-last-stand.webp",
    file: "maps/files/the-last-stand.shmap",
    fileSize: 611230,
    briefing: "Rules: 1000 gold, medium goods, 1m peace time. +220 Popularity\nNO Economy Buildings, Houses, Big Towers, Barricades, Slaves, Conscripts, pikes \nSupply caches give 50 stone,8 armorer, 12 maces, 450 gold every 30s / Supply caches in the middle flower gives 1 mace every 90s, supply caches in the sided 2 flowers gives 1 armorer every 120s",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 1,
      notes: "+220 popularity",
      source: "map file"
    },
    pt: 1,
    active: true,
    current: true
  },
  {
    id: "the-lion-s-den",
    name: "The Lion's Den",
    edition: "",
    workshopId: "3612322021",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/the-lion-s-den.webp",
    file: "maps/files/the-lion-s-den.shmap",
    fileSize: 1166040,
    briefing: "NO Big Towers, Conscripts, Slaves, Barricades, Pikemen, Burning Carts\n45 Trees\n20 Crossbowmen\nResources caches give 8 iron",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "the-pilgrims-way",
    name: "The Pilgrims' Way",
    edition: "",
    workshopId: "3844969705",
    category: "220",
    players: "1v1",
    thumb: "maps/thumbs/the-pilgrims-way.webp",
    file: "maps/files/the-pilgrims-way.shmap",
    fileSize: 444699,
    briefing: "Rules: 1000 gold, medium goods, 1m peace time. +220 Popularity\nNO Economy Buildings, Houses, Big Towers, Barricades, Slaves, Conscripts, xbows, pikes, horsearcher \nSupply caches give 30 stone, 8 swords, 8 maces, 150 gold every 30s / Supply caches in the way gives 1 mace per minute / supply caches out the way give 2 swords per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 1,
      notes: "+220 popularity",
      source: "map file"
    },
    pt: 1,
    active: true,
    current: true
  },
  {
    id: "the-river",
    name: "The River",
    edition: "",
    workshopId: "3639442905",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/the-river.webp",
    file: "maps/files/the-river.shmap",
    fileSize: 1140742,
    briefing: "NO Horse Archers, Fire Carts, Conscripts, Slaves\n12 Trees in each base\nWeapon caches give 2 crossbows per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  },
  {
    id: "the-seven-kingdoms-2024",
    name: "The Seven Kingdoms",
    edition: "2024",
    workshopId: "3308518807",
    category: "eco",
    players: "1v1",
    thumb: "maps/thumbs/the-seven-kingdoms-2024.webp",
    file: "maps/files/the-seven-kingdoms-2024.shmap",
    fileSize: 591611,
    briefing: "NO: wood cutters / walls / buying weapons / fire  (don't block fire in game / Balista vs buildings is not allowed)\nStarting goods 1500 gold, high res, high food, very high weapons, 10 houses \nPeace: 5\nintended difficulty: 4",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1500,
      res: "high",
      food: "high",
      weap: "vhigh",
      pt: 5,
      source: "map file"
    },
    active: true,
    pt: 5,
    current: true
  },
  {
    id: "the-sovereign",
    name: "The Sovereign",
    edition: "",
    workshopId: "3631006395",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/the-sovereign.webp",
    file: "maps/files/the-sovereign.shmap",
    fileSize: 932529,
    briefing: "NO Conscripts, Slaves, Big Towers\n20 Crossbowmen\n45 trees \nApple villages give 45 apple, Dairy gives 30 cheese, Meat gives 35 meat per minute\nResource cache gives 8 iron per minute\nWeapon cache gives 2 swords per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    pt: null,
    active: true,
    current: true
  },
  {
    id: "the-trench",
    name: "The Trench",
    edition: "",
    workshopId: "3849717608",
    category: "hybrid",
    players: "1v1",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "med",
      food: "med",
      weap: "med",
      pt: 1,
      source: "map file"
    },
    pt: 1,
    active: true,
    thumb: "maps/thumbs/the-trench.webp",
    file: "maps/files/the-trench.shmap",
    fileSize: 572623,
    briefing: "Rules: 1000 gold, medium goods, 1m peace time. +220 Popularity, 16 houses, 20 pots \nNO buildings except pots, no towers or traps or wall, Barricades, Slaves, Conscripts, pikes \nSupply caches give 100 wood, 15 stone, 5 armorer, 5 maces  every 30s / Supply caches close to players gives 10 wood every 15s / supply cashes in middle gives 1 xbow every 60s",
    current: true
  },
  {
    id: "twilight-canyon-2024",
    name: "Twilight Canyon",
    edition: "2024",
    workshopId: "3475970531",
    category: "unsorted",
    players: "1v1",
    thumb: "maps/thumbs/twilight-canyon-2024.webp",
    file: "maps/files/twilight-canyon-2024.shmap",
    fileSize: 661216,
    briefing: "NO: selling food / pikes ws / cons / slaves / church / inn / fire carts / wood cutters / farms / mantlets / balista \nStarting goods: 1000, no res, no weapons, endless food / +80 / stock in base give 5 swords and 10 spears, 30 iron and 150 stone / stocks in sides give 4 swords and 2 maces / stocks around middle give 80 gold / stock in middle give 60 gold every 15s\nPeace: 5",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: {
      gold: 1e3,
      res: "none",
      food: null,
      weap: "none",
      pt: 5,
      notes: "",
      source: "map file"
    },
    active: false,
    pt: 5,
    current: false
  },
  {
    id: "wasteland",
    name: "Wasteland",
    edition: "",
    workshopId: "3632124727",
    category: "random",
    players: "1v1",
    thumb: "maps/thumbs/wasteland.webp",
    file: "maps/files/wasteland.shmap",
    fileSize: 492466,
    briefing: "NO Horse Archers, Conscripts, Slaves, Burning Carts\nVillages deliver the first 20 flour at minute 8\nGold cache gives 25 gold per minute",
    positions: [
      "Position 1",
      "Position 2"
    ],
    settings: null,
    active: true,
    pt: null,
    current: true
  }
];

// src/data/defaults.ts
var DEFAULT_CATEGORIES = [
  { id: "eco", name: "1v1 Eco", short: "Eco", color: "#7c9a4b", sort: 1 },
  { id: "220", name: "1v1 220", short: "220", color: "#c0573e", sort: 2 },
  { id: "hybrid", name: "1v1 Hybrid", short: "Hybrid", color: "#b58a3c", sort: 3 },
  { id: "unique", name: "1v1 Unique", short: "Unique", color: "#6b6fb0", sort: 4 },
  { id: "random", name: "1v1 Random", short: "Random", color: "#3f8f8a", sort: 5 },
  { id: "basic", name: "1v1 Basic", short: "Basic", color: "#8a8378", sort: 6 },
  { id: "advantage", name: "1v1 with advantage", short: "Advantage", color: "#9b5d8b", sort: 7 },
  { id: "2v1", name: "2v1", short: "2v1", color: "#5b7fa6", sort: 8 },
  { id: "3v1", name: "3v1", short: "3v1", color: "#4f6d8f", sort: 9 },
  { id: "2v2", name: "2v2", short: "2v2", color: "#3d5f7f", sort: 10 },
  { id: "ffa", name: "FFA", short: "FFA", color: "#a0743a", sort: 11 },
  { id: "unsorted", name: "Not sorted yet", short: "Unsorted", color: "#6d6a64", sort: 99 }
];
var DEFAULT_TEMPLATES = [
  {
    id: "tour9",
    name: "Tournament 9 (4 eco \xB7 3 220 \xB7 2 unique)",
    groups: [{ category: "eco", count: 4 }, { category: "220", count: 3 }, { category: "unique", count: 2 }],
    limits: [{ attr: "pt", equals: 10, max: 2 }],
    onlyActive: true
  },
  {
    id: "draft8-rr8",
    name: "Draft 8 + randomizer 8 (eco)",
    groups: [{ category: "eco", count: 8 }],
    limits: [{ attr: "pt", equals: 10, max: 3 }],
    rrGroups: [{ category: "eco", count: 8 }],
    onlyActive: true
  },
  { id: "eco9", name: "9 eco maps", groups: [{ category: "eco", count: 9 }], limits: [{ attr: "pt", equals: 10, max: 3 }], onlyActive: true },
  { id: "any12", name: "12 maps of any type", groups: [{ category: "*", count: 12 }], limits: [], onlyActive: true }
];
var DEFAULT_HISTORY = [
  {
    tournamentId: "winter-2025",
    name: "Winter Championship 2025",
    date: "2025-04-10",
    official: true,
    placements: [
      { name: "PegaSuS22", place: 1 },
      { name: "Letonetma", place: 2 },
      { name: "Hakerxus", place: 3 },
      { name: "Chezzi", place: 4 },
      { name: "ILLYRIAN", place: 5 },
      { name: "AB", place: 6 },
      { name: "Lightning", place: 6 },
      { name: "Stalin", place: 6 },
      { name: "Xeon", place: 9 },
      { name: "CasusObliquus", place: 9 },
      { name: "nsvsochi", place: 9 },
      { name: "Gioni", place: 9 }
    ]
  },
  {
    tournamentId: "winter-2023",
    name: "Winter Championship 2023",
    date: "2023-12-12",
    official: true,
    placements: [
      { name: "Hawt", place: 1 },
      { name: "Letonetma", place: 2 },
      { name: "Hakerxus", place: 3 },
      { name: "PegaSuS22", place: 4 },
      { name: "Chezzi", place: 5 },
      { name: "Falcon", place: 6 },
      { name: "Albercikk", place: 7 },
      { name: "Thunder", place: 8 }
    ]
  }
];
var DEFAULT_PLAYERS = [
  { name: "PegaSuS22", aliases: ["Ahmed", "Ahmed/PegaSuS22"], steam: "https://steamcommunity.com/profiles/76561199489952592/" },
  { name: "ILLYRIAN", aliases: ["--ILLYRIAN--"] },
  { name: "Hakerxus", aliases: ["Hakeruxs"] }
];
var DEFAULT_SITE = {
  name: "SHC2 Arena",
  tagline: "Map drafts, randomizers and tournaments for Stronghold Crusader 2",
  discord: "",
  steamGroup: "https://steamcommunity.com/chat/invite/d8meFu7z",
  youtube: "https://www.youtube.com/@Letonetma"
};
var DEFAULT_RULES = `# Tournament rules

These rules apply to every official SHC2 Arena tournament. A tournament page can add its own rules on top; a map's own rules (shown on its card) override the general settings below.

## Format
- Official format: **Arena round robin** \u2014 everyone plays everyone once, **Bo5**.
- Every **game** won is 1 point, a draw is \xBD point. Series wins are not points.
- A series ends when one player passes 2\xBD points, or after 5 games (2\xBD\u20132\xBD is possible).

## Ties in the table
1. The player who won the head-to-head series gets **+\xBD** (only added when players are tied).
2. If their series was 2\xBD\u20132\xBD: the player who **lost fewer games** gets +\xBD.
3. Still tied: a **Bo1 on a random 220 map** from the tournament's three. A draw \u2192 play the next 220 map, until someone wins.
4. Three or more players tied: the head-to-head series among them decide first, then the steps above.

## Player 1 and Player 2
- **Player 2** is the player who placed higher in the last official tournament both played.
- A player with no official tournament before is **Player 1**.
- If neither has played one (or they never played the same one), the site flips a coin.

## Map pool and draft
- The pool is **9 maps: 4 eco, 3 220 and 2 unique**, drawn by the site's randomizer live on stream when the tournament is announced.
- Draft order: P1 ban \xB7 P2 ban \xB7 P2 pick \xB7 P1 pick \xB7 P2 ban \xB7 P1 ban \xB7 P1 pick \xB7 P2 pick.
- The map left after the draft is **game 1**. Positions on it are random.
- After each game the **loser chooses** the next map from the drafted maps not played yet. The player who chose a map **cannot choose his position** on it \u2014 the other player does.
- After a draw the player who did not choose that map chooses the next one (after a drawn game 1 the site flips a coin).

## Hosting
- The host is agreed between the players. No agreement \u2192 the organizer names a host.
- A player may **veto** the host if the ping difference between the two players and the host is more than 40. Then the **host swap** system is used:
  - The draft is the same, but each player hosts the map the **other** player picked.
  - Instead of the leftover map, **Player 1 chooses one of the three 220 maps** (it may repeat a drafted map and ignores bans). Player 2 hosts it as game 1. Then the loser chooses as usual.

## Time limits
- At most 2 of the 9 maps have 10 minutes of peace; the rest have 5, 1 or 0.
- Only the **first long game** of a series may go on to **75 minutes after peace**. Every other game ends at **60 minutes after peace**.
- A game that reaches its limit is a **draw** (\xBD\u2013\xBD). A game ends when a lord dies.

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
var DEFAULT_CONTENT = {
  maps: catalogue_default,
  categories: DEFAULT_CATEGORIES,
  presets: DEFAULT_PRESETS,
  rrConfigs: [DEFAULT_RR_CONFIG],
  templates: DEFAULT_TEMPLATES,
  history: DEFAULT_HISTORY,
  players: DEFAULT_PLAYERS,
  rules: DEFAULT_RULES,
  site: DEFAULT_SITE
};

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
    return r?.value ?? DEFAULT_CONTENT[key] ?? null;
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

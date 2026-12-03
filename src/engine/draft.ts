// Draft + series rules. Every function takes a state and returns a NEW state (or throws DraftError).
import type {
  DraftAction, DraftState, Game, HostSettings, MapDef, Preset, RandomizerConfig, Side, Step,
} from './types';
import { pick, randomPositions as rndPos, uid, type Rng } from './rng-helpers';
import { rollRules } from './randomizer';

export class DraftError extends Error {}
const fail = (msg: string): never => { throw new DraftError(msg); };
const other = (s: Side): Side => (s === 1 ? 2 : 1);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export type MapLookup = (id: string) => MapDef | undefined;

/* ---------------- presets ---------------- */

const P1B: Step = { side: 1, kind: 'ban' }, P2B: Step = { side: 2, kind: 'ban' };
const P1P: Step = { side: 1, kind: 'pick' }, P2P: Step = { side: 2, kind: 'pick' };

export const DEFAULT_PRESETS: Preset[] = [
  {
    id: 'arena-bo5', name: 'Arena Bo5', official: true, bestOf: 5,
    description: '2 bans + 2 picks each. The map left is game 1; if more than one is left the site draws one. Then the loser chooses.',
    steps: [P1B, P2B, P2P, P1P, P2B, P1B, P1P, P2P],
    turnSeconds: 90, onTimeout: 'random', decider: 'leftover', fillRandom: true, loserChooses: true, poolSize: 9,
  },
  {
    id: 'arena-bo5-rr', name: 'Arena Bo5 + map-rule randomizer', official: true, bestOf: 5,
    description: 'Same 8 steps on an 8-map pool; game 1 comes from the map-rule randomizer and its own pool.',
    steps: [P1B, P2B, P2P, P1P, P2B, P1B, P1P, P2P],
    turnSeconds: 90, onTimeout: 'random', decider: 'map_rule', fillRandom: true, loserChooses: true, poolSize: 8, rrConfigId: 'rr-default',
  },
  {
    id: 'arena-bo3', name: 'Arena Bo3', official: true, bestOf: 3,
    description: '1 pick each after 2 bans each; the site draws game 1 from what is left.',
    steps: [P1B, P2B, P2P, P1P, P2B, P1B],
    turnSeconds: 90, onTimeout: 'random', decider: 'leftover', fillRandom: true, loserChooses: true, poolSize: 7,
  },
  {
    id: 'arena-bo1', name: 'Bo1 ban-out', official: true, bestOf: 1,
    description: 'Players ban in turns until one map is left.',
    steps: [P1B, P2B, P1B, P2B, P1B, P2B], turnSeconds: 60, onTimeout: 'random', decider: 'leftover', fillRandom: true,
    loserChooses: false, poolSize: 7,
  },
  {
    id: 'blind-bo5', name: 'Blind bans Bo5', official: false, bestOf: 5,
    description: 'Both players ban at the same time (hidden), then 2 picks each, then the site draws game 1.',
    steps: [{ side: 3, kind: 'ban', hidden: true }, { side: 3, kind: 'ban', hidden: true }, P1P, P2P, P2P, P1P],
    turnSeconds: 60, onTimeout: 'random', decider: 'leftover', fillRandom: true, loserChooses: true, poolSize: 11,
  },
];

export function validatePreset(p: Preset): string[] {
  const errs: string[] = [];
  if (![1, 3, 5, 7, 9].includes(p.bestOf)) errs.push('Best of must be 1, 3, 5, 7 or 9.');
  if (!p.steps.length && p.decider !== 'map_rule') errs.push('Add at least one step.');
  p.steps.forEach((s, i) => {
    if (s.side === 3 && s.kind === 'pick') errs.push(`Step ${i + 1}: "both at once" only works for bans.`);
    if (s.hidden && s.kind === 'pick') errs.push(`Step ${i + 1}: hidden steps only work for bans.`);
  });
  return errs;
}

/** How many maps a pool needs so that every step can be played and Bo-N has enough maps. */
export function poolNeeds(p: Preset): { min: number; picks: number; bans: number } {
  let picks = 0, bans = 0;
  for (const s of p.steps) {
    const n = s.side === 3 ? 2 : 1;
    if (s.kind === 'pick') picks += n; else bans += n;
  }
  const deciderFromPool = p.decider === 'leftover' ? 1 : 0;
  return { min: picks + bans + deciderFromPool, picks, bans };
}

/** Maps the pool must hold so every step can be played AND there are enough maps for every game. */
export function requiredPool(p: Preset): number {
  const n = poolNeeds(p);
  const fromDecider = p.decider === 'leftover' ? 1 : 0;
  const gamesFromPool = p.fillRandom ? Math.max(n.picks + fromDecider, p.bestOf - (p.decider === 'map_rule' ? 1 : 0)) : n.picks + fromDecider;
  return n.bans + gamesFromPool;
}

/* ---------------- create / lobby ---------------- */

export interface CreateOpts {
  preset: Preset;
  names: { 1: string; 2: string };
  pool: string[];
  rrPool?: string[];
  rrConfig?: RandomizerConfig;
  setCode?: string;
  rrSetCode?: string;
  host?: HostSettings;
  tournament?: { id: string; matchId: string };
  title?: string;
}

export function createDraft(o: CreateOpts, now: number): DraftState {
  const errs = validatePreset(o.preset);
  if (errs.length) fail(errs[0]);
  if (new Set(o.pool).size !== o.pool.length) fail('The pool has the same map twice.');
  const required = requiredPool(o.preset);
  if (o.pool.length < required) fail(`This preset needs at least ${required} maps in the pool for Bo${o.preset.bestOf} (it has ${o.pool.length}).`);
  if (o.preset.decider === 'map_rule' && !(o.rrPool && o.rrPool.length)) fail('This preset uses the map-rule randomizer — add its pool (second set code).');
  return {
    id: uid('d'), version: 1, createdAt: now, updatedAt: now, title: o.title,
    preset: clone(o.preset), names: { 1: o.names[1] || 'Player 1', 2: o.names[2] || 'Player 2' },
    joined: { 1: false, 2: false }, ready: { 1: false, 2: false },
    pool: o.pool.slice(), rrPool: o.rrPool?.slice(), rrConfig: o.rrConfig ? clone(o.rrConfig) : undefined,
    setCode: o.setCode, rrSetCode: o.rrSetCode,
    status: 'lobby', stepIndex: 0, turnStartedAt: null, actions: [], games: [],
    host: o.host ?? { mode: 'agreed' }, tournament: o.tournament,
    log: [{ at: now, text: 'Draft created' }],
  };
}

const touch = (s: DraftState, now: number, text?: string) => {
  s.version++; s.updatedAt = now;
  if (text) s.log.push({ at: now, text });
};

export function join(st: DraftState, side: Side, now: number, name?: string): DraftState {
  const s = clone(st);
  if (name && name.trim() && s.status === 'lobby') s.names[side] = name.trim().slice(0, 32);
  if (!s.joined[side]) { s.joined[side] = true; touch(s, now, `${s.names[side]} joined`); }
  return s;
}

export function setReady(st: DraftState, side: Side, ready: boolean, now: number, rng: Rng, maps: MapLookup): DraftState {
  if (st.status !== 'lobby') fail('The draft has already started.');
  const s = clone(st);
  s.joined[side] = true;
  s.ready[side] = ready;
  touch(s, now, `${s.names[side]} is ${ready ? 'ready' : 'not ready'}`);
  if (s.ready[1] && s.ready[2]) {
    s.status = 'drafting'; s.stepIndex = 0; s.turnStartedAt = now;
    s.log.push({ at: now, text: 'Draft started' });
    runSystem(s, now, rng, maps);
  }
  return s;
}

/* ---------------- drafting ---------------- */

export function currentStep(s: DraftState): Step | null {
  return s.status === 'drafting' ? s.preset.steps[s.stepIndex] ?? null : null;
}

/** Maps no longer available to anyone (visible or hidden). */
function removed(s: DraftState): Set<string> {
  return new Set(s.actions.map((a) => a.mapId));
}

export function remaining(s: DraftState): string[] {
  const r = removed(s);
  for (const g of s.games) if (g.mapId) r.add(g.mapId);
  return s.pool.filter((m) => !r.has(m));
}

/** Whose turn it is: [1], [2], [1,2] (both still to act), or [] */
export function waitingFor(s: DraftState): Side[] {
  const st = currentStep(s);
  if (!st) return [];
  if (st.side === 0) return [];
  if (st.side === 3) return ([1, 2] as Side[]).filter((x) => !s.pendingBoth?.[x]);
  return [st.side as Side];
}

function hiddenRunEnd(steps: Step[], i: number): number {
  let j = i;
  while (j + 1 < steps.length && steps[j + 1].hidden) j++;
  return j;
}

export function isRevealed(s: DraftState, a: DraftAction): boolean {
  if (!a.hidden) return true;
  if (s.status !== 'drafting') return true;
  return s.stepIndex > hiddenRunEnd(s.preset.steps, a.step);
}

export function act(st: DraftState, side: Side, mapId: string, now: number, rng: Rng, maps: MapLookup, auto?: 'timeout'): DraftState {
  const step = currentStep(st);
  if (!step) fail('No draft step is waiting.');
  if (!waitingFor(st).includes(side)) fail(`It is not ${st.names[side]}'s turn.`);
  if (!st.pool.includes(mapId)) fail('That map is not in this pool.');
  const s = clone(st);
  const r = removed(s);
  if (r.has(mapId)) {
    // a hidden ban by the other player in the same blind run may target the same map — allowed, just wasted
    const hit = s.actions.filter((a) => a.mapId === mapId);
    const okDup = step!.kind === 'ban' && step!.hidden && hit.every((a) => a.hidden && a.side !== side && !isRevealed(s, a));
    if (!okDup) fail('That map is already banned or picked.');
  }
  if (step!.side === 3) {
    s.pendingBoth = { ...(s.pendingBoth ?? {}), [side]: mapId };
    touch(s, now, auto ? `${s.names[side]} ran out of time — the site chose for them` : undefined);
    if (s.pendingBoth[1] && s.pendingBoth[2]) {
      for (const x of [1, 2] as Side[]) {
        s.actions.push({ step: s.stepIndex, side: x, kind: step!.kind, mapId: s.pendingBoth[x]!, hidden: step!.hidden, at: now, auto });
      }
      s.pendingBoth = undefined;
      advance(s, now, rng, maps);
    }
    return s;
  }
  s.actions.push({ step: s.stepIndex, side, kind: step!.kind, mapId, hidden: step!.hidden, at: now, auto });
  touch(s, now, auto ? `${s.names[side]} ran out of time — the site chose for them` : undefined);
  advance(s, now, rng, maps);
  return s;
}

function advance(s: DraftState, now: number, rng: Rng, maps: MapLookup) {
  s.stepIndex++;
  s.turnStartedAt = now;
  runSystem(s, now, rng, maps);
}

function runSystem(s: DraftState, now: number, rng: Rng, maps: MapLookup) {
  while (s.status === 'drafting') {
    const st = s.preset.steps[s.stepIndex];
    if (!st) { finishDraft(s, now, rng, maps); return; }
    if (st.side !== 0) return;
    const left = remaining(s);
    if (!left.length) { s.stepIndex++; continue; }
    const m = pick(rng, left);
    s.actions.push({ step: s.stepIndex, side: 0, kind: st.kind, mapId: m, auto: 'system', at: now });
    s.log.push({ at: now, text: `The site ${st.kind === 'ban' ? 'banned' : 'picked'} ${maps(m)?.name ?? m} at random` });
    s.stepIndex++;
    s.turnStartedAt = now;
  }
}

/** Called by anyone once the turn timer ran out; the server re-checks the clock. */
export function timeout(st: DraftState, now: number, rng: Rng, maps: MapLookup, graceMs = 1500): DraftState {
  const step = currentStep(st);
  if (!step || !st.preset.turnSeconds || st.preset.onTimeout !== 'random' || st.turnStartedAt == null) fail('Nothing to time out.');
  if (now < st.turnStartedAt! + st.preset.turnSeconds * 1000 + graceMs) fail('There is still time left.');
  let s = st;
  for (const side of waitingFor(st)) {
    const left = remaining(s).filter((m) => !(s.pendingBoth && Object.values(s.pendingBoth).includes(m)));
    if (!left.length) break;
    s = act(s, side, pick(rng, left), now, rng, maps, 'timeout');
  }
  return s;
}

/* ---------------- after the draft: build the series ---------------- */

export function picksOf(s: DraftState): DraftAction[] {
  return s.actions.filter((a) => a.kind === 'pick');
}

function finishDraft(s: DraftState, now: number, rng: Rng, maps: MapLookup) {
  s.status = 'series';
  s.turnStartedAt = null;
  const p = s.preset;
  const games: Game[] = [];
  let left = remaining(s);
  const swap = s.host?.mode === 'swap' && (s.host.swap220?.length ?? 0) > 0;

  if (swap) {
    games.push({ n: 1, mapId: null, source: 'host_swap_220', chooser: 1, pickedBy: 0, positionChooser: 2, host: 2 });
    s.log.push({ at: now, text: `Host swap: ${s.names[1]} chooses one of the 220 maps for game 1, ${s.names[2]} hosts it` });
  } else if (p.decider === 'leftover') {
    if (left.length) {
      const m = pick(rng, left);
      left = left.filter((x) => x !== m);
      games.push({ n: 1, mapId: m, source: 'decider', chooser: 0, pickedBy: 0, positionChooser: 0, positions: rndPos(rng, maps(m)) });
      s.log.push({ at: now, text: left.length + 1 > 1 ? `The site drew ${maps(m)?.name ?? m} from the ${left.length + 1} maps left — game 1` : `${maps(m)?.name ?? m} is the map left — game 1` });
    }
  } else if (p.decider === 'map_rule' && s.rrConfig && s.rrPool?.length) {
    const pool = s.rrPool.map((id) => maps(id)).filter(Boolean) as MapDef[];
    const r = rollRules(rng, s.rrConfig, pool);
    games.push({ n: 1, mapId: r.mapId, source: 'map_rule', chooser: 0, pickedBy: 0, positionChooser: 0, rules: r, positions: r.positions });
    s.log.push({ at: now, text: `Map-rule randomizer rolled ${maps(r.mapId)?.name ?? r.mapId} for game 1` });
  }

  // extra maps when picks + game 1 are not enough for best-of
  const have = games.length + picksOf(s).length;
  if (p.fillRandom && have < p.bestOf) {
    for (let i = have; i < p.bestOf && left.length; i++) {
      const m = pick(rng, left);
      left = left.filter((x) => x !== m);
      s.actions.push({ step: -1, side: 0, kind: 'pick', mapId: m, auto: 'system', at: now });
      s.log.push({ at: now, text: `Not enough picks for Bo${p.bestOf}: the site added ${maps(m)?.name ?? m}` });
    }
  }

  if (!games.length) {
    // no decider: game 1 is a random drafted map (nobody chose it)
    const dm = draftedMaps(s);
    if (dm.length) {
      const m = pick(rng, dm);
      games.push({ n: 1, mapId: m, source: 'pick', chooser: 0, pickedBy: pickedBy(s, m), positionChooser: 0, positions: rndPos(rng, maps(m)) });
    }
  }
  if (!swap) for (const g of games) g.host = s.host?.host ?? 0;
  s.games = games;
  s.log.push({ at: now, text: 'Draft finished — the series starts' });
}

export function draftedMaps(s: DraftState): string[] {
  return s.actions.filter((a) => a.kind === 'pick').map((a) => a.mapId);
}

function pickedBy(s: DraftState, mapId: string): Side | 0 {
  const a = s.actions.find((x) => x.kind === 'pick' && x.mapId === mapId);
  return (a?.side ?? 0) as Side | 0;
}

export function unplayedDrafted(s: DraftState): string[] {
  // the host-swap 220 game may repeat a drafted map: it does not use that drafted map up
  const played = new Set(s.games.filter((g) => g.source !== 'host_swap_220').map((g) => g.mapId).filter(Boolean));
  return draftedMaps(s).filter((m) => !played.has(m));
}

export function score(s: DraftState): { 1: number; 2: number; draws: number } {
  const sc = { 1: 0, 2: 0, draws: 0 };
  for (const g of s.games) {
    if (g.result === 'draw') { sc[1] += 0.5; sc[2] += 0.5; sc.draws++; }
    else if (g.result) sc[g.result] += 1;
  }
  return sc;
}

export function seriesOver(s: DraftState, playAll = false): boolean {
  const done = s.games.filter((g) => g.result).length;
  if (done >= s.preset.bestOf) return true;
  if (playAll) return false;
  const sc = score(s);
  const half = s.preset.bestOf / 2;
  return sc[1] > half || sc[2] > half;
}

export function seriesWinner(s: DraftState): Side | 'draw' | null {
  if (!seriesOver(s)) return null;
  const sc = score(s);
  return sc[1] === sc[2] ? 'draw' : sc[1] > sc[2] ? 1 : 2;
}

export function currentGame(s: DraftState): Game | null {
  return s.games.find((g) => !g.result) ?? null;
}

/** Player (or swap rule) chooses a map for the current game. */
export function chooseMap(st: DraftState, side: Side, mapId: string, now: number, maps: MapLookup): DraftState {
  if (st.status !== 'series') fail('The series is not running.');
  const s = clone(st);
  const g = currentGame(s);
  if (!g || g.mapId) fail('There is no map to choose now.');
  if (g!.chooser !== side) fail(`${s.names[g!.chooser as Side] ?? 'The other player'} chooses this map.`);
  if (g!.source === 'host_swap_220') {
    if (!s.host?.swap220?.includes(mapId)) fail('Choose one of the 220 maps.');
  } else if (g!.source === 'replay') {
    if (!draftedMaps(s).includes(mapId)) fail('Choose one of the drafted maps.');
  } else if (!unplayedDrafted(s).includes(mapId)) fail('Choose one of the drafted maps that has not been played.');
  g!.mapId = mapId;
  if (g!.source !== 'host_swap_220') g!.pickedBy = pickedBy(s, mapId);
  if (s.host?.mode === 'swap' && g!.source !== 'host_swap_220') g!.host = g!.pickedBy ? other(g!.pickedBy as Side) : other(side);
  touch(s, now, `${s.names[side]} chose ${maps(mapId)?.name ?? mapId} for game ${g!.n}`);
  return s;
}

/** The player who did NOT choose the map picks a start position. */
export function choosePosition(st: DraftState, side: Side, position: string, now: number, maps: MapLookup): DraftState {
  const s = clone(st);
  const g = currentGame(s);
  if (!g || !g.mapId) fail('Choose the map first.');
  if (g!.positions) fail('Positions are already set.');
  if (g!.positionChooser !== side) fail('The other player chooses the position on this map.');
  const all = maps(g!.mapId!)?.positions?.length ? maps(g!.mapId!)!.positions : ['Position 1', 'Position 2'];
  if (!all.includes(position)) fail('Unknown position.');
  const rest = all.filter((p) => p !== position);
  g!.positions = side === 1 ? { 1: position, 2: rest[0] } : { 1: rest[0], 2: position };
  touch(s, now, `${s.names[side]} takes ${position} on game ${g!.n}`);
  return s;
}

export function report(st: DraftState, side: Side, result: Side | 'draw', now: number, capReached = false): DraftState {
  if (st.status !== 'series') fail('The series is not running.');
  if (result !== 1 && result !== 2 && result !== 'draw') fail('Unknown result.');
  const s = clone(st);
  const g = currentGame(s);
  if (!g || !g.mapId) fail('There is no game to report.');
  if (g!.report && !g!.disputed) fail('This game is already reported — waiting for the other player.');
  g!.report = { by: side, result, at: now, capReached };
  g!.disputed = false;
  const txt = result === 'draw' ? 'a draw' : `${s.names[result]} won`;
  touch(s, now, `${s.names[side]} reported game ${g!.n}: ${txt}`);
  return s;
}

export function confirm(st: DraftState, side: Side, agree: boolean, now: number, rng: Rng, maps: MapLookup, playAll = false): DraftState {
  if (st.status !== 'series') fail('The series is not running.');
  const s = clone(st);
  const g = currentGame(s);
  if (!g?.report) fail('Nothing to confirm.');
  if (g!.report!.by === side) fail('The other player has to confirm your report.');
  if (!agree) {
    g!.disputed = true;
    s.status = 'stopped';
    s.stopReason = `${s.names[side]} disagreed with the result of game ${g!.n}`;
    touch(s, now, s.stopReason);
    return s;
  }
  g!.result = g!.report!.result;
  touch(s, now, `Game ${g!.n} confirmed`);
  nextGame(s, now, rng, maps, playAll);
  return s;
}

/** Organizer / admin sets a game result directly (tournaments) — also resumes a stopped series. */
export function setResult(st: DraftState, gameIndex: number, result: Side | 'draw' | null, by: string, now: number, rng: Rng, maps: MapLookup, playAll = false): DraftState {
  const s = clone(st);
  const g = s.games[gameIndex];
  if (!g) fail('No such game.');
  if (result === null) { // remove this game's result and every later game
    s.games = s.games.slice(0, gameIndex + 1);
    delete g!.result; delete g!.report; g!.disputed = false;
    s.status = 'series';
    touch(s, now, `${by} cleared the result of game ${g!.n}`);
    return s;
  }
  g!.result = result; g!.report = { by: 1, result, at: now }; g!.disputed = false; g!.editedBy = by;
  s.games = s.games.slice(0, gameIndex + 1);
  s.status = 'series'; s.stopReason = undefined;
  touch(s, now, `${by} set game ${g!.n}: ${result === 'draw' ? 'draw' : s.names[result] + ' won'}`);
  nextGame(s, now, rng, maps, playAll);
  return s;
}

function nextGame(s: DraftState, now: number, rng: Rng, maps: MapLookup, playAll: boolean) {
  if (seriesOver(s, playAll)) {
    s.status = 'done';
    const w = seriesWinner(s);
    const sc = score(s);
    s.log.push({ at: now, text: w === 'draw' || w === null ? `Series ends ${sc[1]}–${sc[2]}` : `${s.names[w]} wins the series ${sc[1]}–${sc[2]}` });
    return;
  }
  const last = s.games[s.games.length - 1];
  let chooser: Side;
  if (last.result === 'draw') chooser = last.chooser ? other(last.chooser as Side) : (rng() < 0.5 ? 1 : 2);
  else chooser = other(last.result as Side);
  const n = s.games.length + 1;
  const pool = unplayedDrafted(s);
  if (!pool.length) {
    // ran out of drafted maps (should not happen with a full preset): loser may replay any drafted map
    s.games.push({ n, mapId: null, source: 'replay', chooser, positionChooser: other(chooser) });
    return;
  }
  const g: Game = { n, mapId: null, source: 'loser', chooser, positionChooser: other(chooser) };
  if (!s.preset.loserChooses) { g.mapId = pick(rng, pool); g.chooser = 0; g.positionChooser = 0; g.positions = rndPos(rng, maps(g.mapId)); }
  else if (pool.length === 1) { g.mapId = pool[0]; }
  if (g.mapId) {
    g.pickedBy = pickedBy(s, g.mapId);
    g.host = s.host?.mode === 'swap' ? (g.pickedBy ? other(g.pickedBy as Side) : other(chooser)) : (s.host?.host ?? 0);
  }
  s.games.push(g);
}

/** What one viewer may see (hides blind choices until they are revealed). */
export function publicView(s: DraftState, viewer: Side | 0): DraftState {
  const v = clone(s);
  v.actions = v.actions.map((a) => (isRevealed(s, a) || a.side === viewer ? a : { ...a, mapId: '?' }));
  if (s.pendingBoth) {
    const pb: { 1?: string; 2?: string } = {};
    for (const x of [1, 2] as Side[]) if (s.pendingBoth[x]) pb[x] = x === viewer ? s.pendingBoth[x] : '?';
    v.pendingBoth = pb;
  }
  return v;
}

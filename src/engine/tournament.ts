// Tournament formats, bracket resolution, standings with tie-break chains, P1/P2 sides.
import type { Entrant, HistoryEntry, PlayerAlias, Match, MatchRef, Side, Stage, TieBreak, Tournament } from './types';
import { shuffle, type Rng } from './rng';

export const FORMATS: { id: Stage['format']; name: string; help: string }[] = [
  { id: 'arena_rr', name: 'Arena round robin', help: 'Everyone plays everyone once (Bo5). Each game won = 1 point, draw = ½. Ties: +½ to the head-to-head winner, then fewer games lost, then a Bo1 playoff on a 220 map.' },
  { id: 'round_robin', name: 'Round robin', help: 'Everyone plays everyone (once or twice). Choose how points are counted.' },
  { id: 'single_elim', name: 'Single elimination', help: 'Lose once and you are out. Byes for missing players.' },
  { id: 'double_elim', name: 'Double elimination', help: 'Lose twice and you are out: winners and losers brackets, then a grand final.' },
  { id: 'swiss', name: 'Swiss', help: 'Fixed number of rounds; each round pairs players with the same score who have not met.' },
  { id: 'groups', name: 'Groups + playoffs', help: 'Round-robin groups, then the best of each group play an elimination bracket.' },
];

export const TIEBREAK_NAMES: Record<TieBreak, string> = {
  h2h_half: '+½ to the head-to-head winner',
  h2h_table: 'Head-to-head results among tied players',
  fewer_losses: 'Fewer games lost',
  game_diff: 'Game difference',
  games_won: 'More games won',
  series_wins: 'More series won',
  buchholz: 'Opponents’ points (Buchholz)',
  seed: 'Better seed',
};

export function defaultStage(format: Stage['format'], id = 's1'): Stage {
  const base: Stage = {
    id, name: 'Main stage', format, bestOf: 5, presetId: 'arena-bo5',
    scoring: { mode: 'per_game', win: 1, draw: 0.5, loss: 0 },
    tiebreaks: ['h2h_half', 'fewer_losses'],
  };
  if (format === 'round_robin') return { ...base, scoring: { mode: 'per_series', win: 3, draw: 1, loss: 0 }, tiebreaks: ['h2h_table', 'game_diff', 'games_won'] };
  if (format === 'swiss') return { ...base, swissRounds: 5, scoring: { mode: 'per_series', win: 1, draw: 0.5, loss: 0 }, tiebreaks: ['buchholz', 'game_diff', 'h2h_table'] };
  if (format === 'groups') return { ...base, name: 'Groups', groupCount: 2, advance: 2, playoffFormat: 'single_elim', scoring: { mode: 'per_game', win: 1, draw: 0.5, loss: 0 } };
  if (format === 'single_elim' || format === 'double_elim') return { ...base, name: 'Bracket', thirdPlace: false, grandFinalReset: true, tiebreaks: [] };
  return base;
}

/* ---------------- generation ---------------- */

const mk = (stage: string, bracket: Match['bracket'], round: number, order: number, bestOf: number, extra: Partial<Match> = {}): Match => ({
  id: `${stage}-${bracket}${round}-${order}`, stage, bracket, round, order, bestOf, games: [], scoreA: 0, scoreB: 0, status: 'waiting', ...extra,
});

export function seedOrder(size: number): number[] {
  let o = [1, 2];
  while (o.length < size) {
    const n = o.length * 2 + 1;
    o = o.flatMap((s) => [s, n - s]);
  }
  return o;
}

function elimSize(n: number) { let s = 1; while (s < n) s *= 2; return Math.max(2, s); }

export function genSingleElim(stage: Stage, ids: string[]): Match[] {
  const size = elimSize(ids.length), R = Math.log2(size);
  const order = seedOrder(size);
  const out: Match[] = [];
  for (let i = 0; i < size / 2; i++) {
    const a = ids[order[2 * i] - 1] ?? null, b = ids[order[2 * i + 1] - 1] ?? null;
    out.push(mk(stage.id, 'W', 1, i, R === 1 ? stage.finalBestOf ?? stage.bestOf : stage.bestOf, { a, b }));
  }
  for (let r = 2; r <= R; r++) for (let i = 0; i < size / 2 ** r; i++) {
    out.push(mk(stage.id, 'W', r, i, r === R ? stage.finalBestOf ?? stage.bestOf : stage.bestOf, {
      srcA: { match: `${stage.id}-W${r - 1}-${2 * i}`, take: 'winner' }, srcB: { match: `${stage.id}-W${r - 1}-${2 * i + 1}`, take: 'winner' },
    }));
  }
  if (stage.thirdPlace && R >= 2) out.push(mk(stage.id, '3rd', R, 0, stage.bestOf, {
    srcA: { match: `${stage.id}-W${R - 1}-0`, take: 'loser' }, srcB: { match: `${stage.id}-W${R - 1}-1`, take: 'loser' },
  }));
  return out;
}

export function genDoubleElim(stage: Stage, ids: string[]): Match[] {
  const out = genSingleElim({ ...stage, thirdPlace: false, finalBestOf: stage.bestOf }, ids);
  const size = elimSize(ids.length), R = Math.log2(size);
  const W = (r: number, i: number) => `${stage.id}-W${r}-${i}`;
  const L = (r: number, i: number) => `${stage.id}-L${r}-${i}`;
  let lr = 0;
  for (let k = 1; k <= R - 1; k++) {
    const count = size / 2 ** (k + 1);
    lr++;
    for (let i = 0; i < count; i++) {
      const srcA: MatchRef = k === 1 ? { match: W(1, 2 * i), take: 'loser' } : { match: L(lr - 1, 2 * i), take: 'winner' };
      const srcB: MatchRef = k === 1 ? { match: W(1, 2 * i + 1), take: 'loser' } : { match: L(lr - 1, 2 * i + 1), take: 'winner' };
      out.push(mk(stage.id, 'L', lr, i, stage.bestOf, { srcA, srcB }));
    }
    lr++;
    for (let i = 0; i < count; i++) {
      const drop = k % 2 ? count - 1 - i : i; // cross the drops to avoid quick rematches
      out.push(mk(stage.id, 'L', lr, i, stage.bestOf, { srcA: { match: L(lr - 1, i), take: 'winner' }, srcB: { match: W(k + 1, drop), take: 'loser' } }));
    }
  }
  const gfB: MatchRef = R === 1 ? { match: W(1, 0), take: 'loser' } : { match: L(lr, 0), take: 'winner' };
  out.push(mk(stage.id, 'GF', 1, 0, stage.finalBestOf ?? stage.bestOf, { srcA: { match: W(R, 0), take: 'winner' }, srcB: gfB }));
  if (stage.grandFinalReset) out.push(mk(stage.id, 'GF2', 1, 0, stage.finalBestOf ?? stage.bestOf, { note: 'Only played if the lower-bracket player wins the grand final' }));
  return out;
}

/** Circle method. Returns rounds of pairs (null = bye). */
export function roundRobinPairs(ids: string[]): [string | null, string | null][][] {
  const list: (string | null)[] = ids.slice();
  if (list.length % 2) list.push(null);
  const n = list.length, rounds: [string | null, string | null][][] = [];
  const arr = list.slice();
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string | null, string | null][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i], b = arr[n - 1 - i];
      pairs.push(r % 2 && i === 0 ? [b, a] : [a, b]);
    }
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop()!);
  }
  return rounds;
}

export function genRoundRobin(stage: Stage, ids: string[], group?: number): Match[] {
  const out: Match[] = [];
  const rounds = roundRobinPairs(ids);
  const legs = stage.doubleRound ? 2 : 1;
  for (let leg = 0; leg < legs; leg++) rounds.forEach((pairs, r) => {
    let o = 0;
    for (const [x, y] of pairs) {
      if (!x || !y) continue;
      const [a, b] = leg ? [y, x] : [x, y];
      const rr = leg * rounds.length + r + 1;
      out.push(mk(stage.id, 'RR', rr, o++, stage.bestOf, { a, b, group, id: `${stage.id}-G${group ?? 0}R${rr}-${o}` }));
    }
  });
  return out;
}

export function genGroups(stage: Stage, ids: string[]): Match[] {
  const g = Math.max(1, stage.groupCount ?? 2);
  const groups: string[][] = Array.from({ length: g }, () => []);
  ids.forEach((id, i) => { const row = Math.floor(i / g); const col = row % 2 ? g - 1 - (i % g) : i % g; groups[col].push(id); });
  return groups.flatMap((list, gi) => genRoundRobin(stage, list, gi));
}

export function groupMembers(t: Tournament, stage: Stage): string[][] {
  const ms = t.matches.filter((m) => m.stage === stage.id);
  const n = Math.max(1, ...ms.map((m) => (m.group ?? 0) + 1));
  const out: string[][] = Array.from({ length: n }, () => []);
  for (const m of ms) for (const x of [m.a, m.b]) if (x && !out[m.group ?? 0].includes(x)) out[m.group ?? 0].push(x);
  return out;
}

export function genSwissRound(t: Tournament, stage: Stage, rng: Rng): Match[] {
  const ms = t.matches.filter((m) => m.stage === stage.id);
  const round = Math.max(0, ...ms.map((m) => m.round)) + 1;
  const active = t.entrants.filter((e) => !e.dropped).map((e) => e.id);
  const table = standings(t, stage, active);
  const order = table.map((r) => r.id);
  const met = new Set(ms.flatMap((m) => (m.a && m.b ? [`${m.a}|${m.b}`, `${m.b}|${m.a}`] : [])));
  const hadBye = new Set(ms.filter((m) => m.status === 'bye').map((m) => m.a ?? m.b));
  let pool = order.slice();
  const out: Match[] = [];
  if (pool.length % 2) {
    const byeId = [...pool].reverse().find((x) => !hadBye.has(x)) ?? pool[pool.length - 1];
    pool = pool.filter((x) => x !== byeId);
    out.push(mk(stage.id, 'SW', round, 999, stage.bestOf, { a: byeId, b: null, status: 'bye', winner: 'a', note: 'Bye (counts as a win)' }));
  }
  const pairs: [string, string][] = [];
  const solve = (left: string[]): boolean => {
    if (!left.length) return true;
    const [x, ...rest] = left;
    for (const y of rest) {
      if (met.has(`${x}|${y}`)) continue;
      pairs.push([x, y]);
      if (solve(rest.filter((z) => z !== y))) return true;
      pairs.pop();
    }
    return false;
  };
  if (!solve(pool)) { pairs.length = 0; const p = shuffle(rng, pool); for (let i = 0; i + 1 < p.length; i += 2) pairs.push([p[i], p[i + 1]]); }
  pairs.forEach(([a, b], i) => out.push(mk(stage.id, 'SW', round, i, stage.bestOf, { a, b })));
  return out;
}

export function generateStage(t: Tournament, stage: Stage, ids: string[], rng: Rng): Match[] {
  switch (stage.format) {
    case 'single_elim': return genSingleElim(stage, ids);
    case 'double_elim': return genDoubleElim(stage, ids);
    case 'round_robin': case 'arena_rr': return genRoundRobin(stage, ids);
    case 'groups': return genGroups(stage, ids);
    case 'swiss': return genSwissRound({ ...t, matches: t.matches }, stage, rng);
  }
}

/* ---------------- results + bracket flow ---------------- */

export function matchResult(m: Match): { winnerId: string | null; loserId: string | null } {
  if (m.winner === 'a') return { winnerId: m.a ?? null, loserId: m.b ?? null };
  if (m.winner === 'b') return { winnerId: m.b ?? null, loserId: m.a ?? null };
  return { winnerId: null, loserId: null };
}

/** Fill bracket slots from finished matches, auto-advance byes. Call after every change. */
export function resolve(t: Tournament): Tournament {
  const byId = new Map(t.matches.map((m) => [m.id, m]));
  let changed = true, guard = 0;
  while (changed && guard++ < 200) {
    changed = false;
    for (const m of t.matches) {
      if (m.status === 'done' || m.forfeit) continue;
      for (const k of ['A', 'B'] as const) {
        const src = k === 'A' ? m.srcA : m.srcB;
        const key = k === 'A' ? 'a' : 'b';
        if (!src || m[key] !== undefined) continue;
        const sm = byId.get(src.match);
        if (!sm || (sm.status !== 'done' && sm.status !== 'bye')) continue;
        const r = matchResult(sm);
        m[key] = src.take === 'winner' ? r.winnerId : r.loserId;
        changed = true;
      }
      if (m.bracket === 'GF2') continue;
      const known = (m.srcA ? m.a !== undefined : true) && (m.srcB ? m.b !== undefined : true);
      if (!known) continue;
      if (m.status === 'waiting' || m.status === 'bye') {
        if (m.a && m.b) { m.status = 'ready'; changed = true; }
        else if (m.status !== 'bye') { m.status = 'bye'; m.winner = m.a ? 'a' : m.b ? 'b' : null; changed = true; }
      }
    }
    // grand final reset: only if the lower-bracket player won GF
    const gf = t.matches.find((m) => m.bracket === 'GF'), gf2 = t.matches.find((m) => m.bracket === 'GF2');
    if (gf && gf2 && gf.status === 'done' && gf2.status === 'waiting') {
      const lbChamp = gf.srcB ? matchResult(byId.get(gf.srcB.match)!).winnerId : null;
      if (lbChamp && matchResult(gf).winnerId === lbChamp) { gf2.a = gf.a; gf2.b = gf.b; gf2.sidesSet = gf.sidesSet; gf2.sideReason = gf.sideReason; gf2.status = 'ready'; changed = true; }
      else { gf2.status = 'bye'; gf2.winner = null; gf2.note = 'Not needed — the upper-bracket player won'; changed = true; }
    }
  }
  return t;
}

/** After a finished result is changed: clear later bracket slots that depended on it (only matches not played yet).
 *  Returns the ids of later matches that were ALREADY played and now may be wrong (organizer should check them). */
export function resetDownstream(t: Tournament, matchId: string): string[] {
  const warn: string[] = [];
  for (const m of t.matches) {
    for (const k of ['A', 'B'] as const) {
      const src = k === 'A' ? m.srcA : m.srcB;
      if (src?.match !== matchId) continue;
      const played = m.status === 'done' || m.status === 'live' || !!m.draftId || m.games.length > 0;
      if (played) { warn.push(m.id); continue; }
      if (k === 'A') m.a = undefined; else m.b = undefined;
      m.status = 'waiting'; m.winner = null; m.sidesSet = false; m.sideReason = undefined;
      warn.push(...resetDownstream(t, m.id).filter((x) => x !== m.id));
    }
  }
  return warn;
}

export function applyGames(m: Match, games: Match['games'], bestOf: number, playAll = false, elimination = false): Match {
  m.games = games;
  let a = 0, b = 0;
  for (const g of games) { if (g.result === 'draw') { a += 0.5; b += 0.5; } else if (g.result === 1) a++; else if (g.result === 2) b++; }
  m.scoreA = a; m.scoreB = b;
  const half = bestOf / 2;
  const over = games.length >= bestOf || (!playAll && (a > half || b > half));
  if (over) {
    if (a === b && elimination) { m.winner = null; m.status = 'live'; m.note = 'Level after all games — play a tie-break game on a random 220 map'; }
    else { m.winner = a === b ? 'draw' : a > b ? 'a' : 'b'; m.status = 'done'; }
  } else { m.winner = null; m.status = games.length ? 'live' : m.status === 'live' ? 'ready' : m.status; }
  return m;
}

/* ---------------- standings ---------------- */

export interface Row {
  id: string; name: string; played: number;
  sW: number; sD: number; sL: number;      // series
  gW: number; gD: number; gL: number;      // games
  points: number; bonus: number; buchholz: number;
  notes: string[]; place: number; tiedForPlayoff?: boolean; tieGroup?: number;
}

export function standings(t: Tournament, stage: Stage, onlyIds?: string[], group?: number): Row[] {
  const ms = t.matches.filter((m) => m.stage === stage.id && m.bracket !== 'PO' && (group === undefined || m.group === group));
  const ids = onlyIds ?? Array.from(new Set(ms.flatMap((m) => [m.a, m.b]).filter(Boolean) as string[]));
  const name = (id: string) => t.entrants.find((e) => e.id === id)?.name ?? id;
  const rows = new Map<string, Row>(ids.map((id) => [id, { id, name: name(id), played: 0, sW: 0, sD: 0, sL: 0, gW: 0, gD: 0, gL: 0, points: 0, bonus: 0, buchholz: 0, notes: [], place: 0 }]));
  const sc = stage.scoring;
  for (const m of ms) {
    if (m.status === 'bye' && (m.a || m.b) && stage.format === 'swiss') {
      const r = rows.get((m.a ?? m.b)!); if (r) { r.sW++; r.played++; r.points += sc.mode === 'per_series' ? sc.win : sc.win * Math.ceil(m.bestOf / 2); }
      continue;
    }
    if (m.status !== 'done' || !m.a || !m.b) continue;
    const A = rows.get(m.a), B = rows.get(m.b);
    if (!A || !B) continue;
    A.played++; B.played++;
    for (const g of m.games) {
      if (g.result === 'draw') { A.gD++; B.gD++; } else if (g.result === 1) { A.gW++; B.gL++; } else if (g.result === 2) { B.gW++; A.gL++; }
    }
    if (m.winner === 'a') { A.sW++; B.sL++; } else if (m.winner === 'b') { B.sW++; A.sL++; } else { A.sD++; B.sD++; }
  }
  for (const r of rows.values()) {
    r.points = sc.mode === 'per_game' ? r.gW * sc.win + r.gD * sc.draw + r.gL * sc.loss : r.sW * sc.win + r.sD * sc.draw + r.sL * sc.loss;
  }
  for (const r of rows.values()) {
    r.buchholz = ms.filter((m) => m.status === 'done' && (m.a === r.id || m.b === r.id))
      .reduce((s, m) => s + (rows.get(m.a === r.id ? m.b! : m.a!)?.points ?? 0), 0);
  }
  const all = Array.from(rows.values());
  const seedOf = (id: string) => t.entrants.find((e) => e.id === id)?.seed ?? 999;

  const h2h = (x: string, y: string) => ms.filter((m) => m.status === 'done' && ((m.a === x && m.b === y) || (m.a === y && m.b === x)));
  const seriesWinsAmong = (id: string, group: string[]) => group.reduce((s, o) => s + (o === id ? 0 : h2h(id, o).filter((m) => (m.a === id && m.winner === 'a') || (m.b === id && m.winner === 'b')).length), 0);
  const h2hPointsAmong = (id: string, group: string[]) => group.reduce((s, o) => s + (o === id ? 0 : h2h(id, o).reduce((p, m) => p + (((m.a === id && m.winner === 'a') || (m.b === id && m.winner === 'b')) ? sc.mode === 'per_series' ? sc.win : 1 : m.winner === 'draw' ? (sc.mode === 'per_series' ? sc.draw : 0.5) : 0), 0)), 0);

  const key = (tb: TieBreak, r: Row, group: string[]): number => {
    switch (tb) {
      case 'h2h_half': return 0.5 * seriesWinsAmong(r.id, group);
      case 'h2h_table': return h2hPointsAmong(r.id, group);
      case 'fewer_losses': return -r.gL;
      case 'game_diff': return r.gW - r.gL;
      case 'games_won': return r.gW;
      case 'series_wins': return r.sW;
      case 'buchholz': return r.buchholz;
      case 'seed': return -seedOf(r.id);
    }
  };

  let tieId = 0;
  const rank = (group: Row[], chain: TieBreak[]): Row[] => {
    if (group.length <= 1 || !chain.length) {
      if (group.length > 1) { const id = ++tieId; group.forEach((r) => { r.tiedForPlayoff = true; r.tieGroup = id; }); }
      return group;
    }
    const [tb, ...rest] = chain;
    const ids2 = group.map((r) => r.id);
    const k = new Map(group.map((r) => [r.id, key(tb, r, ids2)]));
    const sorted = group.slice().sort((x, y) => k.get(y.id)! - k.get(x.id)!);
    const out: Row[] = [];
    for (let i = 0; i < sorted.length;) {
      let j = i;
      while (j + 1 < sorted.length && k.get(sorted[j + 1].id) === k.get(sorted[i].id)) j++;
      const sub = sorted.slice(i, j + 1);
      if (sub.length < group.length) {
        if (tb === 'h2h_half') for (const r of sub) { const b = k.get(r.id)!; if (b) { r.bonus += b; r.notes.push(`+${b === 0.5 ? '½' : b} head-to-head`); } }
        else if (sub.length === 1 && sorted.length > 1) sub[0].notes.push(TIEBREAK_NAMES[tb]);
      }
      out.push(...(sub.length > 1 ? rank(sub, sub.length < group.length && tb.startsWith('h2h') ? chain : rest) : sub));
      i = j + 1;
    }
    return out;
  };

  const byPts = all.sort((x, y) => y.points - x.points);
  const result: Row[] = [];
  for (let i = 0; i < byPts.length;) {
    let j = i;
    while (j + 1 < byPts.length && byPts[j + 1].points === byPts[i].points) j++;
    result.push(...rank(byPts.slice(i, j + 1), stage.tiebreaks));
    i = j + 1;
  }
  // places (tied-for-playoff rows share a place until the playoff is played)
  const setPlaces = () => result.forEach((r, i) => { r.place = i > 0 && r.tiedForPlayoff && result[i - 1].tieGroup === r.tieGroup ? result[i - 1].place : i + 1; });
  setPlaces();
  // a finished playoff (bracket PO) decides tied players
  const po = t.matches.filter((m) => m.stage === stage.id && m.bracket === 'PO' && m.status === 'done');
  for (const m of po) {
    const w = matchResult(m).winnerId, l = matchResult(m).loserId;
    const iw = result.findIndex((r) => r.id === w), il = result.findIndex((r) => r.id === l);
    if (iw < 0 || il < 0 || !result[iw].tieGroup || result[iw].tieGroup !== result[il].tieGroup) continue; // only inside one tie group
    if (iw > il) { const [rw] = result.splice(iw, 1); result.splice(il, 0, rw); }
    const g = result[Math.min(iw, il)].tieGroup;
    const played = po.filter((x) => [x.a, x.b].every((id) => result.find((r) => r.id === id)?.tieGroup === g));
    const members = result.filter((r) => r.tieGroup === g);
    // the group is settled once every pair in it has played its playoff
    if (played.length >= (members.length * (members.length - 1)) / 2) for (const r of members) r.tiedForPlayoff = false;
    setPlaces();
    result.find((r) => r.id === w)?.notes.push('won the tie-break playoff');
  }
  return result;
}

/* ---------------- P1 / P2 sides ---------------- */

/** Ahmed's rule: P2 = better place in the last tournament both played; a player with no tournament
 *  before is P1; both new (or never in the same tournament) → random. */
export function assignSides(aName: string, bName: string, history: HistoryEntry[], rng: Rng, aliases: PlayerAlias[] = []): { p1: 'a' | 'b'; reason: string } {
  const canon = new Map<string, string>();
  for (const p of aliases) for (const n of [p.name, ...p.aliases]) canon.set(n.trim().toLowerCase(), p.name.trim().toLowerCase());
  const norm = (s: string) => canon.get(s.trim().toLowerCase()) ?? s.trim().toLowerCase();
  const sorted = history.filter((h) => h.official).slice().sort((x, y) => (y.date || '').localeCompare(x.date || ''));
  const placeIn = (h: HistoryEntry, n: string) => h.placements.find((p) => norm(p.name) === norm(n))?.place;
  for (const h of sorted) {
    const pa = placeIn(h, aName), pb = placeIn(h, bName);
    if (pa !== undefined && pb !== undefined && pa !== pb) {
      return pa < pb
        ? { p1: 'b', reason: `${aName} placed higher (#${pa} vs #${pb}) in ${h.name} → ${aName} is P2` }
        : { p1: 'a', reason: `${bName} placed higher (#${pb} vs #${pa}) in ${h.name} → ${bName} is P2` };
    }
  }
  const hasA = sorted.some((h) => placeIn(h, aName) !== undefined), hasB = sorted.some((h) => placeIn(h, bName) !== undefined);
  if (hasA && !hasB) return { p1: 'b', reason: `${bName} has no tournament before → ${bName} is P1` };
  if (hasB && !hasA) return { p1: 'a', reason: `${aName} has no tournament before → ${aName} is P1` };
  const p1 = rng() < 0.5 ? 'a' : 'b';
  return { p1, reason: `No shared tournament — the site flipped a coin: ${p1 === 'a' ? aName : bName} is P1` };
}

/** Swap a/b so that a = P1, for every ready match that has no sides yet. */
export function setSides(t: Tournament, history: HistoryEntry[], rng: Rng, aliases: PlayerAlias[] = []): Tournament {
  const name = (id: string) => t.entrants.find((e) => e.id === id)?.name ?? id;
  for (const m of t.matches) {
    if (m.sidesSet || m.status !== 'ready' || !m.a || !m.b) continue;
    const r = assignSides(name(m.a), name(m.b), history, rng, aliases);
    if (r.p1 === 'b') [m.a, m.b] = [m.b, m.a];
    m.sidesSet = true; m.sideReason = r.reason;
  }
  return t;
}

/* ---------------- final placements ---------------- */

export function elimPlacements(t: Tournament, stage: Stage): { id: string; place: number }[] {
  const ms = t.matches.filter((m) => m.stage === stage.id);
  const out: { id: string; place: number }[] = [];
  const add = (id: string | null | undefined, place: number) => { if (id && !out.some((o) => o.id === id)) out.push({ id, place }); };
  const gf2 = ms.find((m) => m.bracket === 'GF2' && m.status === 'done');
  const gf = ms.find((m) => m.bracket === 'GF');
  const final = gf2 ?? gf ?? ms.filter((m) => m.bracket === 'W').sort((a, b) => b.round - a.round)[0];
  if (!final || final.status !== 'done') return out;
  add(matchResult(final).winnerId, 1); add(matchResult(final).loserId, 2);
  const third = ms.find((m) => m.bracket === '3rd' && m.status === 'done');
  if (third) { add(matchResult(third).winnerId, 3); add(matchResult(third).loserId, 4); }
  // everyone else by the round they went out (later round = better)
  const lost = ms.filter((m) => m.status === 'done' && m.bracket !== 'GF2').map((m) => ({ id: matchResult(m).loserId, bracket: m.bracket, round: m.round }))
    .filter((x) => x.id && !out.some((o) => o.id === x.id));
  const finalOut = new Map<string, number>();
  for (const x of lost) {
    // in double elim only the losers-bracket loss eliminates
    if (stage.format === 'double_elim' && x.bracket === 'W') continue;
    const v = x.bracket === 'L' ? 100 + x.round : x.round;
    finalOut.set(x.id!, Math.max(finalOut.get(x.id!) ?? 0, v));
  }
  const rest = Array.from(finalOut.entries()).sort((a, b) => b[1] - a[1]);
  let place = out.length + 1;
  for (let i = 0; i < rest.length;) {
    let j = i; while (j + 1 < rest.length && rest[j + 1][1] === rest[i][1]) j++;
    for (let k = i; k <= j; k++) add(rest[k][0], place);
    place += j - i + 1; i = j + 1;
  }
  return out;
}

export function sideName(t: Tournament, id?: string | null) { return id ? t.entrants.find((e) => e.id === id)?.name ?? '?' : id === null ? 'bye' : 'TBD'; }
export const sideOf = (m: Match, entrantId: string): Side | null => (m.a === entrantId ? 1 : m.b === entrantId ? 2 : null);
export type { Entrant };

// One request handler used in two places: the browser (local test mode) and the Supabase server function.
// Every rule that must be fair (turns, timers, random rolls, who may report/edit) is checked HERE.
import type { DraftState, HistoryEntry, PlayerAlias, MapDef, MapSet, RandomizerConfig, SetTemplate, Side, Tournament, Match } from '../engine/types';
import * as D from '../engine/draft';
import * as T from '../engine/tournament';
import { makeSeed, rngFrom, shortCode, uid } from '../engine/rng';
import { rollRules, DEFAULT_RR_CONFIG } from '../engine/randomizer';
import { drawSet } from '../engine/setmaker';

export interface User { id: string; name: string; role: 'head' | 'admin' | 'player' }
export interface Secrets { 1: string; 2: string }

export interface Store {
  getDraft(id: string): Promise<{ state: DraftState; secrets: Secrets } | null>;
  putDraft(state: DraftState, secrets: Secrets | null, prevVersion: number | null): Promise<void>; // throws on version conflict
  listDrafts(limit: number): Promise<DraftState[]>;
  getContent<T>(key: string): Promise<T | null>;
  setContent(key: string, value: unknown): Promise<void>;
  getTournament(id: string): Promise<Tournament | null>;
  putTournament(t: Tournament): Promise<void>;
  listTournaments(): Promise<Tournament[]>;
  putSet(s: MapSet): Promise<void>;
  getSet(code: string): Promise<MapSet | null>;
  addRoll(kind: string, data: unknown, by?: string): Promise<void>;
  listRolls(limit: number): Promise<{ at: number; kind: string; data: unknown; by?: string }[]>;
  listUsers(): Promise<User[]>;
  setRole(userId: string, role: User['role']): Promise<void>;
  notify(channel: string): Promise<void>;
}

export class ApiError extends Error { code: number; constructor(msg: string, code = 400) { super(msg); this.code = code; } }
const deny = (msg = 'You are not allowed to do that.') => { throw new ApiError(msg, 403); };
const isAdmin = (u?: User | null) => !!u && (u.role === 'admin' || u.role === 'head');

async function mapsOf(store: Store) {
  const list = (await store.getContent<MapDef[]>('maps')) ?? [];
  const byId = new Map(list.map((m) => [m.id, m]));
  return { list, look: (id: string) => byId.get(id) };
}

function sideFromToken(sec: Secrets, token?: string): Side | 0 {
  if (!token) return 0;
  if (token === sec[1]) return 1;
  if (token === sec[2]) return 2;
  return 0;
}

async function tournamentRole(store: Store, s: DraftState, user?: User | null): Promise<{ t: Tournament | null; organizer: boolean; side: Side | 0 }> {
  if (!s.tournament) return { t: null, organizer: isAdmin(user), side: 0 };
  const t = await store.getTournament(s.tournament.id);
  if (!t) return { t: null, organizer: isAdmin(user), side: 0 };
  const organizer = isAdmin(user) || (!!user && t.ownerId === user.id);
  const m = t.matches.find((x) => x.id === s.tournament!.matchId);
  if (!m || m.draftId !== s.id) return { t: null, organizer: isAdmin(user), side: 0 }; // not this match's real draft
  let side: Side | 0 = 0;
  if (user && m) {
    const ea = t.entrants.find((e) => e.id === m.a), eb = t.entrants.find((e) => e.id === m.b);
    if (ea?.profileId === user.id) side = 1; else if (eb?.profileId === user.id) side = 2;
  }
  return { t, organizer, side };
}

async function syncTournament(store: Store, s: DraftState) {
  if (!s.tournament) return;
  const t = await store.getTournament(s.tournament.id);
  if (!t) return;
  const m = t.matches.find((x) => x.id === s.tournament!.matchId);
  if (!m || m.draftId !== s.id) return; // only the draft the tournament itself started may write results
  const stage = t.stages.find((x) => x.id === m.stage)!;
  const games = s.games.filter((g) => g.result).map((g) => ({ mapId: g.mapId ?? undefined, result: g.result! }));
  if (m.editedBy && m.status === 'done') return; // organizer already fixed this match by hand
  T.applyGames(m, games, m.bestOf, stage?.playAllGames, stage?.format.includes('elim') || m.bracket === 'PO');
  if (s.status === 'stopped') m.note = `Stopped: ${s.stopReason ?? 'result disputed'} — organizer must decide`;
  T.resolve(t);
  const history = (await store.getContent<HistoryEntry[]>('history')) ?? [];
  T.setSides(t, history, rngFrom(), (await store.getContent<PlayerAlias[]>('players')) ?? []);
  await finishIfDone(store, t);
  t.version = (t.version ?? 0) + 1;
  await store.putTournament(t);
  await store.notify('t:' + t.id);
}

async function finishIfDone(store: Store, t: Tournament) {
  if (t.status !== 'running' || !t.matches.length) return;
  const open = t.matches.some((m) => m.status === 'ready' || m.status === 'live' || (m.status === 'waiting' && m.bracket !== 'GF2'));
  if (open) return;
  const last = t.stages[t.stages.length - 1];
  const stageMatches = t.matches.filter((m) => m.stage === last.id);
  if (!stageMatches.length) return;
  if (last.format === 'swiss' && Math.max(...stageMatches.map((m) => m.round)) < (last.swissRounds ?? 5)) return;
  if (last.format === 'groups') return; // playoffs still to be created by the organizer
  let places: { id: string; place: number }[];
  if (last.format === 'single_elim' || last.format === 'double_elim') places = T.elimPlacements(t, last);
  else {
    const rows = T.standings(t, last);
    if (rows.some((r) => r.tiedForPlayoff)) return; // tie-break playoff needed first
    places = rows.map((r) => ({ id: r.id, place: r.place }));
  }
  t.placements = places.map((p) => ({ entrantId: p.id, place: p.place }));
  t.status = 'finished';
  t.log.push({ at: Date.now(), text: 'Tournament finished' });
  if (t.official) {
    const h = (await store.getContent<HistoryEntry[]>('history')) ?? [];
    const entry: HistoryEntry = { tournamentId: t.id, name: t.name, date: new Date().toISOString().slice(0, 10), official: true, placements: places.map((p) => ({ name: t.entrants.find((e) => e.id === p.id)?.name ?? p.id, place: p.place })) };
    await store.setContent('history', [...h.filter((x) => x.tournamentId !== t.id), entry]);
  }
}

type Req = Record<string, any> & { op: string };

export async function handle(store: Store, req: Req, user: User | null, now = Date.now()): Promise<any> {
  const rng = rngFrom(makeSeed());
  const draftOp = async (fn: (s: DraftState, side: Side | 0, ctx: { organizer: boolean; look: D.MapLookup }) => DraftState, allowOrganizer = false) => {
    const { look } = await mapsOf(store);
    let next: DraftState | null = null; let side: Side | 0 = 0;
    for (let attempt = 0; ; attempt++) {
      // two clicks at the same moment: re-read and re-check the newest state (safe — every rule is checked again)
      const row = await store.getDraft(req.id);
      if (!row) throw new ApiError('Draft not found.', 404);
      side = sideFromToken(row.secrets, req.token);
      const role = await tournamentRole(store, row.state, user);
      if (!side && role.side) side = role.side;
      if (!side && !(allowOrganizer && role.organizer)) deny('Open your own player link to do this.');
      next = fn(row.state, side, { organizer: role.organizer, look });
      try { await store.putDraft(next, null, row.state.version); break; }
      catch (e) { if (attempt < 4 && /changed the draft/.test((e as Error).message)) continue; throw e; }
    }
    await store.notify('d:' + next!.id);
    if (next!.tournament) await syncTournament(store, next!);
    return D.publicView(next!, side);
  };

  switch (req.op) {
    /* ---------- content (maps, presets, rules …) ---------- */
    case 'content.get': return store.getContent(req.key);
    case 'content.seed': { // first run online: copy the starting data into the database (only missing keys)
      if (!isAdmin(user)) deny('Only admins can do this.');
      const done: string[] = [];
      for (const [k, v] of Object.entries(req.values as Record<string, unknown>)) {
        if ((await store.getContent(k)) == null) { await store.setContent(k, v); done.push(k); }
      }
      if (done.length) await store.notify('content');
      return { seeded: done };
    }
    case 'content.set': {
      if (!isAdmin(user)) deny('Only admins can change this.');
      await store.setContent(req.key, req.value);
      await store.notify('content');
      return { ok: true };
    }

    /* ---------- sets + randomizer ---------- */
    case 'set.roll': {
      const { list } = await mapsOf(store);
      const tpl = req.template as SetTemplate;
      const seed = makeSeed();
      const r = drawSet(rngFrom(seed), list, tpl);
      const set: MapSet = { code: shortCode(6), name: tpl.name, maps: r.maps, rrMaps: r.rrMaps, templateId: tpl.id, createdAt: now, seed };
      await store.putSet(set);
      await store.addRoll('set', { code: set.code, template: tpl.name, maps: set.maps, rrMaps: set.rrMaps }, user?.name);
      return set;
    }
    case 'set.save': { // a hand-made pool
      const maps = (req.maps as string[]).filter(Boolean);
      if (!maps.length) throw new ApiError('Add at least one map.');
      const set: MapSet = { code: shortCode(6), name: req.name, maps, rrMaps: req.rrMaps, createdAt: now };
      await store.putSet(set);
      return set;
    }
    case 'set.get': {
      const s = await store.getSet(String(req.code).trim().toUpperCase());
      if (!s) throw new ApiError('No set with that code.', 404);
      return s;
    }
    case 'rules.roll': {
      const { look } = await mapsOf(store);
      const cfg: RandomizerConfig = req.config ?? DEFAULT_RR_CONFIG;
      const pool = (req.pool as string[]).map(look).filter(Boolean) as MapDef[];
      const r = rollRules(rng, cfg, pool, req.exclude ?? []);
      await store.addRoll('rules', { ...r, label: req.label }, user?.name);
      return r;
    }
    case 'coin.flip': {
      const names = req.names as [string, string];
      const p1 = rng() < 0.5 ? 0 : 1;
      const res = { p1: names[p1], p2: names[1 - p1] };
      await store.addRoll('coin', res, user?.name);
      return res;
    }

    /* ---------- drafts ---------- */
    case 'draft.create': {
      const { tournament: _ignored, ...opts } = req.opts ?? {};
      void _ignored;
      const s = D.createDraft(opts, now);
      const secrets: Secrets = { 1: makeSeed().slice(0, 18), 2: makeSeed().slice(0, 18) };
      await store.putDraft(s, secrets, null);
      return { id: s.id, tokens: secrets };
    }
    case 'draft.get': {
      const row = await store.getDraft(req.id);
      if (!row) throw new ApiError('Draft not found.', 404);
      let side = sideFromToken(row.secrets, req.token);
      const role = await tournamentRole(store, row.state, user);
      if (!side && role.side) side = role.side;
      return { state: D.publicView(row.state, side), side, organizer: role.organizer };
    }
    case 'draft.myLinks': { // organizer/admin (or a player in a tournament match) gets player tokens
      const row = await store.getDraft(req.id);
      if (!row) throw new ApiError('Draft not found.', 404);
      const role = await tournamentRole(store, row.state, user);
      if (role.organizer) return row.secrets;
      if (role.side) return { [role.side]: row.secrets[role.side] };
      deny();
      return null;
    }
    case 'draft.join': return draftOp((s, side) => D.join(s, side as Side, now, req.name));
    case 'draft.ready': return draftOp((s, side, c) => D.setReady(s, side as Side, !!req.ready, now, rng, c.look));
    case 'draft.act': return draftOp((s, side, c) => D.act(s, side as Side, req.mapId, now, rng, c.look));
    case 'draft.chooseMap': return draftOp((s, side, c) => D.chooseMap(s, side as Side, req.mapId, now, c.look));
    case 'draft.position': return draftOp((s, side, c) => D.choosePosition(s, side as Side, req.position, now, c.look));
    case 'draft.report': return draftOp((s, side) => D.report(s, side as Side, req.result, now, !!req.cap));
    case 'draft.confirm': return draftOp((s, side, c) => D.confirm(s, side as Side, !!req.agree, now, rng, c.look, !!s.playAll));
    case 'draft.timeout': {
      const row = await store.getDraft(req.id);
      if (!row) throw new ApiError('Draft not found.', 404);
      const { look } = await mapsOf(store);
      const next = D.timeout(row.state, now, rng, look);
      await store.putDraft(next, null, row.state.version);
      await store.notify('d:' + next.id);
      return D.publicView(next, 0);
    }
    case 'draft.setResult': return draftOp((s, _side, c) => {
      if (!c.organizer) deny('Only the tournament organizer or an admin can edit results.');
      return D.setResult(s, req.gameIndex, req.result, user?.name ?? 'organizer', now, rng, c.look, !!s.playAll);
    }, true);
    case 'draft.list': {
      if (!isAdmin(user)) deny('Only admins can see all drafts.');
      return store.listDrafts(req.limit ?? 200);
    }

    /* ---------- tournaments ---------- */
    case 'tournament.list': return (await store.listTournaments()).filter((t) => !t.deleted).map((t) => ({
      id: t.id, name: t.name, official: t.official, status: t.status, createdAt: t.createdAt, startsAt: t.startsAt,
      ownerName: t.ownerName, entrants: t.entrants.length, format: t.stages[0]?.format,
    }));
    case 'tournament.get': {
      const t = await store.getTournament(req.id);
      if (!t) throw new ApiError('Tournament not found.', 404);
      return t;
    }
    case 'tournament.create': {
      if (!user) deny('Log in to create a tournament.');
      const t: Tournament = {
        id: uid('t'), name: String(req.name || 'New tournament').slice(0, 80), official: !!req.official && isAdmin(user),
        ownerId: user!.id, ownerName: user!.name, status: 'setup', createdAt: now, pool: [], entrants: [], stages: [T.defaultStage('arena_rr')],
        matches: [], registrationOpen: false, log: [{ at: now, text: 'Created', by: user!.name }],
      };
      await store.putTournament(t);
      return t;
    }
    case 'tournament.save': {
      const old = await store.getTournament(req.t.id);
      if (!old) throw new ApiError('Tournament not found.', 404);
      if (!(isAdmin(user) || old.ownerId === user?.id)) deny('Only the organizer or an admin can change this tournament.');
      const t: Tournament = req.t;
      if ((t.version ?? 0) !== (old.version ?? 0)) throw new ApiError('This tournament changed while you were editing (a result came in). Reload the page and try again.', 409);
      t.version = (old.version ?? 0) + 1;
      t.ownerId = old.ownerId; t.ownerName = old.ownerName;
      if (!isAdmin(user)) t.official = old.official;
      const warn: string[] = [];
      for (const m of t.matches) {
        const o = old.matches.find((x) => x.id === m.id);
        if (!o) continue;
        // a result reported through the match's draft is kept unless the organizer edited this match now
        if (o.draftId && m.editedBy === o.editedBy) Object.assign(m, { games: o.games, scoreA: o.scoreA, scoreB: o.scoreB, winner: o.winner, status: o.status, draftId: o.draftId, note: o.note });
        const changed = o.status === 'done' && (o.winner !== m.winner || m.status !== 'done');
        if (changed) warn.push(...T.resetDownstream(t, m.id));
      }
      if (warn.length) t.log.push({ at: now, text: `Result changed — check matches already played after it: ${warn.join(', ')}`, by: user?.name });
      T.resolve(t);
      T.setSides(t, (await store.getContent<HistoryEntry[]>('history')) ?? [], rng, (await store.getContent<PlayerAlias[]>('players')) ?? []);
      await finishIfDone(store, t);
      await store.putTournament(t);
      await store.notify('t:' + t.id);
      return t;
    }
    case 'tournament.delete': {
      const old = await store.getTournament(req.id);
      if (!old) return { ok: true };
      if (!(isAdmin(user) || old.ownerId === user?.id)) deny();
      await store.putTournament({ ...old, deleted: true, log: [...old.log, { at: now, text: 'Deleted', by: user?.name }] });
      return { ok: true };
    }
    case 'tournament.register': {
      if (!user) deny('Log in to register.');
      const t = await store.getTournament(req.id);
      if (!t) throw new ApiError('Tournament not found.', 404);
      if (!t.registrationOpen || t.status === 'running' || t.status === 'finished') deny('Registration is closed.');
      if (t.entrants.some((e) => e.profileId === user!.id)) return t;
      t.entrants.push({ id: uid('e'), name: user!.name, profileId: user!.id, seed: t.entrants.length + 1 });
      t.log.push({ at: now, text: `${user!.name} registered`, by: user!.name });
      t.version = (t.version ?? 0) + 1;
      await store.putTournament(t);
      await store.notify('t:' + t.id);
      return t;
    }
    case 'tournament.veto': { // a player in the match asks for host swap (ping difference > 40)
      const t = await store.getTournament(req.id);
      if (!t) throw new ApiError('Tournament not found.', 404);
      const m = t.matches.find((x) => x.id === req.matchId);
      if (!m) throw new ApiError('Match not found.', 404);
      const mine = [m.a, m.b].some((id) => t.entrants.find((e) => e.id === id)?.profileId === user?.id);
      if (!mine && !(isAdmin(user) || t.ownerId === user?.id)) deny();
      if (m.draftId) deny('The draft already started — ask the organizer.');
      m.host = { mode: 'swap', swap220: t.rr220 ?? [], note: `Ping veto by ${user?.name ?? 'organizer'}` };
      t.log.push({ at: now, text: `Host swap for ${m.id} (ping veto)`, by: user?.name });
      t.version = (t.version ?? 0) + 1;
      await store.putTournament(t);
      await store.notify('t:' + t.id);
      return t;
    }
    case 'tournament.startMatch': {
      const t = await store.getTournament(req.id);
      if (!t) throw new ApiError('Tournament not found.', 404);
      const m: Match | undefined = t.matches.find((x) => x.id === req.matchId);
      if (!m || m.status !== 'ready' || !m.a || !m.b) throw new ApiError('This match is not ready.');
      const organizer = isAdmin(user) || t.ownerId === user?.id;
      const mine = [m.a, m.b].map((id) => t.entrants.find((e) => e.id === id)?.profileId).includes(user?.id);
      if (!organizer && !mine) deny('Only the two players or the organizer can start this match.');
      const stage = t.stages.find((s) => s.id === m.stage)!;
      const presets = (await store.getContent<any[]>('presets')) ?? D.DEFAULT_PRESETS;
      let preset = presets.find((p) => p.id === (stage.presetId ?? t.presetId)) ?? D.DEFAULT_PRESETS[0];
      preset = { ...preset, bestOf: m.bestOf };
      if (!m.draftId) {
        const name = (id: string) => t.entrants.find((e) => e.id === id)!.name;
        const rrCfgs = (await store.getContent<RandomizerConfig[]>('rrConfigs')) ?? [DEFAULT_RR_CONFIG];
        const s = D.createDraft({
          preset, names: { 1: name(m.a), 2: name(m.b) }, pool: t.pool, rrPool: t.rrPool, rrConfig: rrCfgs.find((c) => c.id === preset.rrConfigId) ?? rrCfgs[0],
          setCode: t.setCode, host: m.host ?? { mode: 'agreed' }, tournament: { id: t.id, matchId: m.id }, title: `${t.name} — ${m.id}`,
        }, now);
        s.playAll = !!stage.playAllGames;
        const secrets: Secrets = { 1: makeSeed().slice(0, 18), 2: makeSeed().slice(0, 18) };
        await store.putDraft(s, secrets, null);
        m.draftId = s.id; m.status = 'live'; t.version = (t.version ?? 0) + 1;
        await store.putTournament(t);
        await store.notify('t:' + t.id);
      }
      return { draftId: m.draftId };
    }
    case 'tournament.history': return (await store.getContent<HistoryEntry[]>('history')) ?? [];

    /* ---------- admin ---------- */
    case 'users.list': if (!isAdmin(user)) deny(); return store.listUsers();
    case 'users.setRole': {
      if (user?.role !== 'head') deny('Only the head admin can change admins.');
      if (req.role === 'head') deny('There is only one head admin.');
      await store.setRole(req.userId, req.role);
      return { ok: true };
    }
    case 'rolls.list': if (!isAdmin(user)) deny(); return store.listRolls(req.limit ?? 200);
  }
  throw new ApiError('Unknown request: ' + req.op);
}

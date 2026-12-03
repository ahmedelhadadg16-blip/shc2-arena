import { describe, it, expect } from 'vitest';
import cat from '../data/catalogue.json';
import type { MapDef, Tournament, Stage } from './types';
import { rngFrom } from './rng';
import * as D from './draft';
import { DEFAULT_RR_CONFIG, distribution, rollRules, validCombos } from './randomizer';
import { drawSet } from './setmaker';
import * as T from './tournament';

const maps = (cat as MapDef[]).map((m, i) => ({ ...m, category: ['eco', '220', 'unique'][i % 3], pt: [0, 1, 5, 10][i % 4] }));
const look = (id: string) => maps.find((m) => m.id === id);
const ids = maps.map((m) => m.id);
const bo5 = D.DEFAULT_PRESETS[0];

function runDraft(pool: string[], seed = 'x', preset = bo5, extra: Partial<D.CreateOpts> = {}) {
  const rng = rngFrom(seed);
  let s = D.createDraft({ preset, names: { 1: 'Ahmed', 2: 'Leto' }, pool, ...extra }, 0);
  s = D.setReady(s, 1, true, 1, rng, look);
  s = D.setReady(s, 2, true, 2, rng, look);
  let t = 3;
  while (s.status === 'drafting') {
    const w = D.waitingFor(s);
    for (const side of w) s = D.act(s, side, D.remaining(s).filter((m) => !(s.pendingBoth && Object.values(s.pendingBoth).includes(m)))[0], t++, rng, look);
  }
  return { s, rng };
}

describe('draft', () => {
  it('Bo5 on 9 maps: 2 bans + 2 picks each, leftover is game 1', () => {
    const { s } = runDraft(ids.slice(0, 9));
    expect(s.status).toBe('series');
    expect(s.actions.filter((a) => a.kind === 'ban' && a.side === 1)).toHaveLength(2);
    expect(s.actions.filter((a) => a.kind === 'pick' && a.side === 2)).toHaveLength(2);
    expect(s.games[0].source).toBe('decider');
    expect(s.games[0].positions).toBeTruthy();
    expect(D.draftedMaps(s)).toHaveLength(4);
  });
  it('12-map pool: site draws game 1 from the 4 left', () => {
    const { s } = runDraft(ids.slice(0, 12));
    expect(D.remaining(s)).toHaveLength(3);
    expect(s.log.some((l) => l.text.includes('drew'))).toBe(true);
  });
  it('series: loser chooses, the other picks position, ends at 3', () => {
    let { s, rng } = runDraft(ids.slice(0, 9));
    s = D.report(s, 1, 1, 10); s = D.confirm(s, 2, true, 11, rng, look);
    const g2 = D.currentGame(s)!;
    expect(g2.chooser).toBe(2); expect(g2.positionChooser).toBe(1);
    s = D.chooseMap(s, 2, D.unplayedDrafted(s)[0], 12, look);
    s = D.choosePosition(s, 1, look(D.currentGame(s)!.mapId!)!.positions[0], 13, look);
    s = D.report(s, 2, 'draw', 14); s = D.confirm(s, 1, true, 15, rng, look);
    for (let i = 0; i < 4 && s.status === 'series'; i++) {
      const g = D.currentGame(s)!;
      if (!g.mapId) s = D.chooseMap(s, g.chooser as 1 | 2, D.unplayedDrafted(s)[0], 20 + i, look);
      s = D.report(s, 1, 1, 30 + i); s = D.confirm(s, 2, true, 31 + i, rng, look);
    }
    expect(s.status).toBe('done');
    expect(D.score(s)[1]).toBeGreaterThan(2.5);
  });
  it('dispute stops the set', () => {
    let { s, rng } = runDraft(ids.slice(0, 9));
    s = D.report(s, 1, 1, 10); s = D.confirm(s, 2, false, 11, rng, look);
    expect(s.status).toBe('stopped');
    expect(() => D.confirm(s, 1, true, 12, rng, look)).toThrow();
  });
  it('map-rule decider uses its own pool', () => {
    const { s } = runDraft(ids.slice(0, 8), 'y', D.DEFAULT_PRESETS[1], { rrPool: ids.slice(20, 28), rrConfig: DEFAULT_RR_CONFIG });
    expect(s.games[0].source).toBe('map_rule');
    expect(ids.slice(20, 28)).toContain(s.games[0].mapId);
    expect(s.games[0].rules!.total).toBeGreaterThanOrEqual(1500);
  });
  it('host swap: P1 chooses a 220 map hosted by P2, picks hosted by the other player', () => {
    let { s, rng } = runDraft(ids.slice(0, 9), 'z', bo5, { host: { mode: 'swap', swap220: ids.slice(30, 33) } });
    const g1 = D.currentGame(s)!;
    expect(g1.source).toBe('host_swap_220'); expect(g1.host).toBe(2);
    s = D.chooseMap(s, 1, ids[30], 5, look);
    s = D.choosePosition(s, 2, look(ids[30])!.positions[0], 6, look);
    s = D.report(s, 2, 2, 7); s = D.confirm(s, 1, true, 8, rng, look);
    const m = D.unplayedDrafted(s)[0];
    s = D.chooseMap(s, 1, m, 9, look);
    const picker = s.actions.find((a) => a.mapId === m)!.side;
    expect(D.currentGame(s)!.host).toBe(picker === 1 ? 2 : 1);
  });
  it('timer: the site acts after timeout', () => {
    const rng = rngFrom('t');
    let s = D.createDraft({ preset: bo5, names: { 1: 'A', 2: 'B' }, pool: ids.slice(0, 9) }, 0);
    s = D.setReady(D.setReady(s, 1, true, 0, rng, look), 2, true, 0, rng, look);
    expect(() => D.timeout(s, 10_000, rng, look)).toThrow();
    s = D.timeout(s, 95_000, rng, look);
    expect(s.actions[0].auto).toBe('timeout');
  });
  it('blind bans are hidden until both acted', () => {
    const rng = rngFrom('b');
    let s = D.createDraft({ preset: D.DEFAULT_PRESETS[4], names: { 1: 'A', 2: 'B' }, pool: ids.slice(0, 11) }, 0);
    s = D.setReady(D.setReady(s, 1, true, 0, rng, look), 2, true, 0, rng, look);
    s = D.act(s, 1, ids[0], 1, rng, look);
    expect(D.publicView(s, 2).pendingBoth![1]).toBe('?');
    s = D.act(s, 2, ids[0], 2, rng, look); // same map — allowed
    s = D.act(s, 1, ids[1], 3, rng, look);
    expect(D.publicView(s, 2).actions.find((a) => a.step === 1 && a.side === 1)).toBeUndefined();
  });
});

describe('randomizer + set maker', () => {
  it('budget blocks extremes and keeps all levels', () => {
    const d = distribution(DEFAULT_RR_CONFIG);
    expect(d.validPct).toBeGreaterThan(60);
    expect(validCombos(DEFAULT_RR_CONFIG).every((c) => c.total >= 1500 && c.total <= 9000)).toBe(true);
    const r = rollRules(rngFrom('r'), DEFAULT_RR_CONFIG, maps.slice(0, 8));
    expect([5, 10]).toContain(r.pt);
  });
  it('set maker follows counts + limits and keeps pools apart', () => {
    for (let i = 0; i < 30; i++) {
      const s = drawSet(rngFrom('s' + i), maps, { id: 't', name: 't', groups: [{ category: 'eco', count: 4 }, { category: '220', count: 3 }, { category: 'unique', count: 2 }], limits: [{ attr: 'pt', equals: 10, max: 2 }], rrGroups: [{ category: 'eco', count: 8 }] });
      const chosen = s.maps.map(look) as MapDef[];
      expect(chosen.filter((m) => m.category === 'eco')).toHaveLength(4);
      expect(chosen.filter((m) => m.pt === 10).length).toBeLessThanOrEqual(2);
      expect(s.rrMaps!.some((m) => s.maps.includes(m))).toBe(false);
    }
  });
});

function tour(n: number): Tournament {
  return { id: 't', name: 'T', official: true, status: 'running', createdAt: 0, pool: [], entrants: Array.from({ length: n }, (_, i) => ({ id: 'e' + i, name: 'P' + i, seed: i + 1 })), stages: [], matches: [], log: [] };
}
const finish = (m: T.Row | any, games: (1 | 2 | 'draw')[], st: Stage) => T.applyGames(m, games.map((r) => ({ result: r })), st.bestOf, st.playAllGames, st.format.includes('elim'));

describe('tournaments', () => {
  it('single elim with byes resolves to a champion', () => {
    const t = tour(6); const st = T.defaultStage('single_elim'); t.stages = [st];
    t.matches = T.genSingleElim(st, t.entrants.map((e) => e.id)); T.resolve(t);
    let guard = 0;
    while (t.matches.some((m) => m.status === 'ready') && guard++ < 20) { for (const m of t.matches.filter((x) => x.status === 'ready')) finish(m, [1, 1, 1], st); T.resolve(t); }
    const p = T.elimPlacements(t, st);
    expect(p[0].place).toBe(1); expect(p.length).toBe(6);
  });
  it('double elim finishes with a grand final', () => {
    const t = tour(8); const st = T.defaultStage('double_elim'); t.stages = [st];
    t.matches = T.genDoubleElim(st, t.entrants.map((e) => e.id)); T.resolve(t);
    let guard = 0;
    while (t.matches.some((m) => m.status === 'ready') && guard++ < 40) { for (const m of t.matches.filter((x) => x.status === 'ready')) finish(m, m.bracket === 'GF' ? [2, 2, 2] : [1, 1, 1], st); T.resolve(t); }
    expect(t.matches.find((m) => m.bracket === 'GF2')!.status).toBe('done');
    expect(T.elimPlacements(t, st)).toHaveLength(8);
  });
  it('arena RR: game points, +½ head-to-head, fewer losses', () => {
    const t = tour(3); const st = T.defaultStage('arena_rr'); t.stages = [st];
    t.matches = T.genRoundRobin(st, ['e0', 'e1', 'e2']);
    const m01 = t.matches.find((m) => [m.a, m.b].sort().join() === 'e0,e1')!;
    const m02 = t.matches.find((m) => [m.a, m.b].sort().join() === 'e0,e2')!;
    const m12 = t.matches.find((m) => [m.a, m.b].sort().join() === 'e1,e2')!;
    const win = (m: any, who: string, games: (1 | 2 | 'draw')[]) => finish(m, m.a === who ? games : games.map((g) => (g === 'draw' ? g : g === 1 ? 2 : 1)), st);
    win(m01, 'e0', [1, 1, 2, 1]);       // e0 3, e1 1
    win(m02, 'e2', [1, 1, 1]);          // e2 3, e0 0
    win(m12, 'e1', [1, 1, 2, 2, 1]);    // e1 3, e2 2
    const rows = T.standings(t, st);
    // points: e0 3, e1 4, e2 5
    expect(rows.map((r) => r.id)).toEqual(['e2', 'e1', 'e0']);
    // now a 2-way tie decided by head-to-head
    const t2 = tour(2); const st2 = T.defaultStage('arena_rr'); t2.stages = [st2];
    t2.matches = T.genRoundRobin(st2, ['e0', 'e1']);
    finish(t2.matches[0], [1, 1, 'draw', 2, 2], st2); // 2.5-2.5
    const r2 = T.standings(t2, st2);
    expect(r2[0].tiedForPlayoff).toBe(true);
  });
  it('sides: P2 = better place in the last shared official tournament', () => {
    const h = [{ tournamentId: 'w25', name: 'Winter 2025', date: '2025-04-10', official: true, placements: [{ name: 'PegaSuS22', place: 1 }, { name: 'Letonetma', place: 2 }] }];
    expect(T.assignSides('PegaSuS22', 'Letonetma', h, rngFrom('a')).p1).toBe('b');
    expect(T.assignSides('Newbie', 'Letonetma', h, rngFrom('a')).p1).toBe('a');
  });
});

describe('map ranges', () => {
  it('a map with its own limits is rolled inside them', () => {
    const m = { ...maps[0], rr: { gold: [500, 1500] as [number, number], goods: ['low', 'high'] as ['low', 'high'], pt: [1, 5, 10], trade: ['no_food_buy' as const, 'all' as const] } };
    for (let i = 0; i < 40; i++) {
      const r = rollRules(rngFrom('m' + i), DEFAULT_RR_CONFIG, [m]);
      expect(r.gold).toBeGreaterThanOrEqual(500); expect(r.gold).toBeLessThanOrEqual(1500);
      expect(['low', 'med', 'high']).toContain(r.food);
      expect([5, 10]).toContain(r.pt);
      expect(['no_food_buy', 'all']).toContain(r.trade);
    }
  });
});

describe('review fixes', () => {
  it('pool must hold enough maps for Bo5', () => {
    expect(() => D.createDraft({ preset: bo5, names: { 1: 'a', 2: 'b' }, pool: ids.slice(0, 8) }, 0)).toThrow();
    expect(D.requiredPool(D.DEFAULT_PRESETS[1])).toBe(8);
  });
  it('host swap 220 game may repeat a drafted map without blocking game 5', () => {
    let { s, rng } = runDraft(ids.slice(0, 9), 'q', bo5, { host: { mode: 'swap', swap220: [ids[40]] } });
    s = { ...s, host: { ...s.host!, swap220: D.draftedMaps(s).slice(0, 1) } };
    s = D.chooseMap(s, 1, D.draftedMaps(s)[0], 1, look);
    expect(D.unplayedDrafted(s)).toHaveLength(4);
    for (let i = 0; i < 5 && s.status === 'series'; i++) {
      const g = D.currentGame(s)!;
      if (!g.mapId) s = D.chooseMap(s, g.chooser as 1 | 2, D.unplayedDrafted(s)[0], 2, look);
      s = D.report(s, 1, i % 2 ? 1 : 2, 3); s = D.confirm(s, 2, true, 4, rng, look);
    }
    expect(s.status).toBe('done');
  });
  it('stopped series cannot be confirmed later', () => {
    let { s, rng } = runDraft(ids.slice(0, 9));
    s = D.report(s, 1, 1, 10); s = D.confirm(s, 2, false, 11, rng, look);
    expect(() => D.confirm(s, 2, true, 12, rng, look)).toThrow();
  });
  it('grand final reset follows the lower-bracket champion, not the slot', () => {
    const t = tour(4); const st = T.defaultStage('double_elim'); t.stages = [st];
    t.matches = T.genDoubleElim(st, t.entrants.map((e) => e.id)); T.resolve(t);
    let guard = 0;
    while (t.matches.some((m) => m.status === 'ready' && m.bracket !== 'GF') && guard++ < 20) { for (const m of t.matches.filter((x) => x.status === 'ready' && x.bracket !== 'GF')) finish(m, [1, 1, 1], st); T.resolve(t); }
    const gf = t.matches.find((m) => m.bracket === 'GF')!;
    [gf.a, gf.b] = [gf.b, gf.a]; // sides swapped (upper player is now b)
    finish(gf, [2, 2, 2], st); T.resolve(t); // upper player (b) wins
    expect(t.matches.find((m) => m.bracket === 'GF2')!.status).toBe('bye');
  });
});

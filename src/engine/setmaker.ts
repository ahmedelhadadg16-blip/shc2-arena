// Set maker: draws a random set of maps that follows the template (counts per type + limits).
import type { MapDef, SetGroup, SetLimit, SetTemplate } from './types';
import { shuffle, type Rng } from './rng';

function attr(m: MapDef, a: SetLimit['attr']): string | number | null | undefined {
  if (a === 'pt') return m.pt ?? m.settings?.pt;
  if (a === 'category') return m.category;
  if (a === 'players') return m.players;
  return m.edition;
}

function matches(m: MapDef, l: SetLimit) {
  const v = attr(m, l.attr);
  return v !== undefined && v !== null && String(v) === String(l.equals);
}

export function limitsOk(chosen: MapDef[], limits: SetLimit[], final: boolean): boolean {
  for (const l of limits) {
    const n = chosen.filter((m) => matches(m, l)).length;
    if (l.max !== undefined && n > l.max) return false;
    if (final && l.min !== undefined && n < l.min) return false;
  }
  return true;
}

/** Randomized backtracking: fair (every valid set can come out) and stops early. */
export function drawPool(rng: Rng, maps: MapDef[], groups: SetGroup[], limits: SetLimit[], exclude: Set<string>): MapDef[] {
  const slots: string[] = [];
  for (const g of groups) for (let i = 0; i < g.count; i++) slots.push(g.category);
  const byCat = new Map<string, MapDef[]>();
  for (const g of groups) {
    const list = maps.filter((m) => (g.category === '*' || m.category === g.category) && !exclude.has(m.id));
    byCat.set(g.category, shuffle(rng, list));
    if (list.length < g.count) throw new Error(`Not enough maps of type "${g.category}" (need ${g.count}, have ${list.length})`);
  }
  // 1) rejection sampling: every valid set is equally likely
  for (let t = 0; t < 4000; t++) {
    const pick: MapDef[] = [];
    const usedR = new Set<string>();
    for (const g of groups) {
      const list = shuffle(rng, byCat.get(g.category)!.filter((m) => !usedR.has(m.id))).slice(0, g.count);
      list.forEach((m) => usedR.add(m.id)); pick.push(...list);
    }
    if (pick.length === slots.length && limitsOk(pick, limits, true)) return shuffle(rng, pick);
  }
  // 2) rare tight rules: fall back to a randomized search
  const chosen: MapDef[] = [];
  const used = new Set<string>();
  let tries = 0;
  const go = (i: number): boolean => {
    if (++tries > 200000) return false;
    if (i === slots.length) return limitsOk(chosen, limits, true);
    for (const m of byCat.get(slots[i])!) {
      if (used.has(m.id)) continue;
      // keep maps of one type in a fixed relative order so the same set isn't tried in every order
      const prevSame = i > 0 && slots[i - 1] === slots[i] ? chosen[i - 1] : null;
      if (prevSame) {
        const list = byCat.get(slots[i])!;
        if (list.indexOf(m) < list.indexOf(prevSame)) continue;
      }
      chosen.push(m); used.add(m.id);
      if (limitsOk(chosen, limits, false) && go(i + 1)) return true;
      chosen.pop(); used.delete(m.id);
    }
    return false;
  };
  if (!go(0)) throw new Error('No set fits these rules — loosen a limit or add maps');
  return shuffle(rng, chosen);
}

export function drawSet(rng: Rng, maps: MapDef[], t: SetTemplate): { maps: string[]; rrMaps?: string[] } {
  const usable = maps.filter((m) => (t.onlyActive === false || m.active) && !(t.exclude ?? []).includes(m.id));
  const first = drawPool(rng, usable, t.groups, t.limits, new Set());
  const res: { maps: string[]; rrMaps?: string[] } = { maps: first.map((m) => m.id) };
  if (t.rrGroups?.length) {
    const second = drawPool(rng, usable, t.rrGroups, t.rrLimits ?? [], new Set(res.maps));
    res.rrMaps = second.map((m) => m.id);
  }
  return res;
}

export function describeTemplate(t: SetTemplate, catName: (id: string) => string): string {
  const g = (gs: SetGroup[]) => gs.map((x) => `${x.count} ${catName(x.category)}`).join(' + ');
  let s = g(t.groups);
  if (t.limits.length) s += ' · ' + t.limits.map(describeLimit).join(', ');
  if (t.rrGroups?.length) s += ` | randomizer pool: ${g(t.rrGroups)}`;
  return s;
}

export function describeLimit(l: SetLimit): string {
  const what = l.attr === 'pt' ? `${l.equals} min peace` : `${l.attr} ${l.equals}`;
  if (l.max !== undefined && l.min !== undefined) return `${l.min}–${l.max} maps with ${what}`;
  if (l.max !== undefined) return `at most ${l.max} with ${what}`;
  return `at least ${l.min} with ${what}`;
}

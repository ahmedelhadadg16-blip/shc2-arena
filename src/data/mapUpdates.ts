// Map changes that ship with a new site version. The online map list (database) is the source of truth,
// so a change in catalogue.json reaches the live site only when an admin applies it in Admin → Maps.
// To ship a new one: update catalogue.json + public/maps, then add an entry here with the changed map ids.
import type { MapDef } from '../engine/types';
import catalogue from './catalogue.json';

export interface MapUpdate { id: string; title: string; maps: string[] }

export const MAP_UPDATES: MapUpdate[] = [
  {
    id: '2026-12-06',
    title: 'Steam update, 6 Dec 2026',
    maps: [
      'gorge', 'desert-spires', 'fighting-ring', 'twilight-canyon', 'glory-heights',
      '1x1-arena', 'death-maze', 'desert-bandits', 'land-of-chivalry', 'scorched-valley', 'the-last-stand',
      'gorge-2024', 'desert-spires-2024', 'glory-heights-2024',
    ],
  },
];

// Fields that come from Steam / the map file. Admin-only fields (photos, extra rules, positions, own limits) are kept.
const FIELDS = ['name', 'edition', 'workshopId', 'category', 'players', 'file', 'fileSize', 'briefing', 'settings', 'pt', 'active', 'current'] as const;
const CAT = catalogue as unknown as MapDef[];

export interface MapChange { id: string; name: string; isNew: boolean; fields: string[]; next: MapDef }

export function mapChanges(online: MapDef[], u: MapUpdate): MapChange[] {
  const out: MapChange[] = [];
  for (const id of u.maps) {
    const c = CAT.find((m) => m.id === id);
    if (!c) continue;
    const o = online.find((m) => m.id === id);
    if (!o) { out.push({ id, name: c.name, isNew: true, fields: [], next: c }); continue; }
    const next: MapDef = { ...o };
    const fields: string[] = [];
    for (const f of FIELDS) {
      if (JSON.stringify(o[f] ?? null) !== JSON.stringify(c[f] ?? null)) { (next as unknown as Record<string, unknown>)[f] = c[f]; fields.push(f); }
    }
    if (!o.photos?.length && o.thumb !== c.thumb) { next.thumb = c.thumb; fields.push('thumb'); }
    if (fields.length) out.push({ id, name: c.name, isNew: false, fields, next });
  }
  return out;
}

export function applyChanges(online: MapDef[], changes: MapChange[]): MapDef[] {
  const list = online.map((m) => changes.find((c) => c.id === m.id)?.next ?? m);
  for (const c of changes.filter((x) => x.isNew)) {
    const i = list.findIndex((m) => m.id > c.id);
    list.splice(i < 0 ? list.length : i, 0, c.next);
  }
  return list;
}

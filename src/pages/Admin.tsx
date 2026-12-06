import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Category, DraftState, HistoryEntry, Level, MapDef, PlayerAlias, Preset, RandomizerConfig, SetTemplate, TradeRule } from '../engine/types';
import { LEVELS, TRADE_NAMES } from '../engine/types';
import { DEFAULT_RR_CONFIG, LOBBY_GOLD, MARKET_VALUES, PEACE_OPTIONS, distribution } from '../engine/randomizer';
import { score } from '../engine/draft';
import { call, invalidate, uploadFile, ONLINE, sb } from '../lib/api';
import { DEFAULT_CONTENT } from '../data/defaults';
import { MAP_UPDATES, mapChanges, applyChanges, type MapChange } from '../data/mapUpdates';
import type { User } from '../server/logic';
import { useContent, useUser, isAdmin, Tabs, Err, Md, Modal, MapThumb, useToast, useAsync, lvl, gold, type Site } from '../ui/kit';
import PresetEditor, { stepsText } from '../ui/PresetEditor';
import { GroupsEditor, LimitsEditor } from './SetMaker';

type TabId = 'maps' | 'types' | 'presets' | 'templates' | 'randomizer' | 'rules' | 'history' | 'users' | 'drafts' | 'rolls' | 'site';

function useSaver() {
  const toast = useToast();
  const { reload } = useContent();
  const [err, setErr] = useState<unknown>(null);
  const save = async (key: string, value: unknown, msg = 'Saved') => {
    setErr(null);
    try { await call('content.set', { key, value }); invalidate(key); reload(); toast(msg); } catch (e) { setErr(e); }
  };
  return { save, err };
}

/* ---------------- maps ---------------- */

// New map versions that ship with the site reach the online list only when an admin applies them.
function MapUpdatesBanner() {
  const { maps, categories, reload } = useContent();
  const toast = useToast();
  const applied = useAsync(() => call<string[] | null>('content.get', { key: 'mapUpdates' }), []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  if (applied.loading) return null;
  const done = applied.data ?? [];
  const u = MAP_UPDATES.find((x) => !done.includes(x.id) && mapChanges(maps, x).length);
  if (!u) return null;
  const changes = mapChanges(maps, u);
  const cat = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
  const say = (c: MapChange) => {
    if (c.isNew) return `new map · ${cat(c.next.category)}${c.next.active ? '' : ' (not in rotation)'}`;
    const f = new Set(c.fields), out: string[] = [];
    if (f.has('file') || f.has('fileSize')) out.push('new map file');
    if (f.has('briefing')) out.push('new rules text');
    if (f.has('settings') || f.has('pt')) out.push('new start settings');
    if (f.has('thumb')) out.push('new photo');
    if (f.has('category')) out.push(`type → ${cat(c.next.category)}`);
    if (f.has('active')) out.push(c.next.active ? 'back in rotation' : 'out of rotation');
    if (f.has('current') && !c.next.current) out.push('older version');
    if (f.has('name') || f.has('edition') || f.has('workshopId') || f.has('players')) out.push('Steam details');
    return out.join(', ');
  };
  const finish = async (apply: boolean) => {
    setBusy(true); setErr(null);
    try {
      if (apply) await call('content.set', { key: 'maps', value: applyChanges(maps, changes) });
      await call('content.set', { key: 'mapUpdates', value: [...done, u.id] });
      invalidate(); reload(); applied.reload(); toast(apply ? 'Map update applied' : 'Map update skipped');
    } catch (e) { setErr(e); }
    setBusy(false);
  };
  return (
    <div className="note stack" style={{ marginBottom: 16 }}>
      <b>{u.title}: {changes.length} map changes are ready</b>
      <ul className="small" style={{ margin: 0 }}>{changes.map((c) => <li key={c.id}><b>{c.name}</b>{c.next.edition ? ` ${c.next.edition}` : ''} — {say(c)}</li>)}</ul>
      <p className="muted small" style={{ margin: 0 }}>Photos, extra rules and positions you set here are kept.</p>
      <Err e={err} />
      <div className="row"><button className="btn small primary" disabled={busy} onClick={() => finish(true)}>Apply</button><button className="btn small ghost" disabled={busy} onClick={() => finish(false)}>Skip</button></div>
    </div>
  );
}

function MapEditor({ m, onSave, onClose }: { m: MapDef; onSave: (m: MapDef) => void; onClose: () => void }) {
  const { categories } = useContent();
  const [d, setD] = useState<MapDef>(m);
  const [err, setErr] = useState<unknown>(null);
  const s = d.settings ?? {};
  const setS = (patch: Partial<NonNullable<MapDef['settings']>>) => setD({ ...d, settings: { ...s, ...patch } });
  const photos = d.photos ?? (d.thumb ? [d.thumb] : []);
  const upPhoto = async (i: number, f?: File) => {
    if (!f) return;
    try { const url = await uploadFile(`photos/${d.id}-${i + 1}-${Date.now()}.${f.name.split('.').pop()}`, f); const p = photos.slice(); p[i] = url; setD({ ...d, photos: p, thumb: p[0] }); } catch (e) { setErr(e); }
  };
  const upFile = async (f?: File) => { if (!f) return; try { const url = await uploadFile(`files/${d.id}-${Date.now()}.shmap`, f); setD({ ...d, file: url, fileSize: f.size }); } catch (e) { setErr(e); } };
  const lvSel = (v: Level | null | undefined, on: (l: Level | null) => void, label: string) => (
    <label className="field"><span>{label}</span><select value={v ?? ''} onChange={(e) => on((e.target.value || null) as Level | null)}><option value="">—</option>{LEVELS.map((l) => <option key={l} value={l}>{lvl(l)}</option>)}</select></label>
  );
  return (
    <Modal onClose={onClose} wide>
      <div className="spread"><h2 style={{ margin: 0 }}>{m.name ? `Edit ${m.name}` : 'New map'}</h2><button className="btn small ghost" onClick={onClose}>Close</button></div>
      <div className="grid3" style={{ marginTop: 14 }}>
        <label className="field"><span>Name</span><input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
        <label className="field"><span>Edition / version</span><input value={d.edition ?? ''} onChange={(e) => setD({ ...d, edition: e.target.value })} /></label>
        <label className="field"><span>Type</span><select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="field"><span>Players</span><input value={d.players} onChange={(e) => setD({ ...d, players: e.target.value })} /></label>
        <label className="field"><span>Steam workshop id</span><input value={d.workshopId ?? ''} onChange={(e) => setD({ ...d, workshopId: e.target.value.replace(/\D/g, '') })} /></label>
        <label className="field"><span>Start positions (comma separated)</span><input value={d.positions.join(', ')} onChange={(e) => setD({ ...d, positions: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></label>
      </div>
      <h3 style={{ marginTop: 18 }}>Settings</h3>
      <div className="grid3">
        <label className="field"><span>Gold</span><input type="number" value={s.gold ?? ''} onChange={(e) => setS({ gold: e.target.value === '' ? null : +e.target.value })} /></label>
        <label className="field"><span>Peace time (min)</span><input type="number" value={d.pt ?? s.pt ?? ''} onChange={(e) => { const v = e.target.value === '' ? null : +e.target.value; setD({ ...d, pt: v, settings: { ...s, pt: v } }); }} /></label>
        {lvSel(s.res, (l) => setS({ res: l }), 'Resources')}
        {lvSel(s.food, (l) => setS({ food: l }), 'Food')}
        {lvSel(s.weap, (l) => setS({ weap: l }), 'Weapons')}
        <label className="field"><span>Notes</span><input value={s.notes ?? ''} onChange={(e) => setS({ notes: e.target.value })} /></label>
      </div>
      <h3 style={{ marginTop: 18 }}>Randomizer limits for this map <span className="muted small">(optional)</span></h3>
      <div className="grid3">
        <label className="field"><span>Gold from – to</span><div className="row"><input type="number" value={d.rr?.gold?.[0] ?? ''} onChange={(e) => setD({ ...d, rr: { ...d.rr, gold: e.target.value === '' ? undefined : [+e.target.value, d.rr?.gold?.[1] ?? 7500] } })} style={{ width: 100 }} /><input type="number" value={d.rr?.gold?.[1] ?? ''} onChange={(e) => setD({ ...d, rr: { ...d.rr, gold: [d.rr?.gold?.[0] ?? 0, +e.target.value] } })} style={{ width: 100 }} /></div></label>
        <label className="field"><span>Goods from – to</span><div className="row">
          <select value={d.rr?.goods?.[0] ?? ''} onChange={(e) => setD({ ...d, rr: { ...d.rr, goods: e.target.value ? [e.target.value as Level, d.rr?.goods?.[1] ?? 'vhigh'] : undefined } })} style={{ width: 120 }}><option value="">—</option>{LEVELS.map((l) => <option key={l} value={l}>{lvl(l)}</option>)}</select>
          <select value={d.rr?.goods?.[1] ?? ''} onChange={(e) => setD({ ...d, rr: { ...d.rr, goods: [d.rr?.goods?.[0] ?? 'none', e.target.value as Level] } })} style={{ width: 120 }}><option value="">—</option>{LEVELS.map((l) => <option key={l} value={l}>{lvl(l)}</option>)}</select>
        </div></label>
        <label className="field"><span>Peace options (e.g. 1, 5, 10)</span><input value={(d.rr?.pt ?? []).join(', ')} onChange={(e) => setD({ ...d, rr: { ...d.rr, pt: e.target.value.split(/[,\s/]+/).filter(Boolean).map(Number).filter((x) => !isNaN(x)) } })} /></label>
      </div>
      <div className="row">{(Object.keys(TRADE_NAMES) as TradeRule[]).map((k) => <label key={k} className="check small"><input type="checkbox" checked={!!d.rr?.trade?.includes(k)} onChange={(e) => setD({ ...d, rr: { ...d.rr, trade: e.target.checked ? [...(d.rr?.trade ?? []), k] : (d.rr?.trade ?? []).filter((x) => x !== k) } })} /> {TRADE_NAMES[k]}</label>)}</div>
      <h3 style={{ marginTop: 18 }}>Rules</h3>
      <label className="field"><span>Extra rules (shown above the map's own text)</span><textarea value={d.rules ?? ''} onChange={(e) => setD({ ...d, rules: e.target.value })} style={{ minHeight: 70 }} /></label>
      <label className="field"><span>Rules written in the map file</span><textarea value={d.briefing ?? ''} onChange={(e) => setD({ ...d, briefing: e.target.value })} style={{ minHeight: 90 }} /></label>
      <h3 style={{ marginTop: 18 }}>Photos and file</h3>
      <div className="grid3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="stack">
            <MapThumb m={{ ...d, thumb: photos[i] } as MapDef} className="img" />
            <input type="file" accept="image/*" onChange={(e) => upPhoto(i, e.target.files?.[0])} aria-label={`Photo ${i + 1}`} />
            {photos[i] && <button className="btn small ghost" onClick={() => { const p = photos.filter((_, j) => j !== i); setD({ ...d, photos: p, thumb: p[0] }); }}>Remove photo</button>}
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <label className="field"><span>Map file (.shmap)</span><input type="file" accept=".shmap" onChange={(e) => upFile(e.target.files?.[0])} /></label>
        <span className="muted small">{d.file ? `Current: ${d.file.split('/').pop()}` : 'No file'}</span>
      </div>
      {!ONLINE && <p className="muted small">In test mode photos up to 400 KB are kept in this browser; map files upload once the site is online.</p>}
      <label className="check" style={{ marginTop: 10 }}><input type="checkbox" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} /> In rotation (used by the set maker)</label>
      <Err e={err} />
      <div className="row end" style={{ marginTop: 14 }}><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!d.name.trim()} onClick={() => onSave(d)}>Save map</button></div>
    </Modal>
  );
}

function MapsAdmin() {
  const { maps, categories } = useContent();
  const { save, err } = useSaver();
  const [edit, setEdit] = useState<MapDef | null>(null);
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const list = maps.filter((m) => (cat === 'all' || m.category === cat) && (!q || m.name.toLowerCase().includes(q.toLowerCase())));
  const put = (m: MapDef) => { const exists = maps.some((x) => x.id === m.id); save('maps', exists ? maps.map((x) => (x.id === m.id ? m : x)) : [...maps, m], 'Map saved'); setEdit(null); };
  const quick = (id: string, patch: Partial<MapDef>) => save('maps', maps.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  return (
    <div className="stack">
      <MapUpdatesBanner />
      <div className="row">
        <select value={cat} onChange={(e) => setCat(e.target.value)} style={{ maxWidth: 220 }}><option value="all">All types ({maps.length})</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({maps.filter((m) => m.category === c.id).length})</option>)}</select>
        <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 220 }} />
        <button className="btn primary" onClick={() => setEdit({ id: 'map-' + Date.now().toString(36), name: '', category: 'unsorted', players: '1v1', positions: ['Position 1', 'Position 2'], active: true, settings: null })}>Add a map</button>
      </div>
      <p className="muted small">Change a map's type right in the list — it saves at once.</p>
      <Err e={err} />
      <table className="t">
        <thead><tr><th></th><th>Map</th><th>Type</th><th>Settings</th><th>In rotation</th><th></th></tr></thead>
        <tbody>{list.map((m) => (
          <tr key={m.id}>
            <td style={{ width: 56 }}><MapThumb m={m} className="img" /></td>
            <td><b>{m.name}</b>{m.edition && <span className="muted small"> {m.edition}</span>}<div className="muted small">{m.workshopId ? `Steam ${m.workshopId}` : 'no Steam id'}{m.rr ? ' · own randomizer limits' : ''}</div></td>
            <td><select value={m.category} onChange={(e) => quick(m.id, { category: e.target.value })} aria-label={`Type of ${m.name}`} style={{ width: 'auto' }}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></td>
            <td className="small">{m.settings?.gold != null ? `${gold(m.settings.gold)} gold` : ''}{(m.pt ?? m.settings?.pt) != null ? ` · ${m.pt ?? m.settings?.pt} PT` : ''}</td>
            <td><input type="checkbox" checked={m.active} onChange={(e) => quick(m.id, { active: e.target.checked })} aria-label={`${m.name} in rotation`} /></td>
            <td className="row end"><button className="btn small" onClick={() => setEdit(m)}>Edit</button></td>
          </tr>
        ))}</tbody>
      </table>
      {edit && <MapEditor m={edit} onSave={put} onClose={() => setEdit(null)} />}
    </div>
  );
}

/* ---------------- types ---------------- */

function TypesAdmin() {
  const { categories, maps } = useContent();
  const { save, err } = useSaver();
  const [d, setD] = useState<Category[]>(categories);
  useEffect(() => setD(categories), [categories]);
  const set = (i: number, patch: Partial<Category>) => setD(d.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <div className="stack">
      <table className="t"><thead><tr><th>Name</th><th>Short</th><th>Colour</th><th>Order</th><th className="num">Maps</th><th></th></tr></thead>
        <tbody>{d.map((c, i) => (
          <tr key={c.id}>
            <td><input value={c.name} onChange={(e) => set(i, { name: e.target.value })} /></td>
            <td><input value={c.short ?? ''} onChange={(e) => set(i, { short: e.target.value })} style={{ width: 110 }} /></td>
            <td><input type="color" value={c.color ?? '#888888'} onChange={(e) => set(i, { color: e.target.value })} style={{ width: 60, padding: 2 }} /></td>
            <td><input type="number" value={c.sort} onChange={(e) => set(i, { sort: +e.target.value })} style={{ width: 70 }} /></td>
            <td className="num">{maps.filter((m) => m.category === c.id).length}</td>
            <td>{c.id !== 'unsorted' && !maps.some((m) => m.category === c.id) && <button className="btn small ghost" onClick={() => setD(d.filter((_, j) => j !== i))}>Delete</button>}</td>
          </tr>
        ))}</tbody></table>
      <div className="row"><button className="btn" onClick={() => setD([...d, { id: 'type-' + Date.now().toString(36), name: 'New type', short: 'New', color: '#7a8fa6', sort: d.length + 1 }])}>Add a type</button><button className="btn primary" onClick={() => save('categories', d)}>Save types</button></div>
      <Err e={err} />
    </div>
  );
}

/* ---------------- presets + templates ---------------- */

function PresetsAdmin() {
  const { presets } = useContent();
  const { save, err } = useSaver();
  const [edit, setEdit] = useState<Preset | null>(null);
  const put = (p: Preset) => { save('presets', presets.some((x) => x.id === p.id) ? presets.map((x) => (x.id === p.id ? p : x)) : [...presets, p], 'Preset saved'); setEdit(null); };
  return (
    <div className="stack">
      <table className="t"><tbody>{presets.map((p) => (
        <tr key={p.id}><td><b>{p.name}</b>{p.official && <span className="chip official" style={{ marginLeft: 8 }}>Official</span>}<div className="muted small">{stepsText(p.steps)} · Bo{p.bestOf}</div></td>
          <td className="row end"><button className="btn small" onClick={() => setEdit(p)}>Edit</button><button className="btn small ghost" onClick={() => setEdit({ ...p, id: 'p-' + Date.now().toString(36), name: p.name + ' copy' })}>Copy</button><button className="btn small ghost" onClick={() => save('presets', presets.filter((x) => x.id !== p.id), 'Preset deleted')}>Delete</button></td></tr>
      ))}</tbody></table>
      <Err e={err} />
      {edit && (
        <Modal onClose={() => setEdit(null)} wide>
          <h2>Preset</h2>
          <PresetEditor value={edit} onChange={setEdit} />
          <label className="check" style={{ marginTop: 10 }}><input type="checkbox" checked={!!edit.official} onChange={(e) => setEdit({ ...edit, official: e.target.checked })} /> Official preset</label>
          <div className="row end" style={{ marginTop: 14 }}><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={() => put(edit)}>Save preset</button></div>
        </Modal>
      )}
    </div>
  );
}

function TemplatesAdmin() {
  const { templates } = useContent();
  const { save, err } = useSaver();
  const [edit, setEdit] = useState<SetTemplate | null>(null);
  const put = (t: SetTemplate) => { save('templates', templates.some((x) => x.id === t.id) ? templates.map((x) => (x.id === t.id ? t : x)) : [...templates, t], 'Set rules saved'); setEdit(null); };
  return (
    <div className="stack">
      <p className="muted">Set rules appear in the set maker and in the tournament pool roller.</p>
      <table className="t"><tbody>{templates.map((t) => (
        <tr key={t.id}><td><b>{t.name}</b></td><td className="row end"><button className="btn small" onClick={() => setEdit(t)}>Edit</button><button className="btn small ghost" onClick={() => save('templates', templates.filter((x) => x.id !== t.id))}>Delete</button></td></tr>
      ))}</tbody></table>
      <button className="btn" onClick={() => setEdit({ id: 't-' + Date.now().toString(36), name: 'New set rules', groups: [{ category: 'eco', count: 9 }], limits: [], onlyActive: true })}>Add set rules</button>
      <Err e={err} />
      {edit && (
        <Modal onClose={() => setEdit(null)} wide>
          <h2>Set rules</h2>
          <div className="stack">
            <label className="field"><span>Name</span><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            <GroupsEditor value={edit.groups} onChange={(g) => setEdit({ ...edit, groups: g })} label="Draft pool" />
            <LimitsEditor value={edit.limits} onChange={(l) => setEdit({ ...edit, limits: l })} />
            <label className="check"><input type="checkbox" checked={!!edit.rrGroups} onChange={(e) => setEdit({ ...edit, rrGroups: e.target.checked ? [{ category: 'eco', count: 8 }] : undefined })} /> Separate pool for the map-rule randomizer</label>
            {edit.rrGroups && <GroupsEditor value={edit.rrGroups} onChange={(g) => setEdit({ ...edit, rrGroups: g })} label="Randomizer pool" />}
            {edit.rrGroups && <LimitsEditor value={edit.rrLimits ?? []} onChange={(l) => setEdit({ ...edit, rrLimits: l })} />}
          </div>
          <div className="row end" style={{ marginTop: 14 }}><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={() => put(edit)}>Save</button></div>
        </Modal>
      )}
    </div>
  );
}

/* ---------------- randomizer ---------------- */

function RandomizerAdmin() {
  const { rrConfigs } = useContent();
  const { save, err } = useSaver();
  const [i, setI] = useState(0);
  const [d, setD] = useState<RandomizerConfig>(rrConfigs[0] ?? DEFAULT_RR_CONFIG);
  useEffect(() => setD(rrConfigs[i] ?? DEFAULT_RR_CONFIG), [rrConfigs, i]);
  const dist = distribution(d);
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const sortLv = (a: Level[]) => LEVELS.filter((l) => a.includes(l));
  const bars = (label: string, rows: { value: unknown; pct: number }[]) => (
    <div><b className="small">{label}</b><div className="bars">{rows.map((r) => <div className="b" key={String(r.value)}><span className="small">{typeof r.value === 'number' ? r.value : lvl(String(r.value))}</span><span style={{ width: `${r.pct}%` }} /><span className="small num">{r.pct.toFixed(0)}%</span></div>)}</div></div>
  );
  return (
    <div className="stack">
      <div className="row">
        <select value={i} onChange={(e) => setI(+e.target.value)} style={{ maxWidth: 280 }}>{rrConfigs.map((c, k) => <option key={c.id} value={k}>{c.name}</option>)}</select>
        <button className="btn small" onClick={() => { const n = { ...d, id: 'rr-' + Date.now().toString(36), name: d.name + ' copy' }; save('rrConfigs', [...rrConfigs, n]); setI(rrConfigs.length); }}>Copy as new</button>
      </div>
      <div className="grid2" style={{ alignItems: 'start' }}>
        <section className="panel stack">
          <label className="field"><span>Name</span><input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
          <div><span style={{ color: 'var(--sand)' }}>Peace time</span><div className="row">{PEACE_OPTIONS.map((p) => <label key={p} className="check small"><input type="checkbox" checked={d.pt.includes(p)} onChange={() => setD({ ...d, pt: toggle(d.pt, p).sort((a, b) => a - b) })} /> {p}</label>)}</div></div>
          <div><span style={{ color: 'var(--sand)' }}>Gold (real lobby values)</span><div className="row">{LOBBY_GOLD.map((g) => <label key={g} className="check small"><input type="checkbox" checked={d.gold.includes(g)} onChange={() => setD({ ...d, gold: toggle(d.gold, g).sort((a, b) => a - b) })} /> {g}</label>)}</div></div>
          {(['food', 'res', 'weap'] as const).map((k) => (
            <div key={k}><span style={{ color: 'var(--sand)' }}>{k === 'food' ? 'Food' : k === 'res' ? 'Resources' : 'Weapons'} — allowed levels and their worth</span>
              <table className="t"><tbody><tr>{LEVELS.map((l, li) => (
                <td key={l} className="small"><label className="check"><input type="checkbox" checked={d[k].includes(l)} onChange={() => setD({ ...d, [k]: sortLv(toggle(d[k], l)) })} /> {lvl(l)}</label>
                  <input type="number" value={d.values[k][li]} onChange={(e) => setD({ ...d, values: { ...d.values, [k]: d.values[k].map((v, j) => (j === li ? +e.target.value : v)) } })} style={{ width: 80, marginTop: 4 }} aria-label={`${k} ${l} worth`} /></td>
              ))}</tr></tbody></table>
            </div>
          ))}
          <div className="row">
            <label className="field"><span>Lowest total value</span><input type="number" value={d.minTotal} onChange={(e) => setD({ ...d, minTotal: +e.target.value })} style={{ width: 130 }} /></label>
            <label className="field"><span>Highest total value</span><input type="number" value={d.maxTotal} onChange={(e) => setD({ ...d, maxTotal: +e.target.value })} style={{ width: 130 }} /></label>
            <button className="btn small ghost" onClick={() => setD({ ...d, values: MARKET_VALUES })}>Reset worth to market prices</button>
          </div>
          <div><span style={{ color: 'var(--sand)' }}>Trade rule (for maps without their own)</span><div className="row">{(Object.keys(TRADE_NAMES) as TradeRule[]).map((k) => <label key={k} className="check small"><input type="checkbox" checked={d.trade.includes(k)} onChange={() => setD({ ...d, trade: toggle(d.trade, k) })} /> {TRADE_NAMES[k]}</label>)}</div></div>
          <label className="check"><input type="checkbox" checked={d.useMapRanges} onChange={(e) => setD({ ...d, useMapRanges: e.target.checked })} /> Follow each map's own limits when it has them</label>
          <label className="check"><input type="checkbox" checked={d.randomPositions} onChange={(e) => setD({ ...d, randomPositions: e.target.checked })} /> Roll player positions</label>
          <Err e={err} />
          <button className="btn primary" onClick={() => save('rrConfigs', rrConfigs.map((c, k) => (k === i ? d : c)), 'Randomizer saved')}>Save randomizer</button>
        </section>
        <section className="panel stack">
          <h3>What these settings give</h3>
          <p>{dist.valid} of {dist.all} combinations allowed ({dist.validPct.toFixed(0)}%) · values {dist.min.toLocaleString()}–{dist.max.toLocaleString()}</p>
          <p className="muted small">A level at 0% can never be rolled — widen the value limits.</p>
          {bars('Gold', dist.gold)}{bars('Food', dist.food)}{bars('Resources', dist.res)}{bars('Weapons', dist.weap)}
          <p className="muted small">Worth = market buy price × the goods that level gives (game files): e.g. very high resources = 1000 wood, 1000 stone, 100 iron, 50 hops, 50 ale, 100 pitch, 50 wheat, 50 candles.</p>
        </section>
      </div>
    </div>
  );
}

/* ---------------- rules / history / site ---------------- */

function RulesAdmin() {
  const { rules } = useContent();
  const { save, err } = useSaver();
  const [d, setD] = useState(rules);
  useEffect(() => setD(rules), [rules]);
  return (
    <div className="grid2" style={{ alignItems: 'start' }}>
      <div className="stack"><textarea value={d} onChange={(e) => setD(e.target.value)} style={{ minHeight: 560, fontSize: 15 }} aria-label="Rules text" />
        <p className="muted small"># heading, ## smaller heading, - list item, 1. numbered, **bold**, [link](https://…)</p>
        <Err e={err} /><button className="btn primary" onClick={() => save('rules', d, 'Rules saved')}>Save rules</button></div>
      <div className="panel"><Md text={d} /></div>
    </div>
  );
}

function HistoryAdmin() {
  const { history, players } = useContent();
  const { save, err } = useSaver();
  const [h, setH] = useState(history);
  const [al, setAl] = useState(players.map((p) => `${p.name}: ${p.aliases.join(', ')}`).join('\n'));
  useEffect(() => setH(history), [history]);
  const parse = (txt: string) => txt.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const m = /^(\d+)[.)\s-]+(.+)$/.exec(l); return m ? { place: +m[1], name: m[2].trim() } : null; }).filter(Boolean) as HistoryEntry['placements'];
  return (
    <div className="stack">
      <p className="muted">Past results decide Player 1 and Player 2 in tournaments (P2 = better place in the last official tournament both played). Finished official tournaments on this site are added here by themselves.</p>
      {h.map((e, i) => (
        <section key={e.tournamentId} className="panel stack">
          <div className="grid3">
            <label className="field"><span>Tournament</span><input value={e.name} onChange={(x) => setH(h.map((y, j) => (j === i ? { ...y, name: x.target.value } : y)))} /></label>
            <label className="field"><span>Date</span><input type="date" value={e.date} onChange={(x) => setH(h.map((y, j) => (j === i ? { ...y, date: x.target.value } : y)))} /></label>
            <label className="check"><input type="checkbox" checked={e.official} onChange={(x) => setH(h.map((y, j) => (j === i ? { ...y, official: x.target.checked } : y)))} /> Official</label>
          </div>
          <label className="field"><span>Placements — one per line: "1 Name" (same number for shared places)</span>
            <textarea defaultValue={e.placements.slice().sort((a, b) => a.place - b.place).map((p) => `${p.place} ${p.name}`).join('\n')} onBlur={(x) => setH(h.map((y, j) => (j === i ? { ...y, placements: parse(x.target.value) } : y)))} /></label>
          <button className="btn small ghost" onClick={() => setH(h.filter((_, j) => j !== i))}>Remove this tournament</button>
        </section>
      ))}
      <div className="row"><button className="btn" onClick={() => setH([...h, { tournamentId: 'past-' + Date.now().toString(36), name: 'Past tournament', date: new Date().toISOString().slice(0, 10), official: true, placements: [] }])}>Add a past tournament</button><button className="btn primary" onClick={() => save('history', h, 'History saved')}>Save history</button></div>
      <section className="panel stack">
        <h3>Same player, other names</h3>
        <label className="field"><span>One player per line — "Main name: other name, other name"</span><textarea value={al} onChange={(e) => setAl(e.target.value)} /></label>
        <button className="btn" onClick={() => save('players', al.split('\n').map((l) => l.trim()).filter(Boolean).map((l): PlayerAlias => { const [n, rest = ''] = l.split(':'); return { name: n.trim(), aliases: rest.split(',').map((x) => x.trim()).filter(Boolean) }; }), 'Names saved')}>Save names</button>
      </section>
      <Err e={err} />
    </div>
  );
}

function SiteAdmin() {
  const { site } = useContent();
  const { save, err } = useSaver();
  const [d, setD] = useState<Site>(site);
  useEffect(() => setD(site), [site]);
  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      {(['name', 'tagline', 'discord', 'steamGroup', 'youtube'] as const).map((k) => <label key={k} className="field"><span>{{ name: 'Site name', tagline: 'Tagline', discord: 'Discord invite link', steamGroup: 'Steam group chat link', youtube: 'YouTube channel' }[k]}</span><input value={d[k] ?? ''} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>)}
      <Err e={err} /><button className="btn primary" onClick={() => save('site', d)}>Save</button>
    </div>
  );
}

/* ---------------- users / data ---------------- */

function UsersAdmin() {
  const me = useUser();
  const users = useAsync(() => call<User[]>('users.list'), []);
  const [err, setErr] = useState<unknown>(null);
  return (
    <div className="stack">
      <p className="muted">{me?.role === 'head' ? 'Make trusted people admins. Admins can run official tournaments and change maps, presets and rules.' : 'Only the head admin can change who is an admin.'}</p>
      <Err e={err || users.error} />
      <table className="t"><thead><tr><th>Name</th><th>Role</th><th></th></tr></thead><tbody>
        {(users.data ?? []).map((u) => (
          <tr key={u.id}><td>{u.name}</td><td>{u.role === 'head' ? 'Head admin' : u.role === 'admin' ? 'Admin' : 'Player'}</td>
            <td className="row end">{me?.role === 'head' && u.role !== 'head' && <button className="btn small" onClick={async () => { try { await call('users.setRole', { userId: u.id, role: u.role === 'admin' ? 'player' : 'admin' }); users.reload(); } catch (e) { setErr(e); } }}>{u.role === 'admin' ? 'Remove admin' : 'Make admin'}</button>}</td></tr>
        ))}
      </tbody></table>
    </div>
  );
}

function DraftsAdmin() {
  const drafts = useAsync(() => call<DraftState[]>('draft.list', { limit: 300 }), []);
  const [f, setF] = useState<'all' | 'stopped' | 'done' | 'open'>('all');
  const list = (drafts.data ?? []).filter((d) => f === 'all' || (f === 'open' ? !['done', 'stopped'].includes(d.status) : d.status === f));
  return (
    <div className="stack">
      <p className="muted">Every draft and set played on the site — only admins see this list. Disputed sets are marked "stopped".</p>
      <div className="row">{(['all', 'open', 'done', 'stopped'] as const).map((k) => <button key={k} className={'btn small' + (f === k ? ' primary' : '')} onClick={() => setF(k)}>{{ all: 'All', open: 'In progress', done: 'Finished', stopped: 'Disputed / stopped' }[k]}</button>)}</div>
      <Err e={drafts.error} />
      <table className="t"><thead><tr><th>When</th><th>Players</th><th>Score</th><th>Status</th><th></th></tr></thead><tbody>
        {list.map((d) => { const sc = score(d); return (
          <tr key={d.id}><td className="small">{new Date(d.updatedAt).toLocaleString()}</td><td>{d.names[1]} vs {d.names[2]}{d.tournament && <span className="chip" style={{ marginLeft: 6 }}>tournament</span>}</td><td className="num">{sc[1]}–{sc[2]}</td><td className="small">{d.status}{d.stopReason ? ` — ${d.stopReason}` : ''}</td><td><Link to={`/draft/${d.id}`}>Open</Link></td></tr>
        ); })}
      </tbody></table>
    </div>
  );
}

function RollsAdmin() {
  const rolls = useAsync(() => call<{ at: number; kind: string; data: any; by?: string }[]>('rolls.list', { limit: 300 }), []);
  const { map } = useContent();
  return (
    <div className="stack">
      <p className="muted">Every random roll the site made, in order. Useful when someone says a roll was redone.</p>
      <table className="t"><tbody>{(rolls.data ?? []).map((r, i) => (
        <tr key={i}><td className="small">{new Date(r.at).toLocaleString()}</td><td>{r.kind === 'set' ? `Set ${r.data.code} (${r.data.template})` : r.kind === 'rules' ? `Map-rule roll: ${map(r.data.mapId)?.name ?? r.data.mapId}, ${r.data.pt} PT, ${r.data.gold} gold` : r.kind === 'coin' ? `Coin flip: P1 ${r.data.p1}` : r.kind}</td><td className="small muted">{r.by ?? 'visitor'}</td></tr>
      ))}</tbody></table>
    </div>
  );
}

function SeedBanner() {
  const [missing, setMissing] = useState<string[]>([]);
  const [msg, setMsg] = useState('');
  const { reload } = useContent();
  useEffect(() => {
    if (!ONLINE || !sb) return;
    sb.from('content').select('key').then(({ data }) => {
      const have = new Set((data ?? []).map((r: { key: string }) => r.key));
      setMissing(Object.keys(DEFAULT_CONTENT).filter((k) => !have.has(k)));
    });
  }, []);
  if (!missing.length) return null;
  const seed = async () => {
    try {
      const r = await call<{ seeded: string[] }>('content.seed', { values: Object.fromEntries(missing.map((k) => [k, DEFAULT_CONTENT[k]])) });
      setMsg(`Saved online: ${r.seeded.join(', ')}`); setMissing([]); invalidate(); reload();
    } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div className="note row" style={{ marginBottom: 16 }}>
      <span>The site's starting data (maps, presets, rules …) is not saved in the online database yet: {missing.join(', ')}.</span>
      <button className="btn small primary" onClick={seed}>Save it online now</button>{msg && <span className="small">{msg}</span>}
    </div>
  );
}

export default function Admin() {
  const user = useUser();
  const [qs, setQs] = useSearchParams();
  const tab = (qs.get('tab') ?? 'maps') as TabId;
  if (!isAdmin(user)) return <div className="panel"><h2>Admins only</h2><p className="muted">Log in with an admin account to manage the site.</p></div>;
  const items: [TabId, string][] = [['maps', 'Maps'], ['types', 'Map types'], ['presets', 'Draft presets'], ['templates', 'Set rules'], ['randomizer', 'Randomizer'], ['rules', 'Rules page'], ['history', 'Past results'], ['users', 'Admins'], ['drafts', 'All drafts'], ['rolls', 'Roll log'], ['site', 'Site']];
  return (
    <>
      <h1>Admin</h1>
      <SeedBanner />
      <Tabs value={tab} onChange={(v) => setQs({ tab: v })} items={items} />
      {tab === 'maps' && <MapsAdmin />}
      {tab === 'types' && <TypesAdmin />}
      {tab === 'presets' && <PresetsAdmin />}
      {tab === 'templates' && <TemplatesAdmin />}
      {tab === 'randomizer' && <RandomizerAdmin />}
      {tab === 'rules' && <RulesAdmin />}
      {tab === 'history' && <HistoryAdmin />}
      {tab === 'users' && <UsersAdmin />}
      {tab === 'drafts' && <DraftsAdmin />}
      {tab === 'rolls' && <RollsAdmin />}
      {tab === 'site' && <SiteAdmin />}
    </>
  );
}



import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { HostSettings, MapSet, Preset } from '../engine/types';
import { poolNeeds, requiredPool, validatePreset } from '../engine/draft';
import { call } from '../lib/api';
import { useContent, Err, MapTile, MapPicker, useCopy, CatChip } from '../ui/kit';
import PresetEditor, { stepsText } from '../ui/PresetEditor';
import RecentDrafts from '../ui/RecentDrafts';

export function rememberLinks(id: string, tokens: { 1?: string; 2?: string }) {
  try { const all = JSON.parse(localStorage.getItem('shc2arena:links') || '{}'); all[id] = { ...(all[id] ?? {}), ...tokens }; localStorage.setItem('shc2arena:links', JSON.stringify(all)); } catch { /* ignore */ }
}
export function myLinks(id: string): { 1?: string; 2?: string } {
  try { return JSON.parse(localStorage.getItem('shc2arena:links') || '{}')[id] ?? {}; } catch { return {}; }
}
export const draftUrl = (id: string, token?: string) => `${location.origin}${location.pathname}#/draft/${id}${token ? `?t=${token}` : ''}`;

export function LinksBox({ id, tokens }: { id: string; tokens: { 1?: string; 2?: string } }) {
  const copy = useCopy();
  const rows: [string, string][] = [];
  if (tokens[1]) rows.push(['Player 1 link', draftUrl(id, tokens[1])]);
  if (tokens[2]) rows.push(['Player 2 link', draftUrl(id, tokens[2])]);
  rows.push(['Watch link', draftUrl(id)]);
  rows.push(['Stream overlay', `${location.origin}${location.pathname}#/stream/draft/${id}`]);
  return (
    <div className="links">
      {rows.map(([l, u]) => (
        <div className="linkrow" key={l}><span>{l}</span><input readOnly value={u} onFocus={(e) => e.target.select()} /><button className="btn small" onClick={() => copy(u, `${l} copied`)}>Copy</button></div>
      ))}
      <p className="muted small">Each player link is private — whoever opens it plays that side. Send the other player only his link.</p>
    </div>
  );
}

export default function DraftNew() {
  const { presets, rrConfigs, maps, map } = useContent();
  const [qs] = useSearchParams();
  const nav = useNavigate();
  const [presetId, setPresetId] = useState(presets[0]?.id);
  const [custom, setCustom] = useState<Preset | null>(null);
  const preset: Preset = custom ?? presets.find((p) => p.id === presetId) ?? presets[0];
  const [names, setNames] = useState({ 1: qs.get('p1') ?? '', 2: qs.get('p2') ?? '' });
  const [code, setCode] = useState(qs.get('set') ?? '');
  const [set, setSet] = useState<MapSet | null>(null);
  const [pool, setPool] = useState<string[]>([]);
  const [rrPool, setRrPool] = useState<string[]>([]);
  const [rrCode, setRrCode] = useState('');
  const [hand, setHand] = useState(false);
  const [host, setHost] = useState<HostSettings>({ mode: 'agreed', host: 0 });
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ id: string; tokens: { 1: string; 2: string } } | null>(null);

  const loadSet = async (c: string, forRr = false) => {
    setErr(null);
    try {
      const s = await call<MapSet>('set.get', { code: c });
      if (forRr) setRrPool(s.rrMaps?.length ? s.rrMaps : s.maps);
      else { setSet(s); setPool(s.maps); if (s.rrMaps?.length) setRrPool(s.rrMaps); }
    } catch (e) { setErr(e); }
  };
  useEffect(() => { if (qs.get('set')) loadSet(qs.get('set')!); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const need = poolNeeds(preset);
  const required = requiredPool(preset); // the same check the server makes
  const swap220 = useMemo(() => {
    const fromPool = [...pool, ...rrPool].filter((id) => map(id)?.category === '220');
    return fromPool.length ? fromPool : maps.filter((m) => m.category === '220' && m.active).map((m) => m.id);
  }, [pool, rrPool, maps, map]);
  const problems: string[] = [];
  if (pool.length < required) problems.push(`${preset.name} needs at least ${required} maps in the pool for Bo${preset.bestOf}; it has ${pool.length}.`);
  if (validatePreset(preset).length) problems.push(...validatePreset(preset));
  if (preset.decider === 'map_rule' && !rrPool.length) problems.push('Game 1 uses the map-rule randomizer: load its pool (a set code with a randomizer pool, or a second code).');

  const create = async () => {
    setBusy(true); setErr(null);
    try {
      const rrConfig = rrConfigs.find((c) => c.id === preset.rrConfigId) ?? rrConfigs[0];
      const opts = { preset, names, pool, rrPool: rrPool.length ? rrPool : undefined, rrConfig, setCode: set?.code, host: host.mode === 'swap' ? { ...host, swap220 } : host };
      const r = await call<{ id: string; tokens: { 1: string; 2: string } }>('draft.create', { opts });
      rememberLinks(r.id, r.tokens);
      setCreated(r);
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };

  if (created) return (
    <div className="panel" style={{ maxWidth: 860 }}>
      <h1>Draft ready</h1>
      <p>Send the other player his link. Both press <b>Ready</b> in the draft room and the draft starts.</p>
      <LinksBox id={created.id} tokens={created.tokens} />
      <div className="row" style={{ marginTop: 18 }}>
        <button className="btn primary big p1" onClick={() => nav(`/draft/${created.id}?t=${created.tokens[1]}`)}>Open as {names[1] || 'Player 1'}</button>
        <button className="btn big p2" onClick={() => nav(`/draft/${created.id}?t=${created.tokens[2]}`)}>Open as {names[2] || 'Player 2'}</button>
      </div>
    </div>
  );

  return (
    <>
      <h1>New draft</h1>
      <div style={{ marginBottom: 20 }}><RecentDrafts title="Continue a draft" /></div>
      <div className="grid2" style={{ alignItems: 'start' }}>
        <section className="panel stack">
          <h3>Players</h3>
          <div className="grid2">
            <label className="field"><span style={{ color: 'var(--p1)' }}>Player 1</span><input value={names[1]} onChange={(e) => setNames({ ...names, 1: e.target.value })} placeholder="Name" /></label>
            <label className="field"><span style={{ color: 'var(--p2)' }}>Player 2</span><input value={names[2]} onChange={(e) => setNames({ ...names, 2: e.target.value })} placeholder="Name" /></label>
          </div>
          <p className="muted small">Not sure who is Player 1? <Link to="/set">Flip a coin in the set maker</Link>.</p>
          <h3>Host</h3>
          <div className="row">
            <select value={host.mode} onChange={(e) => setHost({ ...host, mode: e.target.value as HostSettings['mode'] })} style={{ maxWidth: 320 }} aria-label="Host">
              <option value="agreed">Agreed host</option>
              <option value="swap">Host swap (ping veto)</option>
            </select>
            {host.mode === 'agreed' && (
              <select value={host.host ?? 0} onChange={(e) => setHost({ ...host, host: +e.target.value as 0 | 1 | 2 })} style={{ maxWidth: 200 }} aria-label="Who hosts">
                <option value={0}>Not set</option><option value={1}>{names[1] || 'Player 1'} hosts</option><option value={2}>{names[2] || 'Player 2'} hosts</option>
              </select>
            )}
          </div>
          {host.mode === 'swap' && <p className="note small">Each player hosts the map the other picked. Instead of the leftover map, Player 1 chooses one of {swap220.length} 220 maps for game 1 (bans don't apply) and Player 2 hosts it.</p>}
        </section>

        <section className="panel stack">
          <h3>Preset</h3>
          <select value={custom ? 'custom' : presetId} onChange={(e) => { if (e.target.value === 'custom') setCustom({ ...preset, id: 'custom', name: preset.name + ' (custom)', official: false }); else { setCustom(null); setPresetId(e.target.value); } }}>
            {presets.map((p) => <option key={p.id} value={p.id}>{p.name}{p.official ? ' — official' : ''}</option>)}
            <option value="custom">Customize…</option>
          </select>
          {!custom && <><p className="muted">{preset.description}</p><p className="small">{stepsText(preset.steps)} · Bo{preset.bestOf} · {preset.turnSeconds ? `${preset.turnSeconds}s per turn` : 'no timer'}</p></>}
          {custom && <PresetEditor value={custom} onChange={setCustom} />}
        </section>
      </div>

      <section className="panel stack" style={{ marginTop: 20 }}>
        <div className="spread">
          <h3 style={{ margin: 0 }}>Map pool · {pool.length} maps <span className="muted small">(needs {required}{required !== need.min ? ` — ${need.bans} bans + ${required - need.bans} to play` : ''})</span></h3>
          <div className="row">
            <form className="row" onSubmit={(e) => { e.preventDefault(); loadSet(code); }}>
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Set code" style={{ width: 150 }} aria-label="Set code" />
              <button className="btn">Load set</button>
            </form>
            <button className={'btn' + (hand ? ' primary' : '')} onClick={() => setHand(!hand)}>{hand ? 'Done picking' : 'Pick maps by hand'}</button>
            <Link className="btn ghost" to="/set">Roll a new set</Link>
          </div>
        </div>
        {hand ? <MapPicker value={pool} onChange={setPool} maps={maps.filter((m) => m.active)} /> : pool.length ? (
          <div className="tiles">{pool.map((id) => <MapTile key={id} m={map(id)}><span className="tag">{map(id) && <CatChip id={map(id)!.category} />}</span></MapTile>)}</div>
        ) : <p className="muted">Load a set code or pick maps by hand.</p>}
        {(preset.decider === 'map_rule' || rrPool.length > 0) && (
          <>
            <hr className="sep" />
            <div className="spread">
              <h3 style={{ margin: 0 }}>Map-rule randomizer pool · {rrPool.length} maps</h3>
              <form className="row" onSubmit={(e) => { e.preventDefault(); loadSet(rrCode, true); }}>
                <input value={rrCode} onChange={(e) => setRrCode(e.target.value.toUpperCase())} placeholder="Second set code" style={{ width: 170 }} aria-label="Randomizer set code" />
                <button className="btn">Load</button>
              </form>
            </div>
            {rrPool.length ? <div className="tiles">{rrPool.map((id) => <MapTile key={id} m={map(id)} />)}</div> : <p className="muted small">Needed because game 1 comes from the map-rule randomizer.</p>}
          </>
        )}
      </section>

      <div className="stack" style={{ marginTop: 20 }}>
        {problems.map((p) => <p key={p} className={pool.length ? 'err' : 'muted'}>{p}</p>)}
        <Err e={err} />
        <div className="row"><button className="btn primary big" disabled={busy || problems.length > 0} onClick={create}>Create draft</button></div>
      </div>
    </>
  );
}

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MapSet, SetGroup, SetLimit, SetTemplate } from '../engine/types';
import { describeLimit } from '../engine/setmaker';
import { call } from '../lib/api';
import { useContent, MapTile, CatChip, Err, useCopy, useToast, MapPicker } from '../ui/kit';

export function useSetCodes() {
  const save = (s: MapSet) => { try { const list = JSON.parse(localStorage.getItem('shc2arena:mysets') || '[]'); localStorage.setItem('shc2arena:mysets', JSON.stringify([s, ...list.filter((x: MapSet) => x.code !== s.code)].slice(0, 20))); } catch { /* ignore */ } };
  const list = (): MapSet[] => { try { return JSON.parse(localStorage.getItem('shc2arena:mysets') || '[]'); } catch { return []; } };
  return { save, list };
}

export function GroupsEditor({ value, onChange, label }: { value: SetGroup[]; onChange: (v: SetGroup[]) => void; label: string }) {
  const { categories, maps } = useContent();
  const avail = (id: string) => maps.filter((m) => m.active && (id === '*' || m.category === id)).length;
  return (
    <div className="stack">
      <span style={{ color: 'var(--sand)' }}>{label}</span>
      {value.map((g, i) => (
        <div className="row" key={i}>
          <input type="number" min={1} max={30} value={g.count} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, count: Math.max(1, +e.target.value) } : x)))} style={{ width: 80 }} aria-label="How many" />
          <select value={g.category} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, category: e.target.value } : x)))} style={{ maxWidth: 240 }} aria-label="Map type">
            <option value="*">Any type</option>
            {categories.filter((c) => c.id !== 'unsorted').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <span className={'small ' + (avail(g.category) < g.count ? 'err' : 'muted')}>{avail(g.category)} available</span>
          <button className="btn small ghost" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove">Remove</button>
        </div>
      ))}
      <div><button className="btn small" onClick={() => onChange([...value, { category: 'eco', count: 1 }])}>Add map type</button></div>
    </div>
  );
}

export function LimitsEditor({ value, onChange }: { value: SetLimit[]; onChange: (v: SetLimit[]) => void }) {
  return (
    <div className="stack">
      <span style={{ color: 'var(--sand)' }}>Limits</span>
      {value.map((l, i) => (
        <div className="row" key={i}>
          <select value={l.max !== undefined ? 'max' : 'min'} onChange={(e) => onChange(value.map((x, j) => (j === i ? (e.target.value === 'max' ? { attr: x.attr, equals: x.equals, max: x.min ?? 2 } : { attr: x.attr, equals: x.equals, min: x.max ?? 1 }) : x)))} style={{ width: 120 }} aria-label="At most or at least">
            <option value="max">At most</option><option value="min">At least</option>
          </select>
          <input type="number" min={0} value={l.max ?? l.min ?? 0} onChange={(e) => onChange(value.map((x, j) => (j === i ? (x.max !== undefined ? { ...x, max: +e.target.value } : { ...x, min: +e.target.value }) : x)))} style={{ width: 70 }} aria-label="Number of maps" />
          <span>maps with</span>
          <select value={String(l.equals)} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, attr: 'pt', equals: +e.target.value } : x)))} style={{ width: 150 }} aria-label="Peace time">
            {[0, 1, 5, 10, 15, 20].map((p) => <option key={p} value={p}>{p} min peace</option>)}
          </select>
          <button className="btn small ghost" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
      <div><button className="btn small" onClick={() => onChange([...value, { attr: 'pt', equals: 10, max: 2 }])}>Add a limit</button></div>
    </div>
  );
}

export default function SetMaker() {
  const { templates, map } = useContent();
  const nav = useNavigate();
  const copy = useCopy();
  const toast = useToast();
  const codes = useSetCodes();
  const [names, setNames] = useState<[string, string]>(['', '']);
  const [sides, setSides] = useState<{ p1: string; p2: string } | null>(null);
  const [tplId, setTplId] = useState(templates[0]?.id ?? 'custom');
  const base = templates.find((t) => t.id === tplId);
  const [custom, setCustom] = useState<SetTemplate>({ id: 'custom', name: 'Custom set', groups: [{ category: 'eco', count: 9 }], limits: [{ attr: 'pt', equals: 10, max: 3 }], onlyActive: true });
  const [useRr, setUseRr] = useState(false);
  const [manual, setManual] = useState<string[]>([]);
  const [mode, setMode] = useState<'roll' | 'hand'>('roll');
  const [result, setResult] = useState<MapSet | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const tpl: SetTemplate = useMemo(() => {
    const t = tplId === 'custom' ? custom : base ?? custom;
    if (tplId === 'custom' && !useRr) return { ...t, rrGroups: undefined };
    return t;
  }, [tplId, custom, base, useRr]);
  const { categories, maps } = useContent();

  const flip = async () => {
    setErr(null);
    try { setSides(await call('coin.flip', { names: [names[0] || 'Player A', names[1] || 'Player B'] })); } catch (e) { setErr(e); }
  };
  const roll = async () => {
    setBusy(true); setErr(null);
    try {
      const s = mode === 'roll' ? await call<MapSet>('set.roll', { template: tpl }) : await call<MapSet>('set.save', { maps: manual, name: 'Hand-picked set' });
      setResult(s); codes.save(s); toast('Set ready — code ' + s.code);
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  const openDraft = () => {
    if (!result) return;
    const q = new URLSearchParams({ set: result.code });
    if (sides) { q.set('p1', sides.p1); q.set('p2', sides.p2); }
    nav('/draft/new?' + q.toString());
  };

  return (
    <>
      <h1>Set maker</h1>
      <p className="muted">Let the site draw the maps for your set. You get a short code to paste into the draft maker — or open the draft straight away.</p>
      <div className="grid2" style={{ alignItems: 'start' }}>
        <section className="panel stack">
          <h3>1 · Who is Player 1?</h3>
          <div className="grid2">
            <label className="field"><span>First player</span><input value={names[0]} onChange={(e) => setNames([e.target.value, names[1]])} placeholder="Name" /></label>
            <label className="field"><span>Second player</span><input value={names[1]} onChange={(e) => setNames([names[0], e.target.value])} placeholder="Name" /></label>
          </div>
          <div className="row"><button className="btn" onClick={flip}>Flip a coin</button>
            {sides && <span><span className="chip p1">P1</span> {sides.p1} &nbsp; <span className="chip p2">P2</span> {sides.p2}</span>}
          </div>
          <p className="muted small">Player 1 bans first. In tournaments the site sets this from past results instead.</p>
        </section>

        <section className="panel stack">
          <h3>2 · Which maps?</h3>
          <div className="tabs" style={{ marginBottom: 0 }}>
            <button className={mode === 'roll' ? 'on' : ''} onClick={() => setMode('roll')}>Random by rules</button>
            <button className={mode === 'hand' ? 'on' : ''} onClick={() => setMode('hand')}>Pick by hand</button>
          </div>
          {mode === 'roll' ? (
            <>
              <label className="field"><span>Set rules</span>
                <select value={tplId} onChange={(e) => setTplId(e.target.value)}>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  <option value="custom">My own rules…</option>
                </select>
              </label>
              {tplId === 'custom' ? (
                <>
                  <GroupsEditor value={custom.groups} onChange={(g) => setCustom({ ...custom, groups: g })} label="Draft pool" />
                  <LimitsEditor value={custom.limits} onChange={(l) => setCustom({ ...custom, limits: l })} />
                  <label className="check"><input type="checkbox" checked={useRr} onChange={(e) => { setUseRr(e.target.checked); if (e.target.checked && !custom.rrGroups) setCustom({ ...custom, rrGroups: [{ category: 'eco', count: 8 }] }); }} /> Also draw a separate pool for the map-rule randomizer</label>
                  {useRr && <GroupsEditor value={custom.rrGroups ?? []} onChange={(g) => setCustom({ ...custom, rrGroups: g })} label="Randomizer pool (no map repeats from the draft pool)" />}
                </>
              ) : base && (
                <p className="note small">{base.groups.map((g) => `${g.count} ${categories.find((c) => c.id === g.category)?.name ?? 'any'}`).join(' + ')}{base.limits.length ? ' · ' + base.limits.map(describeLimit).join(', ') : ''}{base.rrGroups ? ` · plus a randomizer pool of ${base.rrGroups.map((g) => `${g.count} ${categories.find((c) => c.id === g.category)?.name ?? 'any'}`).join(' + ')}` : ''}</p>
              )}
            </>
          ) : <p className="muted small">Choose the maps below the page, then press "Save this set".</p>}
          <Err e={err} />
          <div className="row"><button className="btn primary big" onClick={roll} disabled={busy || (mode === 'hand' && !manual.length)}>{mode === 'roll' ? (result ? 'Roll again' : 'Roll the set') : 'Save this set'}</button></div>
        </section>
      </div>

      {mode === 'hand' && <section className="panel" style={{ marginTop: 20 }}><MapPicker value={manual} onChange={setManual} maps={maps.filter((m) => m.active)} /></section>}

      {result && (
        <section className="panel" style={{ marginTop: 24 }}>
          <div className="spread">
            <div><span className="muted small">Set code</span><div className="code copy" onClick={() => copy(result.code, 'Code copied')} title="Copy">{result.code}</div></div>
            <div className="row">
              <button className="btn" onClick={() => copy(result.code, 'Code copied')}>Copy code</button>
              <a className="btn ghost" href={`#/stream/set/${result.code}`} target="_blank" rel="noreferrer">Stream reveal</a>
              <button className="btn primary" onClick={openDraft}>Open in draft maker</button>
            </div>
          </div>
          <h3 style={{ marginTop: 16 }}>Draft pool · {result.maps.length} maps</h3>
          <div className="tiles">{result.maps.map((id) => <MapTile key={id} m={map(id)}><span className="tag">{map(id) && <CatChip id={map(id)!.category} />}</span></MapTile>)}</div>
          {result.rrMaps?.length ? (<>
            <h3 style={{ marginTop: 20 }}>Map-rule randomizer pool · {result.rrMaps.length} maps</h3>
            <p className="muted small">This pool travels with the same code.</p>
            <div className="tiles">{result.rrMaps.map((id) => <MapTile key={id} m={map(id)} />)}</div>
          </>) : null}
          <p className="muted small" style={{ marginTop: 12 }}>Every roll is saved in the site's roll log, so nobody can quietly re-roll.</p>
        </section>
      )}

      {codes.list().length > 0 && (
        <section style={{ marginTop: 28 }}>
          <h3>Your recent sets</h3>
          <div className="row">{codes.list().map((s) => <button key={s.code} className="btn small" onClick={() => setResult(s)}>{s.code} · {s.maps.length} maps</button>)}</div>
        </section>
      )}
    </>
  );
}

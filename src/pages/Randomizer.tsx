import { useState } from 'react';
import type { MapSet, RolledRules } from '../engine/types';
import { distribution } from '../engine/randomizer';
import { call } from '../lib/api';
import { useContent, Err, RollCard, MapPicker, lvl, useToast } from '../ui/kit';

export default function Randomizer() {
  const { rrConfigs, maps } = useContent();
  const toast = useToast();
  const [cfgId, setCfgId] = useState(rrConfigs[0]?.id);
  const cfg = rrConfigs.find((c) => c.id === cfgId) ?? rrConfigs[0];
  const [source, setSource] = useState<'code' | 'pick'>('code');
  const [code, setCode] = useState('');
  const [pool, setPool] = useState<string[]>([]);
  const [setInfo, setSetInfo] = useState<MapSet | null>(null);
  const [rolls, setRolls] = useState<RolledRules[]>([]);
  const [noRepeat, setNoRepeat] = useState(true);
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const d = distribution(cfg);

  const loadCode = async () => {
    setErr(null);
    try {
      const s = await call<MapSet>('set.get', { code });
      setSetInfo(s);
      const p = s.rrMaps?.length ? s.rrMaps : s.maps;
      setPool(p);
      toast(s.rrMaps?.length ? `Loaded the randomizer pool of ${s.code}` : `Loaded ${p.length} maps from ${s.code}`);
    } catch (e) { setErr(e); }
  };
  const roll = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await call<RolledRules>('rules.roll', { config: cfg, pool, exclude: noRepeat ? rolls.map((x) => x.mapId) : [], label: setInfo?.code });
      setRolls([r, ...rolls]);
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };

  return (
    <>
      <h1>Map-rule randomizer</h1>
      <p className="muted">Rolls one map from a pool plus its peace time, starting gold, food, resources, weapons and positions. The total starting value always stays inside the limits, so you never get 500 gold with nothing, or 2500 gold with everything maxed.</p>
      <div className="grid2" style={{ alignItems: 'start' }}>
        <section className="panel stack">
          <h3>Pool</h3>
          <div className="tabs" style={{ marginBottom: 0 }}>
            <button className={source === 'code' ? 'on' : ''} onClick={() => setSource('code')}>From a set code</button>
            <button className={source === 'pick' ? 'on' : ''} onClick={() => setSource('pick')}>Pick maps</button>
          </div>
          {source === 'code' ? (
            <form className="row" onSubmit={(e) => { e.preventDefault(); loadCode(); }}>
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Set code, e.g. K7Q2MD" style={{ maxWidth: 220 }} />
              <button className="btn">Load</button>
            </form>
          ) : null}
          <p className="small muted">{pool.length ? `${pool.length} maps in the pool` : 'No maps yet'}{setInfo ? ` · set ${setInfo.code}${setInfo.rrMaps?.length ? ' (randomizer pool)' : ''}` : ''}</p>
          <label className="check"><input type="checkbox" checked={noRepeat} onChange={(e) => setNoRepeat(e.target.checked)} /> Don't roll a map that was already rolled here</label>
          <Err e={err} />
          <button className="btn primary big" disabled={!pool.length || busy} onClick={roll}>Roll</button>
        </section>
        <section className="panel stack">
          <h3>Settings</h3>
          {rrConfigs.length > 1 && (
            <label className="field"><span>Randomizer settings</span><select value={cfgId} onChange={(e) => setCfgId(e.target.value)}>{rrConfigs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          )}
          <table className="t"><tbody>
            <tr><td>Peace time</td><td>{cfg.pt.join(' or ')} min</td></tr>
            <tr><td>Gold</td><td>{cfg.gold.join(', ')}</td></tr>
            <tr><td>Food</td><td>{lvl(cfg.food[0])} to {lvl(cfg.food[cfg.food.length - 1])}</td></tr>
            <tr><td>Resources</td><td>{lvl(cfg.res[0])} to {lvl(cfg.res[cfg.res.length - 1])}</td></tr>
            <tr><td>Weapons</td><td>{lvl(cfg.weap[0])} to {lvl(cfg.weap[cfg.weap.length - 1])}</td></tr>
            <tr><td>Starting value</td><td>{cfg.minTotal.toLocaleString()} – {cfg.maxTotal.toLocaleString()} ({Math.round(d.validPct)}% of combinations allowed)</td></tr>
            <tr><td>Map limits</td><td>{cfg.useMapRanges ? 'Maps with their own limits (e.g. Sunkenlands) are rolled inside them' : 'Ignored'}</td></tr>
          </tbody></table>
          <p className="muted small">Value = gold + what the starting goods would cost at the market (prices from the game files). Admins can change all of this.</p>
        </section>
      </div>
      {source === 'pick' && <section className="panel" style={{ marginTop: 20 }}><MapPicker value={pool} onChange={(p) => { setPool(p); setSetInfo(null); }} maps={maps.filter((m) => m.active)} /></section>}
      {rolls.length > 0 && (
        <section className="stack" style={{ marginTop: 24 }}>
          {rolls.map((r, i) => <RollCard key={rolls.length - i} r={r} title={i === 0 ? 'Latest roll' : `Roll ${rolls.length - i}`} />)}
        </section>
      )}
    </>
  );
}

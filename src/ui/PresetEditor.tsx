import type { Preset, Step } from '../engine/types';
import { poolNeeds, validatePreset } from '../engine/draft';
import { useContent } from './kit';

const SIDE_LABEL: Record<number, string> = { 1: 'P1', 2: 'P2', 0: 'Site', 3: 'Both' };

export function stepsText(steps: Step[]) {
  return steps.map((s) => `${SIDE_LABEL[s.side]} ${s.kind}${s.hidden ? ' (hidden)' : ''}`).join(' · ');
}

export default function PresetEditor({ value, onChange }: { value: Preset; onChange: (p: Preset) => void }) {
  const { rrConfigs } = useContent();
  const set = (patch: Partial<Preset>) => onChange({ ...value, ...patch });
  const setStep = (i: number, patch: Partial<Step>) => set({ steps: value.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const move = (i: number, d: number) => { const st = value.steps.slice(); const [x] = st.splice(i, 1); st.splice(i + d, 0, x); set({ steps: st }); };
  const errs = validatePreset(value);
  const need = poolNeeds(value);
  return (
    <div className="stack">
      <div className="grid3">
        <label className="field"><span>Name</span><input value={value.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="field"><span>Best of</span><select value={value.bestOf} onChange={(e) => set({ bestOf: +e.target.value })}>{[1, 3, 5, 7, 9].map((n) => <option key={n} value={n}>Bo{n}</option>)}</select></label>
        <label className="field"><span>Time per turn</span><select value={value.turnSeconds} onChange={(e) => set({ turnSeconds: +e.target.value })}>{[0, 30, 45, 60, 90, 120, 180, 300].map((n) => <option key={n} value={n}>{n ? `${n} seconds` : 'No timer'}</option>)}</select></label>
      </div>
      <label className="field"><span>Description</span><input value={value.description ?? ''} onChange={(e) => set({ description: e.target.value })} /></label>
      <div>
        <span style={{ color: 'var(--sand)' }}>Steps</span>
        <table className="t" style={{ marginTop: 6 }}>
          <tbody>
            {value.steps.map((s, i) => (
              <tr key={i}>
                <td style={{ width: 40 }} className="muted">{i + 1}</td>
                <td><select value={s.side} onChange={(e) => setStep(i, { side: +e.target.value as Step['side'] })} aria-label="Who">
                  <option value={1}>Player 1</option><option value={2}>Player 2</option><option value={3}>Both at once</option><option value={0}>Site (random)</option>
                </select></td>
                <td><select value={s.kind} onChange={(e) => setStep(i, { kind: e.target.value as Step['kind'] })} aria-label="Action"><option value="ban">bans</option><option value="pick">picks</option></select></td>
                <td><label className="check small"><input type="checkbox" checked={!!s.hidden} onChange={(e) => setStep(i, { hidden: e.target.checked })} /> hidden</label></td>
                <td className="row end" style={{ flexWrap: 'nowrap' }}>
                  <button className="btn small ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">Up</button>
                  <button className="btn small ghost" disabled={i === value.steps.length - 1} onClick={() => move(i, 1)} aria-label="Move down">Down</button>
                  <button className="btn small ghost" onClick={() => set({ steps: value.steps.filter((_, j) => j !== i) })}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn small" onClick={() => set({ steps: [...value.steps, { side: 1, kind: 'ban' }] })}>Add P1 step</button>
          <button className="btn small" onClick={() => set({ steps: [...value.steps, { side: 2, kind: 'ban' }] })}>Add P2 step</button>
          <button className="btn small" onClick={() => set({ steps: [...value.steps, { side: 0, kind: 'ban' }] })}>Add site random step</button>
        </div>
      </div>
      <div className="grid2">
        <label className="field"><span>Game 1</span>
          <select value={value.decider} onChange={(e) => set({ decider: e.target.value as Preset['decider'] })}>
            <option value="leftover">The map left (the site draws one if several are left)</option>
            <option value="map_rule">Map-rule randomizer (its own pool)</option>
            <option value="none">A random drafted map</option>
          </select>
        </label>
        {value.decider === 'map_rule' && (
          <label className="field"><span>Randomizer settings</span>
            <select value={value.rrConfigId ?? rrConfigs[0]?.id} onChange={(e) => set({ rrConfigId: e.target.value })}>{rrConfigs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </label>
        )}
      </div>
      <label className="check"><input type="checkbox" checked={value.fillRandom} onChange={(e) => set({ fillRandom: e.target.checked })} /> If the picks are not enough for Bo{value.bestOf}, the site adds random maps from what is left</label>
      <label className="check"><input type="checkbox" checked={value.loserChooses} onChange={(e) => set({ loserChooses: e.target.checked })} /> After game 1 the loser chooses the next map (the other player chooses the position)</label>
      <label className="check"><input type="checkbox" checked={value.onTimeout === 'random'} onChange={(e) => set({ onTimeout: e.target.checked ? 'random' : 'wait' })} /> When time runs out the site chooses at random for the player</label>
      <p className="note small">Needs at least {need.min} maps in the pool ({need.bans} bans + {need.picks} picks{value.decider === 'leftover' ? ' + 1 left for game 1' : ''}). Games available: {(value.decider !== 'none' ? 1 : 0) + need.picks} of {value.bestOf}{(value.decider !== 'none' ? 1 : 0) + need.picks < value.bestOf ? (value.fillRandom ? ' — the site will add the rest at random' : ' — not enough, turn on random fill') : ''}.</p>
      {errs.map((e) => <p key={e} className="err">{e}</p>)}
    </div>
  );
}

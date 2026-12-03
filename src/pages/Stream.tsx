import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { MapSet } from '../engine/types';
import { call } from '../lib/api';
import { score } from '../engine/draft';
import { useContent, MapThumb, CatChip, Err } from '../ui/kit';
import { Board, useDraft } from './DraftRoom';

function SetReveal({ code }: { code: string }) {
  const { map } = useContent();
  const [set, setSet] = useState<MapSet | null>(null);
  const [shown, setShown] = useState(0);
  const [err, setErr] = useState<unknown>(null);
  useEffect(() => { call<MapSet>('set.get', { code }).then(setSet, setErr); }, [code]);
  const all = set ? [...set.maps, ...(set.rrMaps ?? [])] : [];
  return (
    <div className="reveal-wrap">
      <div style={{ width: '100%', maxWidth: 1400 }}>
        <div className="spread" style={{ marginBottom: 18 }}>
          <h1 style={{ margin: 0 }}>Map pool · {code}</h1>
          {set && <button className="btn primary big" onClick={() => setShown(Math.min(all.length, shown + 1))} disabled={shown >= all.length}>{shown === 0 ? 'Reveal the first map' : shown < all.length ? 'Next map' : 'All revealed'}</button>}
        </div>
        <Err e={err} />
        <div className="reveal">
          {all.map((id, i) => {
            const m = map(id);
            return (
              <div key={id} className={'flip' + (i < shown ? ' on' : '')}>
                <div className="inner">
                  <div className="front">{i + 1}</div>
                  <div className="back tile"><MapThumb m={m} /><div className="cap"><span className="nm">{m?.name}</span>{m && <CatChip id={m.category} />}{set?.rrMaps?.includes(id) && <span className="meta">randomizer pool</span>}</div></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function DraftOverlay({ id }: { id: string }) {
  const { view } = useDraft(id, null);
  if (!view) return <p className="muted">Loading…</p>;
  const s = view.state; const sc = score(s);
  return (
    <div>
      <div className="spread" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}><span style={{ color: 'var(--p1)' }}>{s.names[1]}</span> <span className="muted">vs</span> <span style={{ color: 'var(--p2)' }}>{s.names[2]}</span></h1>
        {s.status !== 'lobby' && s.status !== 'drafting' && <div className="score">{sc[1]} – {sc[2]}</div>}
      </div>
      <Board s={s} side={0} compact />
    </div>
  );
}

export default function Stream() {
  const { kind, id = '' } = useParams();
  if (kind === 'set') return <SetReveal code={id} />;
  if (kind === 'draft') return <DraftOverlay id={id} />;
  return <p>Unknown overlay</p>;
}

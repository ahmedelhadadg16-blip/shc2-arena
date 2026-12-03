import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { MapSet, Side } from '../engine/types';
import { call } from '../lib/api';
import { currentGame, score } from '../engine/draft';
import { useContent, MapThumb, CatChip, Err } from '../ui/kit';
import { Board, Steps, TurnBanner, useDraft } from './DraftRoom';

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
  const { map } = useContent();
  const { view, err } = useDraft(id, null);
  if (!view) return err ? <Err e={err} /> : <p className="muted">Loading…</p>;
  const s = view.state; const sc = score(s);
  const g = currentGame(s);
  return (
    <div className="overlay">
      <div className="spread" style={{ marginBottom: 12 }}>
        <h1 style={{ margin: 0 }}><span style={{ color: 'var(--p1)' }}>{s.names[1]}</span> <span className="muted">vs</span> <span style={{ color: 'var(--p2)' }}>{s.names[2]}</span></h1>
        {s.status !== 'lobby' && s.status !== 'drafting' && <div className="score">{sc[1]} – {sc[2]}</div>}
      </div>
      {s.status === 'lobby' && <p className="turn">Waiting for both players to be ready · {s.preset.name} · Bo{s.preset.bestOf}</p>}
      {s.status === 'drafting' && <TurnBanner s={s} side={0} />}
      {(s.status === 'lobby' || s.status === 'drafting') && <Steps s={s} />}
      {s.status !== 'lobby' && s.status !== 'drafting' && s.games.length > 0 && (
        <div className="ov-games">
          {s.games.map((x) => {
            const m = x.mapId ? map(x.mapId) : undefined;
            return (
              <div key={x.n} className={'ov-game' + (g?.n === x.n && s.status === 'series' ? ' now' : '')}>
                <span className="muted small">Game {x.n}</span>
                <b>{m?.name ?? (x.chooser ? `${s.names[x.chooser as Side]} chooses` : '—')}</b>
                <span className="small" style={{ color: x.result === 1 ? 'var(--p1)' : x.result === 2 ? 'var(--p2)' : 'var(--muted)' }}>{x.result ? (x.result === 'draw' ? 'Draw' : `${s.names[x.result]} won`) : g?.n === x.n ? 'Playing' : ''}</span>
              </div>
            );
          })}
        </div>
      )}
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

import { useState } from 'react';
import type { MapDef } from '../engine/types';
import { useContent, MapTile, CatChip, Modal, MapThumb, settingsLine, gold, lvl, tradeName } from '../ui/kit';
import { asset } from '../lib/api';

export function MapDetail({ m, onClose }: { m: MapDef; onClose: () => void }) {
  const steam = m.workshopId ? `https://steamcommunity.com/sharedfiles/filedetails/?id=${m.workshopId}` : '';
  return (
    <Modal onClose={onClose}>
      <div className="grid2" style={{ gridTemplateColumns: '280px 1fr' }}>
        <MapThumb m={m} className="img" />
        <div>
          <div className="spread"><h2 style={{ margin: 0 }}>{m.name}{m.edition && <span className="muted"> {m.edition}</span>}</h2><button className="btn small ghost" onClick={onClose}>Close</button></div>
          <p className="row"><CatChip id={m.category} /><span className="chip">{m.players}</span>{!m.active && <span className="chip">Not in rotation</span>}</p>
          {settingsLine(m) && <p>{settingsLine(m)}</p>}
          {m.settings?.notes && <p className="muted">{m.settings.notes}</p>}
          {m.rr && (
            <p className="note small">Randomizer limits for this map: {m.rr.gold && `gold ${gold(m.rr.gold[0])}–${gold(m.rr.gold[1])}`}{m.rr.goods && `, goods ${lvl(m.rr.goods[0])}–${lvl(m.rr.goods[1])}`}{m.rr.pt && `, peace ${m.rr.pt.join(' / ')} min`}{m.rr.trade && `, trade: ${m.rr.trade.map(tradeName).join(' / ')}`}</p>
          )}
          <div className="row" style={{ margin: '14px 0' }}>
            {m.file && <a className="btn primary" href={asset(m.file)} download>Download map file</a>}
            {steam && <a className="btn" href={steam} target="_blank" rel="noreferrer">Subscribe on Steam</a>}
          </div>
        </div>
      </div>
      {(m.briefing || m.rules) && <><hr className="sep" /><h3>Map rules</h3>{m.rules && <p style={{ whiteSpace: 'pre-line' }}>{m.rules}</p>}{m.briefing && <p style={{ whiteSpace: 'pre-line' }} className="muted">{m.briefing}</p>}</>}
    </Modal>
  );
}

export default function Maps() {
  const { maps, categories } = useContent();
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<MapDef | null>(null);
  const list = maps.filter((m) => (cat === 'all' || m.category === cat) && (!q || m.name.toLowerCase().includes(q.toLowerCase())));
  const counts = new Map<string, number>();
  for (const m of maps) counts.set(m.category, (counts.get(m.category) ?? 0) + 1);
  return (
    <>
      <h1>Maps</h1>
      <div className="row" style={{ marginBottom: 18 }}>
        <button className={'btn small' + (cat === 'all' ? ' primary' : '')} onClick={() => setCat('all')}>All ({maps.length})</button>
        {categories.filter((c) => counts.get(c.id)).map((c) => (
          <button key={c.id} className={'btn small' + (cat === c.id ? ' primary' : '')} onClick={() => setCat(c.id)}>{c.name} ({counts.get(c.id)})</button>
        ))}
        <input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 220, marginLeft: 'auto' }} />
      </div>
      <div className="tiles">
        {list.map((m) => <MapTile key={m.id} m={m} onClick={() => setOpen(m)}><span className="tag"><CatChip id={m.category} /></span></MapTile>)}
      </div>
      {!list.length && <p className="muted">No map matches.</p>}
      {open && <MapDetail m={open} onClose={() => setOpen(null)} />}
    </>
  );
}

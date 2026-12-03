import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { MapDef } from '../engine/types';
import { useContent, MapTile, CatChip, Modal, settingsLine, gold, lvl, tradeName, useCopy } from '../ui/kit';
import { asset } from '../lib/api';

const mb = (n?: number) => (n ? `${(n / 1048576).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB` : '');
export const mapUrl = (id: string) => `${location.origin}${location.pathname}#/maps?map=${encodeURIComponent(id)}`;

export function MapDetail({ m, onClose }: { m: MapDef; onClose: () => void }) {
  const copy = useCopy();
  const steam = m.workshopId ? `https://steamcommunity.com/sharedfiles/filedetails/?id=${m.workshopId}` : '';
  const photos = (m.photos?.length ? m.photos : m.thumb ? [m.thumb] : []).filter(Boolean);
  const [i, setI] = useState(0);
  const main = photos[Math.min(i, photos.length - 1)];
  return (
    <Modal onClose={onClose}>
      <div className="map-detail">
        <div className="stack">
          <div className="img big" style={{ backgroundImage: main ? `url("${asset(main)}")` : undefined }} role="img" aria-label={`${m.name} — photo ${i + 1}`} />
          {photos.length > 1 && (
            <div className="thumbs" role="tablist" aria-label="Photos">
              {photos.map((p, k) => <button key={p} role="tab" aria-selected={k === i} className={k === i ? 'on' : ''} style={{ backgroundImage: `url("${asset(p)}")` }} onClick={() => setI(k)} aria-label={`Photo ${k + 1}`} />)}
            </div>
          )}
        </div>
        <div>
          <div className="spread"><h2 style={{ margin: 0 }}>{m.name}{m.edition && <span className="muted"> {m.edition}</span>}</h2><button className="btn small ghost" onClick={onClose}>Close</button></div>
          <p className="row"><CatChip id={m.category} /><span className="chip">{m.players}</span>{!m.active && <span className="chip">Older version — not in rotation</span>}</p>
          {settingsLine(m) && <p>{settingsLine(m)}</p>}
          {m.settings?.notes && <p className="muted">{m.settings.notes}</p>}
          {m.rr && (
            <p className="note small">Randomizer limits for this map: {m.rr.gold && `gold ${gold(m.rr.gold[0])}–${gold(m.rr.gold[1])}`}{m.rr.goods && `, goods ${lvl(m.rr.goods[0])}–${lvl(m.rr.goods[1])}`}{m.rr.pt && `, peace ${m.rr.pt.join(' / ')} min`}{m.rr.trade && `, trade: ${m.rr.trade.map(tradeName).join(' / ')}`}</p>
          )}
          <div className="row" style={{ margin: '14px 0' }}>
            {m.file && <a className="btn primary" href={asset(m.file)} download>Download map file{m.fileSize ? ` (${mb(m.fileSize)})` : ''}</a>}
            {steam && <a className="btn" href={steam} target="_blank" rel="noreferrer">Subscribe on Steam</a>}
            <button className="btn ghost" onClick={() => copy(mapUrl(m.id), 'Link to this map copied')}>Copy link</button>
          </div>
        </div>
      </div>
      {(m.briefing || m.rules) && <><hr className="sep" /><h3>Map rules</h3>{m.rules && <p style={{ whiteSpace: 'pre-line' }}>{m.rules}</p>}{m.briefing && <p style={{ whiteSpace: 'pre-line' }} className="muted">{m.briefing}</p>}</>}
    </Modal>
  );
}

export default function Maps() {
  const { maps, categories, map } = useContent();
  const [qs, setQs] = useSearchParams();
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [old, setOld] = useState(false);
  const open = qs.get('map') ? map(qs.get('map')!) ?? null : null;
  const setOpen = (m: MapDef | null) => setQs(m ? { map: m.id } : {}, { replace: !m });
  const shown = maps.filter((m) => m.active || old);
  const oldCount = maps.filter((m) => !m.active).length;
  const list = shown.filter((m) => (cat === 'all' || m.category === cat) && (!q || m.name.toLowerCase().includes(q.toLowerCase())));
  const counts = new Map<string, number>();
  for (const m of shown) counts.set(m.category, (counts.get(m.category) ?? 0) + 1);
  return (
    <>
      <h1>Maps</h1>
      <div className="row" style={{ marginBottom: 18 }}>
        <button className={'btn small' + (cat === 'all' ? ' primary' : '')} onClick={() => setCat('all')}>All ({shown.length})</button>
        {categories.filter((c) => counts.get(c.id)).map((c) => (
          <button key={c.id} className={'btn small' + (cat === c.id ? ' primary' : '')} onClick={() => setCat(c.id)}>{c.name} ({counts.get(c.id)})</button>
        ))}
        <span className="row" style={{ marginLeft: 'auto' }}>
          {oldCount > 0 && <label className="check small"><input type="checkbox" checked={old} onChange={(e) => { setOld(e.target.checked); if (!e.target.checked) setCat('all'); }} /> Show older versions ({oldCount})</label>}
          <input placeholder="Search maps" aria-label="Search maps" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 220 }} />
        </span>
      </div>
      <div className="tiles">
        {list.map((m) => <MapTile key={m.id} m={m} onClick={() => setOpen(m)} className={m.active ? '' : 'old'}><span className="tag"><CatChip id={m.category} /></span></MapTile>)}
      </div>
      {!list.length && <p className="muted">No map matches.</p>}
      {open && <MapDetail m={open} onClose={() => setOpen(null)} />}
    </>
  );
}

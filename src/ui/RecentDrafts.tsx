import { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgetDraft, isOpen, recentDrafts, recentHref, type RecentDraft } from '../lib/recent';

const STATUS: Record<RecentDraft['status'], string> = { lobby: 'Waiting for players', drafting: 'Drafting', series: 'Series running', done: 'Finished', stopped: 'Stopped' };

/** "Your drafts" — every draft this browser opened, newest first, with the player's own link. */
export default function RecentDrafts({ onlyOpen = false, title = 'Your drafts', limit = 6 }: { onlyOpen?: boolean; title?: string; limit?: number }) {
  const [list, setList] = useState(recentDrafts);
  const shown = list.filter((r) => !onlyOpen || (isOpen(r) && Date.now() - r.at < 3 * 864e5)).slice(0, limit);
  if (!shown.length) return null;
  return (
    <section className="panel stack recent">
      <h3>{title}</h3>
      <ul className="recent-list">
        {shown.map((r) => (
          <li key={r.id}>
            <Link to={recentHref(r)}>
              <b><span style={{ color: 'var(--p1)' }}>{r.names[1]}</span> <span className="muted">vs</span> <span style={{ color: 'var(--p2)' }}>{r.names[2]}</span></b>
              <span className="muted small">Bo{r.bestOf} · {STATUS[r.status] ?? r.status}{r.side ? ` · you play ${r.names[r.side]}` : ' · watching'}{r.title ? ` · ${r.title}` : ''}</span>
            </Link>
            <button className="btn small ghost" aria-label={`Remove ${r.names[1]} vs ${r.names[2]} from this list`} title="Remove from this list" onClick={() => { forgetDraft(r.id); setList(recentDrafts()); }}>✕</button>
          </li>
        ))}
      </ul>
      <p className="muted small">Saved in this browser only. Your player link is kept here, so you can close the tab and come back.</p>
    </section>
  );
}

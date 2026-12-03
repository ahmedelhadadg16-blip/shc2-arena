import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Tournament } from '../engine/types';
import { FORMATS } from '../engine/tournament';
import { call } from '../lib/api';
import { useAsync, useUser, isAdmin, Err } from '../ui/kit';

export default function Tournaments() {
  const user = useUser();
  const nav = useNavigate();
  const list = useAsync(() => call<any[]>('tournament.list'), []);
  const [name, setName] = useState('');
  const [official, setOfficial] = useState(true);
  const [err, setErr] = useState<unknown>(null);
  const create = async () => {
    setErr(null);
    try { const t = await call<Tournament>('tournament.create', { name, official: isAdmin(user) && official }); nav(`/t/${t.id}?tab=organize`); } catch (e) { setErr(e); }
  };
  const fmt = (id?: string) => FORMATS.find((f) => f.id === id)?.name ?? '';
  const rows = list.data ?? [];
  const groups: [string, any[]][] = [
    ['Running', rows.filter((t) => t.status === 'running')],
    ['Open for sign-up', rows.filter((t) => t.status === 'registration')],
    ['Being set up', rows.filter((t) => t.status === 'setup')],
    ['Finished', rows.filter((t) => t.status === 'finished')],
  ];
  return (
    <>
      <h1>Tournaments</h1>
      <section className="panel stack" style={{ marginBottom: 24 }}>
        <h3>Run a tournament</h3>
        {user ? (
          <>
            <div className="row">
              <input placeholder="Tournament name" value={name} onChange={(e) => setName(e.target.value)} style={{ maxWidth: 380 }} />
              {isAdmin(user) && <label className="check"><input type="checkbox" checked={official} onChange={(e) => setOfficial(e.target.checked)} /> Official</label>}
              <button className="btn primary" disabled={!name.trim()} onClick={create}>Create</button>
            </div>
            <p className="muted small">{isAdmin(user) ? 'Official tournaments count for Player 1/2 seeding.' : 'Your tournament is a community tournament: you add the players and run it yourself.'}</p>
          </>
        ) : <p className="muted">Log in to create a tournament. Anyone can organize a community tournament; admins run the official ones.</p>}
        <Err e={err} />
      </section>
      {list.loading ? <p className="muted">Loading…</p> : !rows.length ? <p className="muted">No tournaments yet.</p> : groups.filter(([, l]) => l.length).map(([label, l]) => (
        <section key={label} style={{ marginBottom: 24 }}>
          <h3>{label}</h3>
          <table className="t">
            <thead><tr><th>Name</th><th></th><th>Format</th><th className="num">Players</th><th>Organizer</th></tr></thead>
            <tbody>{l.map((t) => (
              <tr key={t.id}>
                <td><Link to={`/t/${t.id}`}>{t.name}</Link></td>
                <td>{t.official ? <span className="chip official">Official</span> : <span className="chip">Community</span>}</td>
                <td className="small">{fmt(t.format)}</td>
                <td className="num">{t.entrants}</td>
                <td className="small muted">{t.ownerName}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>
      ))}
    </>
  );
}

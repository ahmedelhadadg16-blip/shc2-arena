import { Link } from 'react-router-dom';
import { useContent, useAsync, MapThumb } from '../ui/kit';
import { call } from '../lib/api';

export default function Home() {
  const { site, maps } = useContent();
  const tours = useAsync(() => call<any[]>('tournament.list'), []);
  const showcase = maps.filter((m) => m.thumb && m.category !== 'unsorted').slice(0, 9);
  const live = (tours.data ?? []).filter((t) => t.status !== 'finished').slice(0, 5);
  return (
    <>
      <section className="hero">
        <div>
          <h1>Fair maps for every Crusader 2 duel</h1>
          <p className="lede">{site.tagline}. Ban and pick with a friend over a link, roll a random set or random map settings, and run a whole tournament — every random roll is made by the site and logged.</p>
          <div className="row" style={{ marginTop: 22 }}>
            <Link className="btn primary big" to="/draft/new">Start a draft</Link>
            <Link className="btn big" to="/tournaments">Tournaments</Link>
          </div>
        </div>
        <div className="tiles" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }} aria-hidden="true">
          {showcase.map((m, i) => (
            <div key={m.id} className="tile" style={{ transform: `rotate(${[-2, 1, -1, 2, 0, -2, 1, 2, -1][i]}deg)` }}>
              <MapThumb m={m} />
            </div>
          ))}
        </div>
      </section>

      <h2>Play a set with a friend</h2>
      <div className="flow" style={{ marginBottom: 36 }}>
        <Link to="/set"><span className="n">Step 1</span><b>Roll the maps</b><span className="muted">Pick map types and limits — the site draws the set, decides Player 1 and 2, and gives you a code.</span></Link>
        <Link to="/draft/new"><span className="n">Step 2</span><b>Draft them</b><span className="muted">Paste the code, choose a preset and send the other player his link. Bans and picks happen live.</span></Link>
        <Link to="/randomizer"><span className="n">Step 3</span><b>Play the series</b><span className="muted">Game 1 is the map left (or a map-rule roll). After each game the loser chooses; both confirm the result.</span></Link>
      </div>

      <div className="grid2">
        <section className="panel">
          <div className="spread"><h3>Tournaments</h3><Link to="/tournaments" className="small">All tournaments</Link></div>
          {tours.loading ? <p className="muted">Loading…</p> : live.length ? (
            <table className="t"><tbody>{live.map((t) => (
              <tr key={t.id}><td><Link to={`/t/${t.id}`}>{t.name}</Link></td><td>{t.official ? <span className="chip official">Official</span> : <span className="chip">Community</span>}</td><td className="muted small">{t.entrants} players</td><td className="muted small">{t.status === 'running' ? 'Running' : t.status === 'registration' ? 'Sign-up open' : 'Being set up'}</td></tr>
            ))}</tbody></table>
          ) : <p className="muted">No tournament is running. <Link to="/tournaments">Create one</Link> — anyone logged in can organize a community tournament.</p>}
        </section>
        <section className="panel">
          <h3>Map pool</h3>
          <p className="muted">{maps.length} maps with their rules, photos, downloads and Steam links.</p>
          <Link className="btn" to="/maps">Browse maps</Link> <Link className="btn ghost" to="/rules">Read the rules</Link>
        </section>
      </div>
    </>
  );
}

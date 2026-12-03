import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { Match, MapSet, Stage, TieBreak, Tournament } from '../engine/types';
import * as T from '../engine/tournament';
import { rngFrom, uid } from '../engine/rng';
import { call, subscribe } from '../lib/api';
import { useContent, useUser, isAdmin, Err, Tabs, MapTile, CatChip, Modal, Md, useToast } from '../ui/kit';
import { rememberLinks } from './DraftNew';

const STATUS: Record<Tournament['status'], string> = { setup: 'Being set up', registration: 'Sign-up open', running: 'Running', finished: 'Finished' };
const roundName = (m: Match, maxRound: number) => {
  if (m.bracket === 'GF') return 'Grand final';
  if (m.bracket === 'GF2') return 'Grand final (reset)';
  if (m.bracket === '3rd') return '3rd place';
  if (m.bracket === 'PO') return 'Tie-break playoff';
  if (m.bracket === 'L') return `Lower round ${m.round}`;
  if (m.bracket === 'W') return m.round === maxRound ? 'Final' : m.round === maxRound - 1 ? 'Semi-finals' : `Round ${m.round}`;
  return `Round ${m.round}`;
};

function MatchCard({ t, m, onOpen, me }: { t: Tournament; m: Match; onOpen: (m: Match) => void; me?: string | null }) {
  const nm = (id?: string | null) => T.sideName(t, id);
  const w = m.winner;
  const mine = !!me && (m.a === me || m.b === me);
  return (
    <div className={'mcard' + (mine ? ' mine' : '')} onClick={() => onOpen(m)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(m)} aria-label={`${nm(m.a)} vs ${nm(m.b)}${mine ? ' (your match)' : ''}`}>
      <div className={'p' + (w === 'a' ? ' w' : '') + (m.a ? '' : ' tbd')}><span>{m.sidesSet && <span className="chip p1" style={{ marginRight: 6, padding: '0 6px' }}>P1</span>}{nm(m.a)}</span><span className="num">{m.status === 'done' || m.status === 'live' ? m.scoreA : ''}</span></div>
      <div className={'p' + (w === 'b' ? ' w' : '') + (m.b ? '' : ' tbd')}><span>{m.sidesSet && <span className="chip p2" style={{ marginRight: 6, padding: '0 6px' }}>P2</span>}{nm(m.b)}</span><span className="num">{m.status === 'done' || m.status === 'live' ? m.scoreB : ''}</span></div>
      <div className="st">{m.status === 'bye' ? (m.note ?? 'Bye') : m.status === 'done' ? (m.forfeit ? 'Forfeit' : 'Finished') : m.status === 'live' ? 'Playing' : m.status === 'ready' ? `Ready · Bo${m.bestOf}` : 'Waiting'}{m.host?.mode === 'swap' ? ' · host swap' : ''}</div>
    </div>
  );
}

function Bracket({ t, stage, onOpen, me }: { t: Tournament; stage: Stage; onOpen: (m: Match) => void; me?: string | null }) {
  const ms = t.matches.filter((m) => m.stage === stage.id);
  const maxW = Math.max(0, ...ms.filter((m) => m.bracket === 'W').map((m) => m.round));
  const col = (b: Match['bracket'], r: number) => ms.filter((m) => m.bracket === b && m.round === r).sort((a, c) => a.order - c.order);
  const wCols = Array.from({ length: maxW }, (_, i) => col('W', i + 1));
  const maxL = Math.max(0, ...ms.filter((m) => m.bracket === 'L').map((m) => m.round));
  const lCols = Array.from({ length: maxL }, (_, i) => col('L', i + 1));
  const finals = ms.filter((m) => m.bracket === 'GF' || m.bracket === 'GF2' || m.bracket === '3rd');
  return (
    <div className="stack">
      {maxL > 0 && <h3>Upper bracket</h3>}
      <div className="bracket">
        {wCols.map((c, i) => <div className="col" key={i}><h4>{roundName(c[0], maxW)}</h4>{c.map((m) => <MatchCard key={m.id} t={t} m={m} onOpen={onOpen} me={me} />)}</div>)}
        {finals.length > 0 && <div className="col"><h4>Finals</h4>{finals.map((m) => <div key={m.id}><div className="muted small">{roundName(m, maxW)}</div><MatchCard t={t} m={m} onOpen={onOpen} me={me} /></div>)}</div>}
      </div>
      {maxL > 0 && <><h3>Lower bracket</h3><div className="bracket">{lCols.map((c, i) => <div className="col" key={i}><h4>Lower round {i + 1}</h4>{c.map((m) => <MatchCard key={m.id} t={t} m={m} onOpen={onOpen} me={me} />)}</div>)}</div></>}
    </div>
  );
}

function Table({ t, stage, group, playoff }: { t: Tournament; stage: Stage; group?: number; playoff?: (ids: string[]) => void }) {
  const ids = group !== undefined ? T.groupMembers(t, stage)[group] : undefined;
  const rows = T.standings(t, stage, ids, group);
  const perGame = stage.scoring.mode === 'per_game';
  const groups = Array.from(new Set(rows.filter((r) => r.tiedForPlayoff).map((r) => r.tieGroup))).map((g) => rows.filter((r) => r.tieGroup === g && r.tiedForPlayoff));
  return (
    <div className="stack">
      <table className="t">
        <thead><tr><th>#</th><th>Player</th><th className="num">Series W-D-L</th><th className="num">Games W-D-L</th><th className="num">Points</th><th>Tie-break</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}>
            <td>{r.place}</td><td>{r.name}</td>
            <td className="num">{r.sW}-{r.sD}-{r.sL}</td><td className="num">{r.gW}-{r.gD}-{r.gL}</td>
            <td className="num"><b>{r.points}{r.bonus ? <span style={{ color: 'var(--roll)' }}> +{r.bonus === 0.5 ? '½' : r.bonus}</span> : ''}</b></td>
            <td className="small muted">{r.notes.join(', ')}{r.tiedForPlayoff ? ' playoff needed' : ''}</td>
          </tr>
        ))}</tbody>
      </table>
      <p className="muted small">Points: {perGame ? `${stage.scoring.win} per game won, ${stage.scoring.draw} per drawn game` : `${stage.scoring.win} per series won, ${stage.scoring.draw} per drawn series`}. Ties: {stage.tiebreaks.map((x) => T.TIEBREAK_NAMES[x]).join(' → ') || 'none'}{stage.format === 'arena_rr' ? ' → Bo1 on a random 220 map' : ''}.</p>
      {playoff && groups.filter((g) => g.length > 1).map((g) => <button key={g[0].id} className="btn" onClick={() => playoff(g.map((r) => r.id))}>Create tie-break playoff ({g.map((r) => r.name).join(' vs ')})</button>)}
    </div>
  );
}

function MatchModal({ t, m, canOrganize, onClose, save }: { t: Tournament; m: Match; canOrganize: boolean; onClose: () => void; save: (t: Tournament) => Promise<void> }) {
  const user = useUser();
  const nav = useNavigate();
  const { map } = useContent();
  const [err, setErr] = useState<unknown>(null);
  const stage = t.stages.find((s) => s.id === m.stage)!;
  const nm = (id?: string | null) => T.sideName(t, id);
  const mine = !!user && [m.a, m.b].some((id) => t.entrants.find((e) => e.id === id)?.profileId === user.id);
  const edit = async (fn: (mm: Match) => void) => {
    setErr(null);
    const copy: Tournament = JSON.parse(JSON.stringify(t));
    const mm = copy.matches.find((x) => x.id === m.id)!;
    fn(mm);
    mm.editedBy = user?.name;
    try { await save(copy); } catch (e) { setErr(e); }
  };
  const openDraft = async () => {
    setErr(null);
    try {
      const r = await call<{ draftId: string }>('tournament.startMatch', { id: t.id, matchId: m.id });
      const links = await call<{ 1?: string; 2?: string }>('draft.myLinks', { id: r.draftId });
      rememberLinks(r.draftId, links);
      const mySide = mine ? (t.entrants.find((e) => e.id === m.a)?.profileId === user!.id ? 1 : 2) : 0;
      nav(`/draft/${r.draftId}${mySide && links[mySide] ? `?t=${links[mySide]}` : ''}`);
    } catch (e) { setErr(e); }
  };
  const games = m.games;
  const setGames = (g: Match['games']) => edit((mm) => { T.applyGames(mm, g, mm.bestOf, stage.playAllGames, stage.format.includes('elim') || mm.bracket === 'PO'); });
  return (
    <Modal onClose={onClose}>
      <div className="spread"><h2 style={{ margin: 0 }}>{nm(m.a)} vs {nm(m.b)}</h2><button className="btn small ghost" onClick={onClose}>Close</button></div>
      <p className="muted small">{stage.name} · Bo{m.bestOf} · {m.status}{m.deadline ? ` · play by ${m.deadline}` : ''}</p>
      {m.sideReason && <p className="small"><span className="chip p1">P1</span> {nm(m.a)} &nbsp; <span className="chip p2">P2</span> {nm(m.b)} — {m.sideReason}</p>}
      {m.note && <p className="note small">{m.note}</p>}
      <h3>Host</h3>
      <p className="small">{m.host?.mode === 'swap' ? `Host swap: each player hosts the other's pick; game 1 is a 220 map chosen by ${nm(m.a)} and hosted by ${nm(m.b)}.` : m.host?.mode === 'organizer' ? `Host named by the organizer: ${m.host.host === 1 ? nm(m.a) : m.host.host === 2 ? nm(m.b) : m.host.note || 'see note'}` : m.host?.host ? `Agreed host: ${m.host.host === 1 ? nm(m.a) : nm(m.b)}` : 'Players agree on a host. No agreement → the organizer names one.'}</p>
      {!m.draftId && (mine || canOrganize) && m.status === 'ready' && m.host?.mode !== 'swap' && (
        <button className="btn small" onClick={async () => { setErr(null); try { await call('tournament.veto', { id: t.id, matchId: m.id }); onClose(); } catch (e) { setErr(e); } }}>Ping veto → use host swap</button>
      )}
      {canOrganize && !m.draftId && (
        <div className="row" style={{ marginTop: 8 }}>
          <select aria-label="Host" value={m.host?.mode === 'organizer' || m.host?.mode === 'agreed' ? `${m.host.mode}:${m.host.host ?? 0}` : m.host?.mode === 'swap' ? 'swap' : 'agreed:0'} onChange={(e) => edit((mm) => {
            const v = e.target.value;
            mm.host = v === 'swap' ? { mode: 'swap', swap220: t.rr220 ?? [] } : { mode: v.split(':')[0] as 'agreed' | 'organizer', host: +v.split(':')[1] as 0 | 1 | 2 };
          })} style={{ width: 'auto' }}>
            <option value="agreed:0">Players agree on the host</option>
            <option value="agreed:1">{nm(m.a)} hosts (agreed)</option><option value="agreed:2">{nm(m.b)} hosts (agreed)</option>
            <option value="organizer:1">Organizer: {nm(m.a)} hosts</option><option value="organizer:2">Organizer: {nm(m.b)} hosts</option>
            <option value="swap">Host swap</option>
          </select>
          <input type="date" aria-label="Deadline" value={m.deadline ?? ''} onChange={(e) => edit((mm) => { mm.deadline = e.target.value; })} style={{ width: 'auto' }} />
        </div>
      )}
      <hr className="sep" />
      <h3>Games</h3>
      {games.length ? <ol>{games.map((g, i) => <li key={i}>{map(g.mapId ?? '')?.name ?? 'Map'} — {g.result === 'draw' ? 'draw' : g.result === 1 ? `${nm(m.a)} won` : `${nm(m.b)} won`}</li>)}</ol> : <p className="muted small">No games yet.</p>}
      <div className="row">
        {(m.status === 'ready' || m.status === 'live') && (mine || canOrganize) && <button className="btn primary" onClick={openDraft}>{m.draftId ? 'Open the draft' : 'Start the draft'}</button>}
        {m.draftId && !(mine || canOrganize) && <Link className="btn" to={`/draft/${m.draftId}`}>Watch the draft</Link>}
      </div>
      {canOrganize && m.a && m.b && (
        <>
          <hr className="sep" />
          <h3>Organizer: set the result by hand</h3>
          <div className="row">
            <button className="btn small" onClick={() => setGames([...games, { result: 1 }])}>+ game won by {nm(m.a)}</button>
            <button className="btn small" onClick={() => setGames([...games, { result: 2 }])}>+ game won by {nm(m.b)}</button>
            <button className="btn small" onClick={() => setGames([...games, { result: 'draw' }])}>+ drawn game</button>
            <button className="btn small ghost" disabled={!games.length} onClick={() => setGames(games.slice(0, -1))}>Remove last game</button>
          </div>
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn small danger" onClick={() => edit((mm) => { mm.forfeit = 'b'; mm.winner = 'a'; mm.status = 'done'; mm.scoreA = Math.ceil(mm.bestOf / 2); mm.scoreB = 0; })}>{nm(m.b)} forfeits</button>
            <button className="btn small danger" onClick={() => edit((mm) => { mm.forfeit = 'a'; mm.winner = 'b'; mm.status = 'done'; mm.scoreB = Math.ceil(mm.bestOf / 2); mm.scoreA = 0; })}>{nm(m.a)} forfeits</button>
            {m.status === 'done' && <button className="btn small ghost" onClick={() => edit((mm) => { mm.forfeit = undefined; mm.winner = null; mm.games = []; mm.scoreA = 0; mm.scoreB = 0; mm.status = 'ready'; mm.editedBy = undefined; })}>Reset match</button>}
          </div>
          <p className="muted small">A hand-set result overrides what the players reported. Every change is logged with your name.</p>
        </>
      )}
      <Err e={err} />
    </Modal>
  );
}

function Organize({ t, save }: { t: Tournament; save: (t: Tournament) => Promise<void> }) {
  const user = useUser();
  const toast = useToast();
  const { presets, templates, map, history, players } = useContent();
  const [d, setD] = useState<Tournament>(t);
  const [err, setErr] = useState<unknown>(null);
  const [newName, setNewName] = useState('');
  const [code, setCode] = useState('');
  useEffect(() => setD(t), [t]);
  const st = d.stages[0];
  const setStage = (patch: Partial<Stage>) => setD({ ...d, stages: [{ ...st, ...patch }, ...d.stages.slice(1)] });
  const commit = async (x: Tournament = d) => { setErr(null); try { await save(x); toast('Saved'); } catch (e) { setErr(e); } };
  const started = t.status === 'running' || t.status === 'finished';

  const seedByHistory = () => {
    const canon = new Map<string, string>(); for (const p of players) for (const n of [p.name, ...p.aliases]) canon.set(n.toLowerCase(), p.name.toLowerCase());
    const best = (n: string) => { const k = canon.get(n.toLowerCase()) ?? n.toLowerCase(); const h = history.filter((x) => x.official).sort((a, b) => b.date.localeCompare(a.date)); for (const e of h) { const p = e.placements.find((x) => (canon.get(x.name.toLowerCase()) ?? x.name.toLowerCase()) === k); if (p) return p.place; } return 999; };
    const es = d.entrants.slice().sort((a, b) => best(a.name) - best(b.name)).map((e, i) => ({ ...e, seed: i + 1 }));
    setD({ ...d, entrants: es });
  };
  const start = () => {
    const rng = rngFrom();
    const ids = d.entrants.filter((e) => !e.dropped).sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99)).map((e) => e.id);
    if (ids.length < 2) { setErr(new Error('Add at least 2 players.')); return; }
    if (!d.pool.length) { setErr(new Error('Set the map pool first.')); return; }
    const x: Tournament = { ...d, status: 'running', registrationOpen: false };
    x.matches = T.generateStage(x, st, ids, rng);
    x.log = [...x.log, { at: Date.now(), text: 'Tournament started', by: user?.name }];
    commit(x);
  };
  const loadPool = async () => {
    try {
      const s = await call<MapSet>('set.get', { code });
      setD({ ...d, setCode: s.code, pool: s.maps, rrPool: s.rrMaps, rr220: s.maps.filter((id) => map(id)?.category === '220') });
    } catch (e) { setErr(e); }
  };
  const rollPool = async (tplId: string) => {
    const tpl = templates.find((x) => x.id === tplId);
    if (!tpl) return;
    try {
      const s = await call<MapSet>('set.roll', { template: tpl });
      setD({ ...d, setCode: s.code, pool: s.maps, rrPool: s.rrMaps, rr220: s.maps.filter((id) => map(id)?.category === '220') });
      toast(`Pool rolled — code ${s.code}. Open the stream reveal to show it live.`);
    } catch (e) { setErr(e); }
  };
  const TBS: TieBreak[] = ['h2h_half', 'h2h_table', 'fewer_losses', 'game_diff', 'games_won', 'series_wins', 'buchholz', 'seed'];

  return (
    <div className="stack">
      <section className="panel stack">
        <h3>Basics</h3>
        <div className="grid2">
          <label className="field"><span>Name</span><input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></label>
          <label className="field"><span>Starts</span><input type="date" value={d.startsAt ?? ''} onChange={(e) => setD({ ...d, startsAt: e.target.value })} /></label>
        </div>
        <label className="field"><span>Description</span><textarea value={d.description ?? ''} onChange={(e) => setD({ ...d, description: e.target.value })} style={{ minHeight: 70 }} /></label>
        <label className="field"><span>Extra rules for this tournament (optional)</span><textarea value={d.rules ?? ''} onChange={(e) => setD({ ...d, rules: e.target.value })} style={{ minHeight: 70 }} /></label>
        <div className="row">
          {isAdmin(user) && <label className="check"><input type="checkbox" checked={d.official} onChange={(e) => setD({ ...d, official: e.target.checked })} /> Official tournament</label>}
          {!started && <label className="check"><input type="checkbox" checked={!!d.registrationOpen} onChange={(e) => setD({ ...d, registrationOpen: e.target.checked, status: e.target.checked ? 'registration' : 'setup' })} /> Players can sign up on this page</label>}
        </div>
      </section>

      <section className="panel stack">
        <h3>Format</h3>
        {started ? <p className="muted">The format is fixed once the tournament has started.</p> : (
          <>
            <div className="grid3">
              <label className="field"><span>System</span>
                <select value={st.format} onChange={(e) => { const f = e.target.value as Stage['format']; setD({ ...d, stages: [{ ...T.defaultStage(f), presetId: st.presetId, bestOf: st.bestOf }] }); }}>
                  {T.FORMATS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </label>
              <label className="field"><span>Series length</span><select value={st.bestOf} onChange={(e) => setStage({ bestOf: +e.target.value })}>{[1, 3, 5, 7].map((n) => <option key={n} value={n}>Bo{n}</option>)}</select></label>
              <label className="field"><span>Draft preset</span><select value={st.presetId} onChange={(e) => setStage({ presetId: e.target.value })}>{presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            </div>
            <p className="muted small">{T.FORMATS.find((f) => f.id === st.format)?.help}</p>
            {(st.format === 'single_elim' || st.format === 'double_elim' || st.format === 'groups') && (
              <div className="row">
                <label className="field"><span>Final series</span><select value={st.finalBestOf ?? st.bestOf} onChange={(e) => setStage({ finalBestOf: +e.target.value })}>{[1, 3, 5, 7].map((n) => <option key={n} value={n}>Bo{n}</option>)}</select></label>
                {st.format === 'single_elim' && <label className="check"><input type="checkbox" checked={!!st.thirdPlace} onChange={(e) => setStage({ thirdPlace: e.target.checked })} /> 3rd place match</label>}
                {st.format === 'double_elim' && <label className="check"><input type="checkbox" checked={!!st.grandFinalReset} onChange={(e) => setStage({ grandFinalReset: e.target.checked })} /> Grand final reset</label>}
              </div>
            )}
            {st.format === 'groups' && (
              <div className="row">
                <label className="field"><span>Groups</span><input type="number" min={1} max={16} value={st.groupCount ?? 2} onChange={(e) => setStage({ groupCount: +e.target.value })} style={{ width: 90 }} /></label>
                <label className="field"><span>Advance per group</span><input type="number" min={1} max={8} value={st.advance ?? 2} onChange={(e) => setStage({ advance: +e.target.value })} style={{ width: 90 }} /></label>
                <label className="field"><span>Playoffs</span><select value={st.playoffFormat ?? 'single_elim'} onChange={(e) => setStage({ playoffFormat: e.target.value as 'single_elim' | 'double_elim' })}><option value="single_elim">Single elimination</option><option value="double_elim">Double elimination</option></select></label>
              </div>
            )}
            {st.format === 'swiss' && <label className="field"><span>Rounds</span><input type="number" min={1} max={15} value={st.swissRounds ?? 5} onChange={(e) => setStage({ swissRounds: +e.target.value })} style={{ width: 90 }} /></label>}
            {st.format === 'round_robin' && <label className="check"><input type="checkbox" checked={!!st.doubleRound} onChange={(e) => setStage({ doubleRound: e.target.checked })} /> Play everyone twice</label>}
            {['round_robin', 'arena_rr', 'swiss', 'groups'].includes(st.format) && (
              <>
                <div className="row">
                  <label className="field"><span>Points count</span><select value={st.scoring.mode} onChange={(e) => setStage({ scoring: e.target.value === 'per_game' ? { mode: 'per_game', win: 1, draw: 0.5, loss: 0 } : { mode: 'per_series', win: 3, draw: 1, loss: 0 } })}><option value="per_game">Per game (win 1, draw ½)</option><option value="per_series">Per series</option></select></label>
                  {st.scoring.mode === 'per_series' && <>
                    <label className="field"><span>Win</span><input type="number" step={0.5} value={st.scoring.win} onChange={(e) => setStage({ scoring: { ...st.scoring, win: +e.target.value } })} style={{ width: 80 }} /></label>
                    <label className="field"><span>Draw</span><input type="number" step={0.5} value={st.scoring.draw} onChange={(e) => setStage({ scoring: { ...st.scoring, draw: +e.target.value } })} style={{ width: 80 }} /></label>
                  </>}
                  <label className="check"><input type="checkbox" checked={!!st.playAllGames} onChange={(e) => setStage({ playAllGames: e.target.checked })} /> Play all games of every series</label>
                </div>
                <div>
                  <span style={{ color: 'var(--sand)' }}>Tie-break order</span>
                  <ol className="small">{st.tiebreaks.map((tb, i) => <li key={tb}>{T.TIEBREAK_NAMES[tb]} <button className="btn small ghost" onClick={() => setStage({ tiebreaks: st.tiebreaks.filter((x) => x !== tb) })}>Remove</button>{i > 0 && <button className="btn small ghost" onClick={() => { const a = st.tiebreaks.slice(); [a[i - 1], a[i]] = [a[i], a[i - 1]]; setStage({ tiebreaks: a }); }}>Up</button>}</li>)}</ol>
                  <select value="" onChange={(e) => e.target.value && setStage({ tiebreaks: [...st.tiebreaks, e.target.value as TieBreak] })} style={{ width: 'auto' }} aria-label="Add tie-break">
                    <option value="">Add a tie-break…</option>{TBS.filter((x) => !st.tiebreaks.includes(x)).map((x) => <option key={x} value={x}>{T.TIEBREAK_NAMES[x]}</option>)}
                  </select>
                </div>
              </>
            )}
          </>
        )}
      </section>

      <section className="panel stack">
        <h3>Map pool {d.setCode && <span className="muted small">· set {d.setCode}</span>}</h3>
        {!started && (
          <div className="row">
            <form className="row" onSubmit={(e) => { e.preventDefault(); loadPool(); }}><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Set code" style={{ width: 140 }} /><button className="btn">Use set</button></form>
            <select value="" onChange={(e) => e.target.value && rollPool(e.target.value)} style={{ width: 'auto' }} aria-label="Roll pool"><option value="">Roll a new pool…</option>{templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            {d.setCode && <a className="btn ghost" href={`#/stream/set/${d.setCode}`} target="_blank" rel="noreferrer">Stream reveal</a>}
          </div>
        )}
        {d.pool.length ? <div className="tiles">{d.pool.map((id) => <MapTile key={id} m={map(id)}><span className="tag">{map(id) && <CatChip id={map(id)!.category} />}</span></MapTile>)}</div> : <p className="muted">No pool yet.</p>}
        <p className="muted small">220 maps for host swap and tie-break playoffs: {(d.rr220 ?? []).map((id) => map(id)?.name).join(', ') || 'none in this pool'}</p>
      </section>

      <section className="panel stack">
        <h3>Players · {d.entrants.length}</h3>
        {!started && (
          <form className="row" onSubmit={(e) => { e.preventDefault(); if (!newName.trim()) return; setD({ ...d, entrants: [...d.entrants, { id: uid('e'), name: newName.trim(), seed: d.entrants.length + 1 }] }); setNewName(''); }}>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Player name" style={{ maxWidth: 260 }} />
            <button className="btn">Add</button>
            <button type="button" className="btn ghost" onClick={seedByHistory}>Seed by past results</button>
            <button type="button" className="btn ghost" onClick={() => { const r = rngFrom(); const es = d.entrants.slice().sort(() => r() - 0.5).map((e, i) => ({ ...e, seed: i + 1 })); setD({ ...d, entrants: es }); }}>Shuffle seeds</button>
          </form>
        )}
        <table className="t"><tbody>
          {d.entrants.slice().sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99)).map((e, i, arr) => (
            <tr key={e.id}>
              <td style={{ width: 40 }}>{e.seed}</td><td>{e.name}{e.profileId ? <span className="chip" style={{ marginLeft: 8 }}>account</span> : ''}{e.dropped ? <span className="muted small"> (dropped)</span> : ''}</td>
              <td className="row end">
                {!started && i > 0 && <button className="btn small ghost" onClick={() => { const prev = arr[i - 1]; setD({ ...d, entrants: d.entrants.map((x) => (x.id === e.id ? { ...x, seed: prev.seed } : x.id === prev.id ? { ...x, seed: e.seed } : x)) }); }}>Up</button>}
                {!started ? <button className="btn small ghost" onClick={() => setD({ ...d, entrants: d.entrants.filter((x) => x.id !== e.id).map((x, k) => ({ ...x, seed: k + 1 })) })}>Remove</button>
                  : <button className="btn small ghost" onClick={() => commit({ ...d, entrants: d.entrants.map((x) => (x.id === e.id ? { ...x, dropped: !x.dropped } : x)) })}>{e.dropped ? 'Undo drop' : 'Drop out'}</button>}
              </td>
            </tr>
          ))}
        </tbody></table>
      </section>

      <Err e={err} />
      <div className="row">
        <button className="btn primary" onClick={() => commit()}>Save changes</button>
        {!started && <button className="btn big" onClick={start}>Start the tournament</button>}
      </div>
    </div>
  );
}

export default function TournamentPage() {
  const { id = '' } = useParams();
  const [qs, setQs] = useSearchParams();
  const user = useUser();
  const { map } = useContent();
  const [t, setT] = useState<Tournament | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [open, setOpen] = useState<Match | null>(null);
  const tab = (qs.get('tab') ?? 'overview') as 'overview' | 'matches' | 'table' | 'players' | 'organize';
  const load = useCallback(async () => { try { setT(await call<Tournament>('tournament.get', { id })); } catch (e) { setErr(e); } }, [id]);
  useEffect(() => { load(); return subscribe('t:' + id, load); }, [id, load]);
  const save = useCallback(async (x: Tournament) => { setT(await call<Tournament>('tournament.save', { t: x })); }, []);
  const canOrganize = !!t && (isAdmin(user) || t.ownerId === user?.id);
  const liveMatch = useMemo(() => (open && t ? t.matches.find((m) => m.id === open.id) ?? null : null), [open, t]);
  const { site } = useContent();
  useEffect(() => { if (t?.name) document.title = `${t.name} · ${site.name}`; }, [t?.name, site.name]);

  if (err && !t) return <div className="panel"><h2>Tournament not found</h2><Err e={err} /></div>;
  if (!t) return <p className="muted">Loading…</p>;
  const stage = t.stages[t.stages.length - 1];
  const isElim = (s: Stage) => s.format === 'single_elim' || s.format === 'double_elim';
  const registered = !!user && t.entrants.some((e) => e.profileId === user.id);
  const myEntrant = user ? t.entrants.find((e) => e.profileId === user.id)?.id ?? null : null;
  const myOpen = myEntrant ? t.matches.filter((m) => (m.a === myEntrant || m.b === myEntrant) && (m.status === 'ready' || m.status === 'live')) : [];

  const nextSwiss = () => { const x: Tournament = JSON.parse(JSON.stringify(t)); x.matches.push(...T.genSwissRound(x, stage, rngFrom())); save(x); };
  const toPlayoffs = () => {
    const x: Tournament = JSON.parse(JSON.stringify(t));
    const g = x.stages[0];
    const groups = T.groupMembers(x, g).map((ids, gi) => T.standings(x, g, ids, gi).slice(0, g.advance ?? 2).map((r) => r.id));
    const order: string[] = [];
    for (let r = 0; r < (g.advance ?? 2); r++) { const row = groups.map((gr) => gr[r]).filter(Boolean); order.push(...(r % 2 ? row.reverse() : row)); }
    const po: Stage = { ...T.defaultStage(g.playoffFormat ?? 'single_elim', 's2'), name: 'Playoffs', presetId: g.presetId, bestOf: g.bestOf, finalBestOf: g.finalBestOf };
    x.stages.push(po);
    x.matches.push(...T.generateStage(x, po, order, rngFrom()));
    save(x);
  };
  const playoff = (ids: string[]) => {
    const x: Tournament = JSON.parse(JSON.stringify(t));
    const pairs: [string, string][] = [];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) pairs.push([ids[i], ids[j]]);
    pairs.forEach(([a, b], k) => x.matches.push({ id: `${stage.id}-PO-${Date.now()}-${k}`, stage: stage.id, bracket: 'PO', round: 99, order: k, a, b, bestOf: 1, games: [], scoreA: 0, scoreB: 0, status: 'ready', note: `Bo1 on a random 220 map: ${(x.rr220 ?? []).map((m) => map(m)?.name).join(' / ') || 'choose a 220 map'}. A draw → play the next 220 map.` }));
    x.status = 'running';
    save(x);
  };
  const stageDone = t.matches.filter((m) => m.stage === stage.id).every((m) => m.status === 'done' || m.status === 'bye');

  return (
    <>
      <div className="spread">
        <div>
          <h1 style={{ marginBottom: 4 }}>{t.name}</h1>
          <p className="row">{t.official ? <span className="chip official">Official</span> : <span className="chip">Community</span>}<span className="chip live">{STATUS[t.status]}</span><span className="muted small">Organizer: {t.ownerName}</span>{t.startsAt && <span className="muted small">Starts {t.startsAt}</span>}</p>
        </div>
        {t.registrationOpen && t.status === 'registration' && user && !registered && <button className="btn primary" onClick={async () => { try { setT(await call('tournament.register', { id: t.id })); } catch (e) { setErr(e); } }}>Sign up</button>}
        {registered && <span className="chip p1">You are in</span>}
      </div>
      <Tabs value={tab} onChange={(v) => setQs({ tab: v })} items={[['overview', 'Overview'], ['matches', 'Matches'], ...(stage && !isElim(stage) ? [['table', 'Table'] as ['table', string]] : []), ['players', `Players (${t.entrants.length})`], ...(canOrganize ? [['organize', 'Organize'] as ['organize', string]] : [])]} />
      <Err e={err} />

      {tab === 'overview' && (
        <div className="stack">
          {myOpen.length > 0 && (
            <section className="panel stack your-matches">
              <h3>Your {myOpen.length === 1 ? 'match' : 'matches'} to play</h3>
              <div className="tiles mgrid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>{myOpen.map((m) => <MatchCard key={m.id} t={t} m={m} onOpen={setOpen} me={myEntrant} />)}</div>
              <p className="muted small">Open a match to start its draft. Your opponent gets his own link from the same page.</p>
            </section>
          )}
          {t.description && <p>{t.description}</p>}
          {t.placements?.length ? (
            <section className="panel"><h3>Final standings</h3><ol>{t.placements.slice().sort((a, b) => a.place - b.place).map((p) => <li key={p.entrantId} value={p.place}>{T.sideName(t, p.entrantId)}</li>)}</ol></section>
          ) : null}
          <section className="panel">
            <h3>Format</h3>
            {t.stages.map((s) => <p key={s.id}><b>{s.name}:</b> {T.FORMATS.find((f) => f.id === s.format)?.name}, Bo{s.bestOf}{s.finalBestOf && s.finalBestOf !== s.bestOf ? ` (final Bo${s.finalBestOf})` : ''}. <span className="muted">{T.FORMATS.find((f) => f.id === s.format)?.help}</span></p>)}
          </section>
          <section className="panel">
            <h3>Map pool {t.setCode && <span className="muted small">· set {t.setCode}</span>}</h3>
            {t.pool.length ? <div className="tiles">{t.pool.map((mid) => <MapTile key={mid} m={map(mid)}><span className="tag">{map(mid) && <CatChip id={map(mid)!.category} />}</span></MapTile>)}</div> : <p className="muted">The pool will be drawn before the start.</p>}
          </section>
          {t.rules && <section className="panel"><h3>Extra rules</h3><Md text={t.rules} /></section>}
          <p><Link to="/rules">General tournament rules</Link></p>
        </div>
      )}

      {tab === 'matches' && (
        <div className="stack">
          {t.stages.map((s) => (
            <section key={s.id} className="stack">
              {t.stages.length > 1 && <h2>{s.name}</h2>}
              {isElim(s) ? <Bracket t={t} stage={s} onOpen={setOpen} me={myEntrant} /> : (
                Array.from(new Set(t.matches.filter((m) => m.stage === s.id).map((m) => (m.group ?? 0) * 1000 + m.round))).sort((a, b) => a - b).map((k) => {
                  const ms = t.matches.filter((m) => m.stage === s.id && (m.group ?? 0) * 1000 + m.round === k);
                  return (
                    <div key={k}>
                      <h4 className="muted" style={{ margin: '8px 0' }}>{s.format === 'groups' ? `Group ${String.fromCharCode(65 + (ms[0].group ?? 0))} · ` : ''}{ms[0].bracket === 'PO' ? 'Tie-break playoff' : `Round ${ms[0].round}`}</h4>
                      <div className="tiles mgrid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>{ms.map((m) => <MatchCard key={m.id} t={t} m={m} onOpen={setOpen} me={myEntrant} />)}</div>
                    </div>
                  );
                })
              )}
            </section>
          ))}
          {!t.matches.length && <p className="muted">Matches appear when the organizer starts the tournament.</p>}
          {canOrganize && stage.format === 'swiss' && stageDone && Math.max(0, ...t.matches.map((m) => m.round)) < (stage.swissRounds ?? 5) && <button className="btn primary" onClick={nextSwiss}>Pair the next round</button>}
          {canOrganize && stage.format === 'groups' && t.stages.length === 1 && stageDone && t.matches.length > 0 && <button className="btn primary" onClick={toPlayoffs}>Start the playoffs</button>}
        </div>
      )}

      {tab === 'table' && stage && (
        <div className="stack">
          {t.stages.filter((s) => !isElim(s)).map((s) => s.format === 'groups'
            ? T.groupMembers(t, s).map((_, gi) => <section key={gi} className="panel"><h3>Group {String.fromCharCode(65 + gi)}</h3><Table t={t} stage={s} group={gi} /></section>)
            : <section key={s.id} className="panel"><Table t={t} stage={s} playoff={canOrganize && stageDone ? playoff : undefined} /></section>)}
        </div>
      )}

      {tab === 'players' && (
        <table className="t"><thead><tr><th>Seed</th><th>Player</th></tr></thead><tbody>
          {t.entrants.slice().sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99)).map((e) => <tr key={e.id}><td>{e.seed}</td><td>{e.name}{e.dropped ? ' (dropped)' : ''}</td></tr>)}
        </tbody></table>
      )}

      {tab === 'organize' && canOrganize && <Organize t={t} save={save} />}
      {liveMatch && <MatchModal t={t} m={liveMatch} canOrganize={canOrganize} onClose={() => setOpen(null)} save={save} />}
    </>
  );
}

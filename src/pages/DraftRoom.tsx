import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import type { DraftState, Game, Side } from '../engine/types';
import { currentGame, currentStep, draftedMaps, remaining, score, unplayedDrafted, waitingFor } from '../engine/draft';
import { call, serverNow, subscribe, syncClock } from '../lib/api';
import { askNotify, canNotify, chime, getPrefs, notify, savePrefs, unlockAudio, type Prefs } from '../lib/alerts';
import { rememberDraft } from '../lib/recent';
import { useContent, Err, MapTile, MapThumb, useCopy, lvl, tradeName, Modal } from '../ui/kit';
import { LinksBox, myLinks } from './DraftNew';

type View = { state: DraftState; side: Side | 0; organizer: boolean };
const other = (s: Side): Side => (s === 1 ? 2 : 1);

export function useDraft(id: string, token?: string | null) {
  const [view, setView] = useState<View | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const load = useCallback(async () => {
    try { setView(await call<View>('draft.get', { id, token })); setErr(null); } catch (e) { setErr(e); }
  }, [id, token]);
  useEffect(() => {
    syncClock();
    load();
    const off = subscribe('d:' + id, load);
    const iv = setInterval(load, 15000);
    // coming back to the tab (e.g. from the game): fetch at once instead of waiting for the next poll
    const vis = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { off(); clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
  }, [id, load]);
  return { view, setView, err, load };
}

/** What this player has to do right now (null = nothing). */
export function needsMe(s: DraftState, side: Side | 0): { key: string; label: string } | null {
  if (!side) return null;
  if (s.status === 'drafting' && waitingFor(s).includes(side)) {
    const st = currentStep(s)!;
    return { key: `step${s.stepIndex}`, label: st.kind === 'ban' ? 'Your turn to ban' : 'Your turn to pick' };
  }
  if (s.status !== 'series') return null;
  const g = currentGame(s);
  if (!g) return null;
  if (!g.mapId && g.chooser === side) return { key: `map${g.n}`, label: `Choose the map for game ${g.n}` };
  if (g.mapId && !g.positions && g.positionChooser === side) return { key: `pos${g.n}`, label: `Choose your position for game ${g.n}` };
  if (g.report && !g.disputed && !g.result && g.report.by !== side) return { key: `confirm${g.n}`, label: `Confirm the result of game ${g.n}` };
  return null;
}

/** Animated "the site is choosing" highlight that lands on the chosen map. */
function useReveal(state: DraftState | undefined) {
  const prev = useRef<DraftState | undefined>(undefined);
  const [hl, setHl] = useState<string | null>(null);
  const [hide, setHide] = useState<string | null>(null);
  useEffect(() => {
    const p = prev.current; prev.current = state;
    if (!p || !state || p.id !== state.id) return;
    let target: string | null = null; let cands: string[] = [];
    const newSys = state.actions.filter((a) => a.side === 0 && !p.actions.some((b) => b.step === a.step && b.mapId === a.mapId));
    if (p.status === 'drafting' && state.status === 'series' && state.games[0]?.source === 'decider') { target = state.games[0].mapId; cands = remaining(p); }
    else if (newSys.length) { target = newSys[0].mapId; cands = remaining(p); }
    if (!target || cands.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setHide(target);
    let i = 0; let delay = 60; let t = 0;
    const seq: string[] = [];
    for (let k = 0; k < 11; k++) seq.push(cands[Math.floor(Math.random() * cands.length)]);
    seq.push(target);
    const step = () => {
      setHl(seq[i]); i++;
      if (i < seq.length) { delay *= 1.15; t = window.setTimeout(step, delay); } else { t = window.setTimeout(() => { setHl(null); setHide(null); }, 700); }
    };
    step();
    return () => clearTimeout(t);
  }, [state]);
  return { hl, hide };
}

export function Board({ s, side, onPick, hl, hide, compact, sel }: { s: DraftState; side: Side | 0; onPick?: (id: string) => void; hl?: string | null; hide?: string | null; compact?: boolean; sel?: string | null }) {
  const { map } = useContent();
  const step = currentStep(s);
  const myTurn = !!side && waitingFor(s).includes(side as Side);
  const rem = new Set(remaining(s));
  const g1 = s.games[0];
  return (
    <div className="tiles" style={compact ? { gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 10 } : undefined}>
      {s.pool.map((id) => {
        const m = map(id);
        const acts = s.actions.filter((a) => a.mapId === id);
        const ban = acts.find((a) => a.kind === 'ban');
        const pickA = acts.find((a) => a.kind === 'pick');
        const isG1 = g1?.mapId === id && g1.source === 'decider' && hide !== id;
        const mine = s.pendingBoth && side && s.pendingBoth[side as Side] === id;
        const played = s.games.some((g) => g.mapId === id && g.result);
        let cls = '';
        if (ban) cls = 'banned'; else if (pickA) cls = `pick${pickA.side}`; else if (isG1) cls = 'decider';
        if (played) cls += ' played';
        if (hl === id) cls += ' hl';
        if (mine) cls += ' chosen-me';
        const can = myTurn && rem.has(id) && !mine && !!onPick;
        const selected = can && sel === id;
        if (can) cls += ` can can-${step?.kind}`;
        if (selected) cls += ` sel sel-${step?.kind}`;
        const who = (x: Side | 0) => (x === 0 ? 'Site' : s.names[x as Side]);
        return (
          <MapTile key={id} m={m} className={cls} onClick={can ? () => onPick!(id) : undefined} title={can ? `${step?.kind === 'ban' ? 'Ban' : 'Pick'} ${m?.name}` : undefined}>
            {ban && <span className="seal stamp" style={{ fontSize: 10 }}>Banned<br />{who(ban.side)}</span>}
            {pickA && <span className={`ribbon s${pickA.side}`}>{pickA.auto === 'system' ? 'Added by the site' : `Picked by ${who(pickA.side)}`}</span>}
            {isG1 && <span className="ribbon s0">Game 1 · drawn by the site</span>}
            {mine && <span className="ribbon s0">Your choice (hidden)</span>}
            {selected && <span className={`ribbon sel-${step?.kind}`}>{step?.kind === 'ban' ? 'Ban this?' : 'Pick this?'} Click again</span>}
          </MapTile>
        );
      })}
    </div>
  );
}

function SidePanel({ s, x }: { s: DraftState; x: Side }) {
  const { map } = useContent();
  const acts = s.actions.filter((a) => a.side === x);
  const sc = score(s);
  return (
    <div className={`side s${x}`}>
      <div className="head"><span>{s.names[x]}</span>{s.status !== 'lobby' && s.status !== 'drafting' && <span>{sc[x]}</span>}</div>
      <div className="body">
        {s.status === 'lobby' && <p className="small">{s.ready[x] ? 'Ready' : s.joined[x] ? 'Joined — not ready' : 'Has not opened the link yet'}</p>}
        {acts.length === 0 && s.status !== 'lobby' && <p className="muted small">No bans or picks yet</p>}
        {acts.map((a, i) => (
          <div className="slot" key={i}>
            <span className={`k ${a.kind}`}>{a.kind === 'ban' ? 'Ban' : 'Pick'}</span>
            <span>{a.mapId === '?' ? <i className="muted">hidden</i> : map(a.mapId)?.name ?? a.mapId}{a.auto === 'timeout' && <span className="muted small"> (time out)</span>}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Steps({ s }: { s: DraftState }) {
  const lab: Record<number, string> = { 0: 'Site', 1: 'P1', 2: 'P2', 3: 'Both' };
  return (
    <div className="steps" aria-label="Draft order">
      {s.preset.steps.map((st, i) => (
        <div key={i} className={`st s${st.side}${i < s.stepIndex || s.status !== 'drafting' ? ' done' : ''}${i === s.stepIndex && s.status === 'drafting' ? ' now' : ''}`}>
          <b>{lab[st.side]}</b><span>{st.kind}{st.hidden ? '*' : ''}</span>
        </div>
      ))}
      <div className={`st s0${s.status !== 'drafting' && s.status !== 'lobby' ? ' done' : ''}`}><b>G1</b><span>{s.preset.decider === 'map_rule' ? 'roll' : s.preset.decider === 'leftover' ? 'left' : 'pick'}</span></div>
    </div>
  );
}

export function TurnBanner({ s, side, onTimeout }: { s: DraftState; side: Side | 0; onTimeout?: () => void }) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => { const iv = setInterval(() => setNow(serverNow()), 250); return () => clearInterval(iv); }, []);
  const step = currentStep(s);
  const w = waitingFor(s);
  const fired = useRef<string>('');
  const ticked = useRef<string>('');
  const total = s.preset.turnSeconds * 1000;
  const left = total && s.turnStartedAt ? s.turnStartedAt + total - now : 0;
  const mine = !!side && w.includes(side as Side);
  useEffect(() => {
    if (!total || !onTimeout || left > -2000) return;
    const key = `${s.stepIndex}:${Math.floor(-left / 4000)}`;
    if (fired.current !== key) { fired.current = key; onTimeout(); }
  }, [left, total, s.stepIndex, onTimeout]);
  useEffect(() => { // one soft tick when 10 seconds are left on your own turn
    if (!mine || !total || left > 10000 || left < 8000) return;
    const key = String(s.stepIndex);
    if (ticked.current !== key) { ticked.current = key; chime('tick'); }
  }, [mine, left, total, s.stepIndex]);
  if (!step) return null;
  const who = step.side === 3 ? 'Both players' : step.side === 0 ? 'The site' : s.names[step.side as Side];
  const verb = step.kind === 'ban' ? 'ban' : 'pick';
  return (
    <div className={`turn s${step.side}`} role="status" aria-live="polite">
      <div>
        <div className="big">{mine ? `Your turn — ${verb} a map` : step.side === 3 ? `Both players ${verb} at the same time` : `${who} is ${step.kind === 'ban' ? 'banning' : 'picking'}`}</div>
        <div className="small muted">Step {s.stepIndex + 1} of {s.preset.steps.length}{step.hidden ? ' · hidden until both have chosen' : ''}{step.side === 3 && w.length === 1 ? ` · waiting for ${s.names[w[0]]}` : ''}</div>
      </div>
      {total > 0 && <div className={'timer' + (left < 10000 ? ' low' : '')}>{Math.max(0, Math.ceil(left / 1000))}s</div>}
      {total > 0 && <div className="bar" style={{ width: `${Math.max(0, Math.min(100, (left / total) * 100))}%` }} />}
    </div>
  );
}

function capText(s: DraftState, g: Game, pt: number | null | undefined) {
  const earlierLong = s.games.some((x) => x.n < g.n && x.result && x.report?.capReached);
  const peace = pt ?? null;
  const cap = earlierLong ? 60 : 75;
  return peace == null ? `Ends ${earlierLong ? 60 : '60 (75 if this is the first long game)'} min after peace` : `Peace ${peace} min · ends at ${peace + 60} min${earlierLong ? '' : ` (or ${peace + cap} if this becomes the first long game)`}`;
}

function GameRow({ s, g, organizer, act }: { s: DraftState; g: Game; organizer: boolean; act: (op: string, p: Record<string, unknown>) => void }) {
  const { map } = useContent();
  const m = g.mapId ? map(g.mapId) : undefined;
  const cur = currentGame(s)?.n === g.n && s.status === 'series';
  const res = g.result ? (g.result === 'draw' ? 'Draw' : `${s.names[g.result]} won`) : '';
  const src = { decider: 'map left', map_rule: 'map-rule roll', pick: 'drafted', extra: 'added by the site', host_swap_220: 'host swap 220', loser: g.chooser ? `chosen by ${s.names[g.chooser as Side]}` : 'drafted', replay: 'replay' }[g.source];
  const pt = g.rules?.pt ?? m?.pt ?? m?.settings?.pt;
  return (
    <div className={'game' + (cur ? ' current' : '')}>
      <div className="n">Game {g.n}</div>
      <MapThumb m={m} className="thumb" />
      <div>
        <div><b style={{ color: 'var(--sand)' }}>{m?.name ?? (g.chooser ? `${s.names[g.chooser as Side]} chooses the map` : 'Map to come')}</b> <span className="muted small">· {src}</span></div>
        {g.rules && <div className="small">{g.rules.pt} min peace · {g.rules.gold} gold · food {lvl(g.rules.food)} · res {lvl(g.rules.res)} · weapons {lvl(g.rules.weap)}{g.rules.trade ? ` · ${tradeName(g.rules.trade)}` : ''}</div>}
        {g.positions && <div className="small"><span style={{ color: 'var(--p1)' }}>{s.names[1]}</span>: {g.positions[1]} · <span style={{ color: 'var(--p2)' }}>{s.names[2]}</span>: {g.positions[2]}</div>}
        {!!g.host && <div className="small muted">Host: {s.names[g.host as Side]}</div>}
        {cur && m && <div className="small muted">{capText(s, g, pt)}</div>}
      </div>
      <div className="row end">
        {res && <span className="res" style={{ color: g.result === 'draw' ? 'var(--muted)' : g.result === 1 ? 'var(--p1)' : 'var(--p2)' }}>{res}{g.report?.capReached ? ' (time limit)' : ''}</span>}
        {g.disputed && <span className="chip" style={{ color: '#f1a197' }}>Disputed</span>}
        {organizer && (g.result || g.report || cur) && (
          <select aria-label={`Set result of game ${g.n}`} value="" onChange={(e) => { const v = e.target.value; if (v) act('draft.setResult', { gameIndex: g.n - 1, result: v === 'clear' ? null : v === 'draw' ? 'draw' : +v }); }} style={{ width: 'auto' }}>
            <option value="">Organizer: set result…</option>
            <option value="1">{s.names[1]} won</option><option value="2">{s.names[2]} won</option><option value="draw">Draw</option><option value="clear">Clear this and later games</option>
          </select>
        )}
      </div>
    </div>
  );
}

function CurrentGameActions({ s, side, act }: { s: DraftState; side: Side | 0; act: (op: string, p: Record<string, unknown>) => void }) {
  const { map } = useContent();
  const [confirmNo, setConfirmNo] = useState(false);
  const [long, setLong] = useState(false);
  const g = currentGame(s);
  if (!g || s.status !== 'series') return null;
  const me = side as Side;
  if (!g.mapId) {
    const choices = g.source === 'host_swap_220' ? s.host?.swap220 ?? [] : unplayedDrafted(s);
    if (g.chooser !== side) return <p className="note">Waiting for {s.names[g.chooser as Side]} to choose the map for game {g.n}{g.source === 'loser' ? ' (the loser chooses)' : ''}.</p>;
    return (
      <div className="panel stack">
        <h3>{g.source === 'host_swap_220' ? 'Choose a 220 map for game 1' : `You lost — choose the map for game ${g.n}`}</h3>
        <p className="muted small">{g.source === 'host_swap_220' ? `${s.names[2]} hosts it. Bans don't apply here.` : `${s.names[other(me)]} will choose the position on it.`}</p>
        <div className="tiles">{choices.map((id) => <MapTile key={id} m={map(id)} onClick={() => act('draft.chooseMap', { mapId: id })} />)}</div>
      </div>
    );
  }
  const m = map(g.mapId);
  const needPos = !g.positions && g.positionChooser !== 0;
  return (
    <div className="panel stack">
      {needPos && (g.positionChooser === side ? (
        <div className="stack"><h3>Choose your position on {m?.name}</h3>
          <div className="row">{(m?.positions?.length ? m.positions : ['Position 1', 'Position 2']).map((p) => <button key={p} className="btn" onClick={() => act('draft.position', { position: p })}>{p}</button>)}</div>
        </div>
      ) : <p className="note">{s.names[g.positionChooser as Side]} chooses the position on this map{side ? '' : ''}.</p>)}
      {!side ? <p className="muted">Players report the result here after the game.</p> : !g.report || g.disputed ? (
        <div className="stack">
          <h3>Report game {g.n}</h3>
          <div className="row">
            <button className="btn big p1" onClick={() => act('draft.report', { result: me, cap: long })}>I won</button>
            <button className="btn big p2" onClick={() => act('draft.report', { result: other(me), cap: long })}>{s.names[other(me)]} won</button>
            <button className="btn big" onClick={() => act('draft.report', { result: 'draw', cap: true })}>Draw — time limit reached</button>
          </div>
          <label className="check small"><input type="checkbox" checked={long} onChange={(e) => setLong(e.target.checked)} /> This game went past 60 minutes after peace (it was the long game)</label>
          <p className="muted small">The other player confirms. Keep a screenshot of the end screen.</p>
        </div>
      ) : g.report.by === side ? (
        <p className="note">You reported: {g.report.result === 'draw' ? 'draw' : `${s.names[g.report.result]} won`}. Waiting for {s.names[other(me)]} to confirm.</p>
      ) : (
        <div className="stack">
          <h3>{s.names[g.report.by]} reported: {g.report.result === 'draw' ? 'a draw' : `${s.names[g.report.result]} won`}</h3>
          <div className="row">
            <button className="btn primary big" onClick={() => act('draft.confirm', { agree: true })}>Confirm</button>
            <button className="btn danger" onClick={() => setConfirmNo(true)}>That's wrong</button>
          </div>
        </div>
      )}
      {confirmNo && (
        <Modal onClose={() => setConfirmNo(false)}>
          <h2>Stop the set?</h2>
          <p>If you disagree, the set stops here and is saved as disputed. In a tournament the organizer decides; in a casual set an admin can see it.</p>
          <div className="row end"><button className="btn" onClick={() => setConfirmNo(false)}>Go back</button><button className="btn danger" onClick={() => { setConfirmNo(false); act('draft.confirm', { agree: false }); }}>Disagree and stop</button></div>
        </Modal>
      )}
    </div>
  );
}

export default function DraftRoom() {
  const { id = '' } = useParams();
  const [qs] = useSearchParams();
  const nav = useNavigate();
  const copy = useCopy();
  const { map, site } = useContent();
  const token = qs.get('t');
  const { view, setView, err, load } = useDraft(id, token);
  const [actErr, setActErr] = useState<unknown>(null);
  const [name, setName] = useState('');
  const { hl, hide } = useReveal(view?.state);
  const joinedOnce = useRef(false);
  const [prefs, setPrefs] = useState<Prefs>(getPrefs);
  const [selRaw, setSelRaw] = useState<{ id: string; step: number } | null>(null);
  const lastNeed = useRef<string | null | undefined>(undefined);

  const act = useCallback(async (op: string, p: Record<string, unknown> = {}) => {
    setActErr(null);
    try { const st = await call<DraftState>(op, { id, token, ...p }); setView((v) => (v ? { ...v, state: st } : v)); }
    catch (e) {
      // every open page asks the server to time a turn out; only the first one counts — the rest are not errors
      if (op !== 'draft.timeout') setActErr(e);
      load();
    }
  }, [id, token, setView, load]);

  useEffect(() => {
    if (!view || joinedOnce.current || !view.side) return;
    if (!view.state.joined[view.side as Side]) { joinedOnce.current = true; act('draft.join'); }
  }, [view, act]);

  // remember this draft in this browser ("Your drafts"), with the player's own link
  const st0 = view?.state;
  useEffect(() => { if (st0) rememberDraft(st0, view!.side, token); }, [st0?.id, st0?.status, st0?.names[1], st0?.names[2], view?.side, token]); // eslint-disable-line react-hooks/exhaustive-deps

  // sound + notification + tab title when it becomes this player's turn
  const need = view ? needsMe(view.state, view.side) : null;
  useEffect(() => {
    if (!view) return;
    const key = need?.key ?? null;
    if (lastNeed.current !== undefined && key && key !== lastNeed.current) {
      chime('turn');
      notify(need!.label, `${view.state.names[1]} vs ${view.state.names[2]} — SHC2 Arena`);
    }
    lastNeed.current = key;
    document.title = need ? `● ${need.label} · ${site.name}` : `${view.state.names[1]} vs ${view.state.names[2]} · ${site.name}`;
  }, [need?.key, view, site.name]); // eslint-disable-line react-hooks/exhaustive-deps
  // (the next page sets its own title — see Shell in App.tsx)

  const sel = selRaw && view?.state.status === 'drafting' && selRaw.step === view.state.stepIndex ? selRaw.id : null;
  useEffect(() => {
    if (!sel) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelRaw(null); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [sel]);

  if (err && !view) return <div className="panel"><h2>Draft not found</h2><Err e={err} /><Link to="/draft/new">Start a new draft</Link></div>;
  if (!view) return <p className="muted">Loading the draft…</p>;
  const { state: s, side, organizer } = view;
  const sc = score(s);
  const links = myLinks(id);
  const g = currentGame(s);
  const step = currentStep(s);

  const choose = (mapId: string) => {
    if (!prefs.confirm || sel === mapId) { setSelRaw(null); act('draft.act', { mapId }); return; }
    setSelRaw({ id: mapId, step: s.stepIndex });
  };
  const setPref = (p: Partial<Prefs>) => setPrefs(savePrefs(p));

  const summary = () => {
    const lines = [`${s.names[1]} ${sc[1]}–${sc[2]} ${s.names[2]} (Bo${s.preset.bestOf})`];
    for (const x of s.games) if (x.result) lines.push(`G${x.n} ${map(x.mapId ?? '')?.name ?? '?'}: ${x.result === 'draw' ? 'draw' : s.names[x.result] + ' won'}`);
    return lines.join('\n');
  };

  return (
    <div onPointerDown={unlockAudio}>
      <div className="spread" style={{ marginBottom: 14 }}>
        <div>
          <h1 style={{ marginBottom: 2 }}><span style={{ color: 'var(--p1)' }}>{s.names[1]}</span> <span className="muted">vs</span> <span style={{ color: 'var(--p2)' }}>{s.names[2]}</span></h1>
          <div className="muted small">{s.preset.name} · Bo{s.preset.bestOf}{s.title ? ` · ${s.title}` : ''}{s.setCode ? ` · set ${s.setCode}` : ''}{s.host?.mode === 'swap' ? ' · host swap' : ''} · {side ? <>you are <b style={{ color: side === 1 ? 'var(--p1)' : 'var(--p2)' }}>{s.names[side as Side]}</b></> : 'watching'}</div>
        </div>
        {s.status !== 'lobby' && s.status !== 'drafting' && <div className="score">{sc[1]} – {sc[2]}</div>}
      </div>

      {!!side && s.status !== 'done' && s.status !== 'stopped' && (
        <div className="prefs" aria-label="Your settings for this page">
          <label className="check small"><input type="checkbox" checked={prefs.sound} onChange={(e) => { setPref({ sound: e.target.checked }); if (e.target.checked) { unlockAudio(); chime('turn'); } }} /> Sound on my turn</label>
          {canNotify() && <label className="check small"><input type="checkbox" checked={prefs.notify} onChange={async (e) => { const on = e.target.checked && (await askNotify()); setPref({ notify: on }); }} /> Desktop alert when this tab is in the background</label>}
          {s.status === 'lobby' || s.status === 'drafting' ? <label className="check small"><input type="checkbox" checked={prefs.confirm} onChange={(e) => setPref({ confirm: e.target.checked })} /> Confirm each ban and pick (no misclicks)</label> : null}
        </div>
      )}

      {!side && (links[1] || links[2]) && (
        <p className="row">You created this draft:{links[1] && <button className="btn small p1" onClick={() => nav(`/draft/${id}?t=${links[1]}`)}>Play as {s.names[1]}</button>}{links[2] && <button className="btn small p2" onClick={() => nav(`/draft/${id}?t=${links[2]}`)}>Play as {s.names[2]}</button>}</p>
      )}
      {organizer && !side && s.tournament && <p className="note small">You are the organizer of this match: you can set or fix any game result below.</p>}
      <Err e={actErr} />

      {s.status === 'lobby' && (
        <section className="panel stack" style={{ marginBottom: 18 }}>
          <h2>Waiting for both players</h2>
          {side ? (
            <>
              {!s.ready[side as Side] && (
                <form className="row" onSubmit={(e) => { e.preventDefault(); if (name.trim()) act('draft.join', { name }); }}>
                  <input placeholder={`Your name (now: ${s.names[side as Side]})`} value={name} onChange={(e) => setName(e.target.value)} style={{ maxWidth: 280 }} />
                  <button className="btn small">Change name</button>
                </form>
              )}
              <div className="row">
                <button className={'btn big ' + (s.ready[side as Side] ? '' : 'primary')} onClick={() => act('draft.ready', { ready: !s.ready[side as Side] })}>{s.ready[side as Side] ? 'Not ready' : "I'm ready"}</button>
                <span className="muted">{s.ready[other(side as Side)] ? `${s.names[other(side as Side)]} is ready` : `Waiting for ${s.names[other(side as Side)]}`}</span>
              </div>
            </>
          ) : <p className="muted">The draft starts when both players press Ready.</p>}
          {(links[1] || links[2]) && <LinksBox id={id} tokens={links} />}
        </section>
      )}

      {s.status === 'drafting' && <TurnBanner s={s} side={side} onTimeout={() => act('draft.timeout')} />}
      {(s.status === 'lobby' || s.status === 'drafting') && <Steps s={s} />}

      {s.status === 'stopped' && <p className="err">The set stopped: {s.stopReason}. {s.tournament ? 'The organizer will decide the result.' : 'It is saved for the admins.'}</p>}
      {s.status === 'done' && (
        <section className="panel" style={{ marginBottom: 18 }}>
          <h2>{sc[1] === sc[2] ? `The series ends level ${sc[1]}–${sc[2]}` : `${s.names[sc[1] > sc[2] ? 1 : 2]} wins ${Math.max(sc[1], sc[2])}–${Math.min(sc[1], sc[2])}`}</h2>
          <div className="row"><button className="btn" onClick={() => copy(summary(), 'Result copied')}>Copy result</button><Link className="btn ghost" to={`/draft/new?p1=${encodeURIComponent(s.names[1])}&p2=${encodeURIComponent(s.names[2])}${s.setCode ? `&set=${s.setCode}` : ''}`}>New draft, same players</Link>{s.tournament && <Link className="btn ghost" to={`/t/${s.tournament.id}`}>Back to the tournament</Link>}</div>
        </section>
      )}

      {(s.status === 'series' || s.status === 'done' || s.status === 'stopped') && (
        <section className="stack" style={{ marginBottom: 24 }}>
          {s.status === 'series' && <CurrentGameActions s={s} side={side} act={act} />}
          <div className="games">{s.games.map((x) => <GameRow key={x.n} s={s} g={x} organizer={organizer} act={act} />)}</div>
          {s.status === 'series' && g && s.games.length < s.preset.bestOf && <p className="muted small">Maps still to play: {unplayedDrafted(s).map((x) => map(x)?.name).join(', ') || '—'}</p>}
        </section>
      )}

      <div className="room">
        <SidePanel s={s} x={1} />
        <div className="board">
          <Board s={s} side={side} onPick={choose} hl={hl} hide={hide} sel={sel} />
          {sel && step && (
            <div className={`confirm-bar k-${step.kind}`} role="alertdialog" aria-label="Confirm your choice">
              <span>{step.kind === 'ban' ? 'Ban' : 'Pick'} <b>{map(sel)?.name ?? sel}</b>?</span>
              <button className={'btn ' + (step.kind === 'ban' ? 'danger-solid' : 'primary')} onClick={() => choose(sel)} autoFocus>{step.kind === 'ban' ? 'Confirm ban' : 'Confirm pick'}</button>
              <button className="btn ghost" onClick={() => setSelRaw(null)}>Cancel</button>
            </div>
          )}
          {s.status !== 'lobby' && s.status !== 'drafting' && <p className="muted small" style={{ marginTop: 10 }}>Drafted: {draftedMaps(s).map((x) => map(x)?.name).join(', ')}</p>}
        </div>
        <SidePanel s={s} x={2} />
      </div>

      <details style={{ marginTop: 24 }}>
        <summary className="muted">Draft log</summary>
        <ul className="small muted">{s.log.slice().reverse().map((l, i) => <li key={i}>{new Date(l.at).toLocaleTimeString()} — {l.text}</li>)}</ul>
      </details>
    </div>
  );
}

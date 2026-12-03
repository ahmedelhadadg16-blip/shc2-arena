import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Category, HistoryEntry, MapDef, PlayerAlias, Preset, RandomizerConfig, SetTemplate } from '../engine/types';
import { LEVEL_NAMES, TRADE_NAMES } from '../engine/types';
import { asset, call, getUser, onUser, subscribe } from '../lib/api';
import type { User } from '../server/logic';
import { DEFAULT_CONTENT } from '../data/defaults';

/* ---------------- site content ---------------- */

export interface Site { name: string; tagline: string; discord?: string; steamGroup?: string; youtube?: string }
export interface Content {
  maps: MapDef[]; categories: Category[]; presets: Preset[]; rrConfigs: RandomizerConfig[]; templates: SetTemplate[];
  history: HistoryEntry[]; players: PlayerAlias[]; rules: string; site: Site;
  map: (id: string) => MapDef | undefined; cat: (id: string) => Category | undefined; reload: () => void;
}
const KEYS = ['maps', 'categories', 'presets', 'rrConfigs', 'templates', 'history', 'players', 'rules', 'site'] as const;
const Ctx = createContext<Content | null>(null);

export function ContentProvider({ children }: { children: ReactNode }) {
  const [raw, setRaw] = useState<Record<string, unknown>>(DEFAULT_CONTENT);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all(KEYS.map((k) => call('content.get', { key: k }).catch(() => null))).then((vals) => {
      if (!live) return;
      const o: Record<string, unknown> = {};
      KEYS.forEach((k, i) => { o[k] = vals[i] ?? DEFAULT_CONTENT[k]; });
      setRaw(o);
    });
    return () => { live = false; };
  }, [tick]);
  useEffect(() => subscribe('content', () => setTick((t) => t + 1)), []);
  const value = useMemo<Content>(() => {
    const maps = raw.maps as MapDef[], cats = raw.categories as Category[];
    const mm = new Map(maps.map((m) => [m.id, m])), cm = new Map(cats.map((c) => [c.id, c]));
    return {
      maps, categories: cats.slice().sort((a, b) => a.sort - b.sort), presets: raw.presets as Preset[], rrConfigs: raw.rrConfigs as RandomizerConfig[],
      templates: raw.templates as SetTemplate[], history: raw.history as HistoryEntry[], players: raw.players as PlayerAlias[],
      rules: raw.rules as string, site: raw.site as Site,
      map: (id) => mm.get(id), cat: (id) => cm.get(id), reload: () => setTick((t) => t + 1),
    };
  }, [raw]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useContent = () => useContext(Ctx)!;

export function useUser(): User | null {
  const [u, setU] = useState<User | null>(getUser());
  useEffect(() => { const off = onUser(setU); return () => { off(); }; }, []);
  return u;
}
export const isAdmin = (u: User | null) => !!u && (u.role === 'admin' || u.role === 'head');

/* ---------------- toast ---------------- */

const ToastCtx = createContext<(msg: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const t = useRef<number>(0);
  const show = useCallback((m: string) => { setMsg(m); clearTimeout(t.current); t.current = window.setTimeout(() => setMsg(null), 2600); }, []);
  return <ToastCtx.Provider value={show}>{children}{msg && <div className="toast" role="status">{msg}</div>}</ToastCtx.Provider>;
}
export const useToast = () => useContext(ToastCtx);

export function useCopy() {
  const toast = useToast();
  return (text: string, label = 'Copied') => { navigator.clipboard?.writeText(text).then(() => toast(label), () => toast('Select the text and copy it')); };
}

/* ---------------- small pieces ---------------- */

export function Modal({ onClose, children, wide }: { onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" style={wide ? { maxWidth: 1100 } : undefined}>{children}</div>
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string][] }) {
  return <div className="tabs" role="tablist">{items.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{l}</button>)}</div>;
}

export function Err({ e }: { e: unknown }) { return e ? <p className="err">{e instanceof Error ? e.message : String(e)}</p> : null; }

export function CatChip({ id }: { id: string }) {
  const { cat } = useContent();
  const c = cat(id);
  return <span className="chip dot" style={{ color: c?.color ?? 'var(--muted)', borderColor: (c?.color ?? '#888') + '88' }}>{c?.short ?? c?.name ?? id}</span>;
}

export const lvl = (l?: string | null) => (l ? LEVEL_NAMES[l as keyof typeof LEVEL_NAMES] ?? l : '—');
export const tradeName = (t?: string) => (t ? TRADE_NAMES[t as keyof typeof TRADE_NAMES] ?? t : '');
export const gold = (g?: number | null) => (g == null ? '—' : g >= 1000 ? `${(g / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })}k` : String(g));

export function settingsLine(m?: MapDef | null): string {
  const s = m?.settings;
  const parts: string[] = [];
  if (s?.gold != null) parts.push(`${gold(s.gold)} gold`);
  const pt = m?.pt ?? s?.pt;
  if (pt != null) parts.push(`${pt} min peace`);
  if (s?.res) parts.push(`${lvl(s.res)} res`);
  if (s?.food) parts.push(`${lvl(s.food)} food`);
  if (s?.weap) parts.push(`${lvl(s.weap)} weapons`);
  return parts.join(', ');
}

export function MapThumb({ m, className = 'img' }: { m?: MapDef | null; className?: string }) {
  const src = asset(m?.thumb);
  return <div className={className} style={{ backgroundImage: src ? `url("${src}")` : undefined }} role="img" aria-label={m?.name ?? 'map'} />;
}

export function MapTile({ m, onClick, className = '', children, disabled, title }: { m?: MapDef; onClick?: () => void; className?: string; children?: ReactNode; disabled?: boolean; title?: string }) {
  const inner = (
    <>
      <MapThumb m={m} />
      <div className="cap">
        <span className="nm">{m?.name ?? 'Unknown map'}{m?.edition ? <span className="muted small"> {m.edition}</span> : null}</span>
        <span className="meta">{settingsLine(m) || ' '}</span>
      </div>
      {children}
    </>
  );
  return onClick
    ? <button type="button" className={'tile ' + className} onClick={onClick} disabled={disabled} title={title}>{inner}</button>
    : <div className={'tile ' + className} title={title}>{inner}</div>;
}

export function Emblem() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 2 4 6v9c0 7.5 5.2 12.6 12 15 6.8-2.4 12-7.5 12-15V6L16 2Z" fill="#2c3757" stroke="#e6cfa0" strokeWidth="1.4" />
      <path d="M10 22v-8h2v-2h2v2h4v-2h2v2h2v8h-3v-4h-6v4h-3Z" fill="#e6cfa0" />
      <path d="M16 7.5 17 10h-2l1-2.5Z" fill="#3fa39a" />
    </svg>
  );
}

/** Tiny markdown: headings, lists, bold, paragraphs, links. */
export function Md({ text }: { text: string }) {
  const html = useMemo(() => {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const inline = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[(.+?)\]\((https?:[^)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
    const out: string[] = [];
    let list: 'ul' | 'ol' | null = null;
    const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
    for (const line of text.split('\n')) {
      const h = /^(#{1,3})\s+(.*)/.exec(line), ul = /^\s*[-*]\s+(.*)/.exec(line), ol = /^\s*\d+\.\s+(.*)/.exec(line);
      if (h) { close(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); }
      else if (ul || ol) { const t = ul ? 'ul' : 'ol'; if (list !== t) { close(); list = t; out.push(`<${t}>`); } out.push(`<li>${inline((ul ?? ol)![1])}</li>`); }
      else if (!line.trim()) close();
      else { close(); out.push(`<p>${inline(line)}</p>`); }
    }
    close();
    return out.join('');
  }, [text]);
  return <div className="md" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | null; error: unknown; loading: boolean; reload: () => void } {
  const [state, setState] = useState<{ data: T | null; error: unknown; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    fn().then((data) => live && setState({ data, error: null, loading: false }), (error) => live && setState({ data: null, error, loading: false }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

export function MapPicker({ value, onChange, maps, max }: { value: string[]; onChange: (v: string[]) => void; maps: MapDef[]; max?: number }) {
  const { categories } = useContent();
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const list = maps.filter((m) => (cat === 'all' || m.category === cat) && (!q || m.name.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="stack">
      <div className="row">
        <select value={cat} onChange={(e) => setCat(e.target.value)} style={{ maxWidth: 220 }} aria-label="Map type">
          <option value="all">All types</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input placeholder="Search maps" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 260 }} />
        <span className="muted small">{value.length} selected{max ? ` of ${max}` : ''}</span>
        {value.length > 0 && <button className="btn small ghost" onClick={() => onChange([])}>Clear</button>}
      </div>
      <div className="tiles">
        {list.map((m) => {
          const on = value.includes(m.id);
          return (
            <MapTile key={m.id} m={m} className={on ? 'chosen-me' : ''} onClick={() => onChange(on ? value.filter((x) => x !== m.id) : max && value.length >= max ? value : [...value, m.id])}>
              <span className="tag"><CatChip id={m.category} /></span>
              {on && <span className="ribbon s0">Selected</span>}
            </MapTile>
          );
        })}
      </div>
    </div>
  );
}

export function RollCard({ r, title = 'Rolled settings' }: { r: import('../engine/types').RolledRules; title?: string }) {
  const { map } = useContent();
  const m = map(r.mapId);
  return (
    <div className="roll-card">
      <MapThumb m={m} />
      <div>
        <div className="muted small">{title}</div>
        <h2 style={{ marginBottom: 4 }}>{m?.name ?? r.mapId}</h2>
        {m && <CatChip id={m.category} />}
        <div className="facts">
          <div className="fact"><div className="l">Peace time</div><div className="v">{r.pt} min</div></div>
          <div className="fact"><div className="l">Gold</div><div className="v">{r.gold.toLocaleString()}</div></div>
          <div className="fact"><div className="l">Food</div><div className="v">{lvl(r.food)}</div></div>
          <div className="fact"><div className="l">Resources</div><div className="v">{lvl(r.res)}</div></div>
          <div className="fact"><div className="l">Weapons</div><div className="v">{lvl(r.weap)}</div></div>
          {r.trade && <div className="fact"><div className="l">Trade</div><div className="v" style={{ fontSize: 18 }}>{tradeName(r.trade)}</div></div>}
        </div>
        {r.positions && <p><span className="chip p1">P1</span> {r.positions[1]} &nbsp; <span className="chip p2">P2</span> {r.positions[2]}</p>}
        <p className="muted small">Starting value {r.total.toLocaleString()} (gold + market value of the goods){r.note ? ` · ${r.note}` : ''}</p>
      </div>
    </div>
  );
}

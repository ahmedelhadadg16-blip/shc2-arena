// Talks to the server function when the site is online (Supabase), or runs the same logic in the browser in test mode.
import { createClient, type SupabaseClient, type RealtimeChannel } from '@supabase/supabase-js';
import { handle, type User } from '../server/logic';
import { localStore, localSubscribe, LOCAL_USERS } from './localStore';
import { DEFAULT_CONTENT } from '../data/defaults';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const forceLocal = typeof location !== 'undefined' && /[?&]local\b/.test(location.search + location.hash);
export const ONLINE = !!(URL_ && KEY) && !forceLocal;
export const sb: SupabaseClient | null = ONLINE ? createClient(URL_!, KEY!, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true } }) : null;

/* ---------------- current user ---------------- */

let currentUser: User | null = null;
const userListeners = new Set<(u: User | null) => void>();
const emitUser = () => userListeners.forEach((f) => f(currentUser));

export function getUser() { return currentUser; }
export function onUser(cb: (u: User | null) => void) { userListeners.add(cb); cb(currentUser); return () => userListeners.delete(cb); }

async function loadOnlineUser() {
  const { data } = await sb!.auth.getSession();
  const s = data.session;
  if (!s) { currentUser = null; emitUser(); return; }
  const { data: prof } = await sb!.from('profiles').select('id,name,role').eq('id', s.user.id).maybeSingle();
  const meta = s.user.user_metadata ?? {};
  currentUser = { id: s.user.id, name: prof?.name ?? meta.full_name ?? meta.name ?? meta.custom_claims?.global_name ?? s.user.email?.split('@')[0] ?? 'Player', role: (prof?.role as User['role']) ?? 'player' };
  emitUser();
}

if (ONLINE) {
  loadOnlineUser();
  sb!.auth.onAuthStateChange(() => { loadOnlineUser(); });
} else {
  try { const id = localStorage.getItem('shc2arena:as'); currentUser = LOCAL_USERS.find((u) => u.id === id) ?? null; } catch { currentUser = null; }
}

export const auth = {
  async discord() { await sb!.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: location.origin + location.pathname } }); },
  async google() { await sb!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }); },
  async email(email: string) { const { error } = await sb!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } }); if (error) throw error; },
  async steam() { location.href = `${URL_}/functions/v1/steam-login?return=${encodeURIComponent(location.origin + location.pathname)}`; },
  async fromTokens(at: string, rt: string) { const { error } = await sb!.auth.setSession({ access_token: at, refresh_token: rt }); if (error) throw error; await loadOnlineUser(); },
  async signOut() { if (ONLINE) await sb!.auth.signOut(); else { localStorage.removeItem('shc2arena:as'); currentUser = null; emitUser(); } },
  localAs(id: string | null) { if (id) localStorage.setItem('shc2arena:as', id); else localStorage.removeItem('shc2arena:as'); currentUser = LOCAL_USERS.find((u) => u.id === id) ?? null; emitUser(); },
  async rename(name: string) {
    if (!currentUser) return;
    if (ONLINE) await sb!.from('profiles').update({ name }).eq('id', currentUser.id);
    currentUser = { ...currentUser, name }; emitUser();
  },
};

/** Which login buttons to show: only the providers switched on in Supabase (Authentication → Providers). Steam is our own function. */
let providers: Promise<Record<string, boolean>> | null = null;
export function loginProviders(): Promise<Record<string, boolean>> {
  if (!ONLINE) return Promise.resolve({ email: true });
  providers ??= fetch(`${URL_}/auth/v1/settings`, { headers: { apikey: KEY! } })
    .then((r) => r.json())
    .then((j) => (j?.external ?? { email: true }) as Record<string, boolean>)
    .catch(() => { providers = null; return { email: true }; });
  return providers;
}

/* ---------------- requests ---------------- */

export class CallError extends Error {}

const contentCache = new Map<string, unknown>();

export async function call<T = any>(op: string, payload: Record<string, unknown> = {}): Promise<T> {
  if (!ONLINE) {
    try { return (await handle(localStore, { op, ...payload }, currentUser)) as T; }
    catch (e) { throw new CallError((e as Error).message); }
  }
  // fast public reads straight from the database
  if (op === 'content.get') {
    const k = String(payload.key);
    if (contentCache.has(k)) return contentCache.get(k) as T;
    const { data } = await sb!.from('content').select('value').eq('key', k).maybeSingle();
    const v = (data?.value ?? DEFAULT_CONTENT[k] ?? null) as T;
    contentCache.set(k, v);
    return v;
  }
  if (op === 'tournament.get') {
    const { data, error } = await sb!.from('tournaments').select('data').eq('id', String(payload.id)).maybeSingle();
    if (error || !data) throw new CallError('Tournament not found.');
    return data.data as T;
  }
  if (op === 'content.set') contentCache.delete(String(payload.key));
  const { data, error } = await sb!.functions.invoke('api', { body: { op, ...payload } });
  if (error) {
    let msg = error.message;
    try { const body = await (error as { context?: Response }).context?.json(); if (body?.error) msg = body.error; } catch { /* keep message */ }
    throw new CallError(msg);
  }
  if (data?.error) throw new CallError(data.error);
  return data as T;
}

export function invalidate(key?: string) { if (key) contentCache.delete(key); else contentCache.clear(); }

/* ---------------- server clock ---------------- */

// Turn timers count from the server's clock. A player whose PC clock is wrong would otherwise see a different
// countdown than his opponent, so we measure the difference once from the database's Date header.
let clockOffset = 0;
let clockSync: Promise<void> | null = null;
export const serverNow = () => Date.now() + clockOffset;
export function syncClock(): Promise<void> {
  if (!ONLINE) return Promise.resolve();
  clockSync ??= (async () => {
    try {
      const t0 = Date.now();
      const r = await fetch(`${URL_}/rest/v1/content?select=key&key=eq.site`, { headers: { apikey: KEY!, Authorization: `Bearer ${KEY}` }, cache: 'no-store' });
      const t1 = Date.now();
      const d = Date.parse(r.headers.get('date') ?? '');
      // the header has whole seconds only, so small differences are ignored
      if (!isNaN(d) && t1 - t0 < 4000) { const off = d + 500 - (t0 + t1) / 2; clockOffset = Math.abs(off) > 1500 ? off : 0; }
    } catch { clockSync = null; }
  })();
  return clockSync;
}

/** Live updates for a draft ('d:<id>'), tournament ('t:<id>') or 'content'. */
export function subscribe(channel: string, cb: () => void): () => void {
  if (!ONLINE) return localSubscribe(channel, cb);
  const ch: RealtimeChannel = sb!.channel(channel).on('broadcast', { event: 'update' }, () => { if (channel === 'content') invalidate(); cb(); }).subscribe();
  return () => { sb!.removeChannel(ch); };
}

/* ---------------- file uploads (admin) ---------------- */

export async function uploadFile(path: string, file: File): Promise<string> {
  if (!ONLINE) {
    if (file.size > 400_000) throw new CallError('In test mode only small images can be stored. Uploads work fully once the site is online.');
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(file); });
  }
  const { error } = await sb!.storage.from('maps').upload(path, file, { upsert: true });
  if (error) throw new CallError(error.message);
  return sb!.storage.from('maps').getPublicUrl(path).data.publicUrl;
}

export const BASE = import.meta.env.BASE_URL;
export const asset = (p?: string) => (!p ? '' : /^(https?:|data:)/.test(p) ? p : BASE + p.replace(/^\//, ''));

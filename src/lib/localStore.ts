// Browser-only store for local test mode: everything lives in localStorage, tabs sync with BroadcastChannel.
import type { Store, Secrets, User } from '../server/logic';
import type { DraftState, MapSet, Tournament } from '../engine/types';
import { DEFAULT_CONTENT } from '../data/defaults';

const P = 'shc2arena:';
const get = <T,>(k: string): T | null => { try { const v = localStorage.getItem(P + k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const set = (k: string, v: unknown) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) { console.warn('local save failed', e); } };
const keys = (prefix: string) => { const out: string[] = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith(P + prefix)) out.push(k.slice(P.length)); } } catch { /* storage blocked */ } return out; };

let bc: BroadcastChannel | null = null;
try { bc = new BroadcastChannel('shc2arena'); } catch { bc = null; }
const listeners = new Map<string, Set<() => void>>();
bc?.addEventListener('message', (e) => listeners.get(e.data)?.forEach((f) => f()));
window.addEventListener('storage', (e) => { if (e.key?.startsWith(P + 'ping:')) listeners.get(e.key.slice((P + 'ping:').length))?.forEach((f) => f()); });

export function localSubscribe(channel: string, cb: () => void) {
  if (!listeners.has(channel)) listeners.set(channel, new Set());
  listeners.get(channel)!.add(cb);
  return () => listeners.get(channel)?.delete(cb);
}

export const localStore: Store = {
  async getDraft(id) { return get<{ state: DraftState; secrets: Secrets }>('draft:' + id); },
  async putDraft(state, secrets, prev) {
    const old = get<{ state: DraftState; secrets: Secrets }>('draft:' + state.id);
    if (prev !== null && old && old.state.version !== prev) throw new Error('Someone else changed the draft at the same time — try again.');
    set('draft:' + state.id, { state, secrets: secrets ?? old?.secrets });
  },
  async listDrafts(limit) {
    return keys('draft:').map((k) => get<{ state: DraftState }>(k)!.state).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit);
  },
  async getContent<T>(key: string) { return (get<T>('content:' + key) ?? (DEFAULT_CONTENT[key] as T) ?? null); },
  async setContent(key, value) { set('content:' + key, value); },
  async getTournament(id) { return get<Tournament>('t:' + id); },
  async putTournament(t) { set('t:' + t.id, t); },
  async listTournaments() { return keys('t:').map((k) => get<Tournament>(k)!).sort((a, b) => b.createdAt - a.createdAt); },
  async putSet(s) { set('set:' + s.code, s); },
  async getSet(code) { return get<MapSet>('set:' + code); },
  async addRoll(kind, data, by) { const r = get<unknown[]>('rolls') ?? []; r.unshift({ at: Date.now(), kind, data, by }); set('rolls', r.slice(0, 500)); },
  async listRolls(limit) { return (get<{ at: number; kind: string; data: unknown; by?: string }[]>('rolls') ?? []).slice(0, limit); },
  async listUsers() { return get<User[]>('users') ?? LOCAL_USERS; },
  async setRole(userId, role) { const u = (get<User[]>('users') ?? LOCAL_USERS).map((x) => (x.id === userId ? { ...x, role } : x)); set('users', u); },
  async notify(channel) {
    bc?.postMessage(channel);
    listeners.get(channel)?.forEach((f) => f());
    try { localStorage.setItem(P + 'ping:' + channel, String(Date.now())); } catch { /* ignore */ }
  },
};

export const LOCAL_USERS: User[] = [
  { id: 'u-head', name: 'PegaSuS22', role: 'head' },
  { id: 'u-admin', name: 'Letonetma', role: 'admin' },
  { id: 'u-p1', name: 'Hakerxus', role: 'player' },
  { id: 'u-p2', name: 'Chezzi', role: 'player' },
];

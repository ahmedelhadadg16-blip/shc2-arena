// Drafts this browser opened, so a player who closed the tab can get back in (with his own private link).
import type { DraftState, Side } from '../engine/types';

export interface RecentDraft {
  id: string;
  token?: string;          // this browser's player link (if it opened one)
  side?: Side;
  names: { 1: string; 2: string };
  status: DraftState['status'];
  bestOf: number;
  title?: string;
  at: number;
}

const KEY = 'shc2arena:recent';
const MAX = 12;

export function recentDrafts(): RecentDraft[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

export function rememberDraft(s: DraftState, side: Side | 0, token?: string | null) {
  try {
    const list = recentDrafts();
    const old = list.find((x) => x.id === s.id);
    // keep a player link we already know when the draft is later opened as a watcher
    const keep = side && token ? { token, side: side as Side } : old?.token ? { token: old.token, side: old.side } : {};
    const entry: RecentDraft = { id: s.id, names: s.names, status: s.status, bestOf: s.preset.bestOf, title: s.title, at: Date.now(), ...keep };
    localStorage.setItem(KEY, JSON.stringify([entry, ...list.filter((x) => x.id !== s.id)].slice(0, MAX)));
  } catch { /* storage blocked */ }
}

export function forgetDraft(id: string) {
  try { localStorage.setItem(KEY, JSON.stringify(recentDrafts().filter((x) => x.id !== id))); } catch { /* ignore */ }
}

export const recentHref = (r: RecentDraft) => `/draft/${r.id}${r.token ? `?t=${r.token}` : ''}`;
export const isOpen = (r: RecentDraft) => r.status !== 'done' && r.status !== 'stopped';

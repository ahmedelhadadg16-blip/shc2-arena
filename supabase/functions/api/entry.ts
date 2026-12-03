// Supabase Edge Function "api" — runs the same request handler as the browser test mode,
// but stores everything in the database. Bundled into index.js by scripts/build-functions.mjs.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle, ApiError, type Store, type User } from '../../../src/server/logic';
import type { DraftState, MapSet, Tournament } from '../../../src/engine/types';
import { DEFAULT_CONTENT } from '../../../src/data/defaults';

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Response | Promise<Response>): void };

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db = createClient(URL_, SERVICE, { auth: { persistSession: false } });

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const must = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data; };

const store: Store = {
  async getDraft(id) {
    const d = must(await db.from('drafts').select('state, secrets').eq('id', id).maybeSingle());
    return d ? { state: d.state as DraftState, secrets: d.secrets } : null;
  },
  async putDraft(state, secrets, prev) {
    if (prev === null) {
      must(await db.from('drafts').insert({ id: state.id, version: state.version, status: state.status, state, secrets }));
      return;
    }
    const patch: Record<string, unknown> = { version: state.version, status: state.status, state, updated_at: new Date().toISOString() };
    if (secrets) patch.secrets = secrets;
    const rows = must(await db.from('drafts').update(patch).eq('id', state.id).eq('version', prev).select('id'));
    if (!rows || !rows.length) throw new ApiError('Someone else changed the draft at the same time — try again.', 409);
  },
  async listDrafts(limit) {
    return (must(await db.from('drafts').select('state').order('updated_at', { ascending: false }).limit(limit)) ?? []).map((r: { state: DraftState }) => r.state);
  },
  async getContent(key) {
    const r = must(await db.from('content').select('value').eq('key', key).maybeSingle());
    return (r?.value ?? DEFAULT_CONTENT[key] ?? null) as never;
  },
  async setContent(key, value) { must(await db.from('content').upsert({ key, value, updated_at: new Date().toISOString() })); },
  async getTournament(id) {
    const r = must(await db.from('tournaments').select('data').eq('id', id).maybeSingle());
    return (r?.data as Tournament) ?? null;
  },
  async putTournament(t) {
    must(await db.from('tournaments').upsert({ id: t.id, owner: t.ownerId ?? null, official: t.official, deleted: !!t.deleted, data: t, updated_at: new Date().toISOString() }));
  },
  async listTournaments() {
    return (must(await db.from('tournaments').select('data').eq('deleted', false).order('updated_at', { ascending: false }).limit(300)) ?? []).map((r: { data: Tournament }) => r.data);
  },
  async putSet(s) { must(await db.from('sets').insert({ code: s.code, data: s })); },
  async getSet(code) { const r = must(await db.from('sets').select('data').eq('code', code).maybeSingle()); return (r?.data as MapSet) ?? null; },
  async addRoll(kind, data, by) { must(await db.from('rolls').insert({ kind, data, by_name: by ?? null })); },
  async listRolls(limit) {
    return (must(await db.from('rolls').select('at, kind, data, by_name').order('id', { ascending: false }).limit(limit)) ?? [])
      .map((r: { at: string; kind: string; data: unknown; by_name: string | null }) => ({ at: Date.parse(r.at), kind: r.kind, data: r.data, by: r.by_name ?? undefined }));
  },
  async listUsers() { return (must(await db.from('profiles').select('id, name, role').order('created_at')) ?? []) as User[]; },
  async setRole(userId, role) { must(await db.from('profiles').update({ role }).eq('id', userId)); },
  async notify(channel) {
    try {
      await fetch(`${URL_}/realtime/v1/api/broadcast`, {
        method: 'POST',
        headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ topic: channel, event: 'update', payload: {} }] }),
      });
    } catch { /* live update is best-effort; clients also poll */ }
  },
};

async function currentUser(req: Request): Promise<User | null> {
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const { data } = await db.auth.getUser(jwt);
  if (!data?.user) return null;
  const p = must(await db.from('profiles').select('id, name, role').eq('id', data.user.id).maybeSingle());
  return p ? (p as User) : { id: data.user.id, name: data.user.email?.split('@')[0] ?? 'Player', role: 'player' };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = await req.json();
    const user = await currentUser(req);
    const out = await handle(store, body, user);
    return json(out ?? null);
  } catch (e) {
    const err = e as Error & { code?: number };
    return json({ error: err.message || 'Something went wrong' }, err instanceof ApiError ? err.code ?? 400 : 400);
  }
});

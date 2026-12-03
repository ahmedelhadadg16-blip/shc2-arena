// Supabase Edge Function "steam-login": Sign in with Steam (OpenID 2.0) → Supabase session.
// Flow: site → this function → Steam login → back here (verify with Steam) → create/find the user →
// make a session → back to the site at #/auth?at=…&rt=… (tokens stay in the URL fragment, never sent to a server).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { STEAM_OPENID as OPENID, checkAssertion, safeReturn as safeReturnFor } from '../../../src/server/steam';

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Response | Promise<Response>): void };

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const ALLOWED = (Deno.env.get('SITE_URLS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
const anon = createClient(URL_, ANON, { auth: { persistSession: false } });

const redirect = (to: string) => new Response(null, { status: 302, headers: { Location: to } });
const fail = (msg: string) => new Response(`Steam login failed: ${msg}`, { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
const safeReturn = (r: string | null) => safeReturnFor(r, ALLOWED);

async function steamName(id: string): Promise<{ name: string; avatar?: string }> {
  try {
    const xml = await (await fetch(`https://steamcommunity.com/profiles/${id}/?xml=1`)).text();
    const name = /<steamID><!\[CDATA\[(.*?)\]\]><\/steamID>/s.exec(xml)?.[1]?.trim();
    const avatar = /<avatarMedium><!\[CDATA\[(.*?)\]\]><\/avatarMedium>/s.exec(xml)?.[1];
    return { name: name || `Steam ${id.slice(-5)}`, avatar };
  } catch { return { name: `Steam ${id.slice(-5)}` }; }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const back = safeReturn(url.searchParams.get('return'));
  if (!back) return fail('this site address is not allowed (set SITE_URLS).');
  const self = `${URL_}/functions/v1/steam-login?return=${encodeURIComponent(back)}`;
  // from here on a problem sends the player back to the site, which shows the message
  const failBack = (msg: string) => redirect(`${back}#/auth?error=${encodeURIComponent(msg)}`);

  if (!url.searchParams.get('openid.mode')) {
    const q = new URLSearchParams({
      'openid.ns': 'http://specs.openid.net/auth/2.0', 'openid.mode': 'checkid_setup', 'openid.return_to': self,
      'openid.realm': new URL(URL_).origin, 'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
      'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
    });
    return redirect(`${OPENID}?${q}`);
  }

  // 1) the answer must be made by Steam for THIS function (blocks replaying a login made on another website)
  const a = checkAssertion(url.searchParams, self);
  if ('error' in a) return failBack(a.error);
  const steamId = a.steamId;

  // 2) then Steam itself confirms its signature (and that the answer was not used before)
  const check = new URLSearchParams();
  for (const [k, v] of url.searchParams) if (k.startsWith('openid.')) check.set(k, v);
  check.set('openid.mode', 'check_authentication');
  const ok = await (await fetch(OPENID, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: check })).text();
  if (!/is_valid\s*:\s*true/.test(ok)) return failBack('Steam did not confirm the login.');

  const email = `steam_${steamId}@users.shc2arena.app`;
  const prof = await steamName(steamId);
  const meta = { steam_id: steamId, steam_name: prof.name, steam_url: `https://steamcommunity.com/profiles/${steamId}/`, avatar_url: prof.avatar };
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: meta });
  if (created.error && !/already/i.test(created.error.message)) return failBack(created.error.message);

  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (link.error) return failBack(link.error.message);
  const ses = await anon.auth.verifyOtp({ type: 'magiclink', token_hash: link.data.properties.hashed_token });
  if (ses.error || !ses.data.session) return failBack(ses.error?.message ?? 'no session');
  const s = ses.data.session;
  return redirect(`${back}#/auth?at=${encodeURIComponent(s.access_token)}&rt=${encodeURIComponent(s.refresh_token)}`);
});

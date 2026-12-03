// GENERATED from entry.ts by scripts/build-functions.mjs — do not edit by hand
// @ts-nocheck

// supabase/functions/steam-login/entry.ts
import { createClient } from "npm:@supabase/supabase-js@2";
var URL_ = Deno.env.get("SUPABASE_URL");
var SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
var ANON = Deno.env.get("SUPABASE_ANON_KEY");
var ALLOWED = (Deno.env.get("SITE_URLS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
var admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
var anon = createClient(URL_, ANON, { auth: { persistSession: false } });
var OPENID = "https://steamcommunity.com/openid/login";
var redirect = (to) => new Response(null, { status: 302, headers: { Location: to } });
var fail = (msg) => new Response(`Steam login failed: ${msg}`, { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
function safeReturn(r) {
  if (!r) return null;
  try {
    const u = new URL(r);
    return ALLOWED.some((a) => r.startsWith(a)) ? u.toString() : null;
  } catch {
    return null;
  }
}
async function steamName(id) {
  try {
    const xml = await (await fetch(`https://steamcommunity.com/profiles/${id}/?xml=1`)).text();
    const name = /<steamID><!\[CDATA\[(.*?)\]\]><\/steamID>/s.exec(xml)?.[1]?.trim();
    const avatar = /<avatarMedium><!\[CDATA\[(.*?)\]\]><\/avatarMedium>/s.exec(xml)?.[1];
    return { name: name || `Steam ${id.slice(-5)}`, avatar };
  } catch {
    return { name: `Steam ${id.slice(-5)}` };
  }
}
Deno.serve(async (req) => {
  const url = new URL(req.url);
  const back = safeReturn(url.searchParams.get("return"));
  if (!back) return fail("this site address is not allowed (set SITE_URLS).");
  const self = `${URL_}/functions/v1/steam-login?return=${encodeURIComponent(back)}`;
  if (!url.searchParams.get("openid.mode")) {
    const q = new URLSearchParams({
      "openid.ns": "http://specs.openid.net/auth/2.0",
      "openid.mode": "checkid_setup",
      "openid.return_to": self,
      "openid.realm": new URL(URL_).origin,
      "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
      "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select"
    });
    return redirect(`${OPENID}?${q}`);
  }
  const check = new URLSearchParams();
  for (const [k, v] of url.searchParams) if (k.startsWith("openid.")) check.set(k, v);
  check.set("openid.mode", "check_authentication");
  const ok = await (await fetch(OPENID, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: check })).text();
  if (!/is_valid\s*:\s*true/.test(ok)) return fail("Steam did not confirm the login.");
  const steamId = /\/openid\/id\/(\d{17})$/.exec(url.searchParams.get("openid.claimed_id") ?? "")?.[1];
  if (!steamId) return fail("no Steam id.");
  const email = `steam_${steamId}@users.shc2arena.app`;
  const prof = await steamName(steamId);
  const meta = { steam_id: steamId, steam_name: prof.name, steam_url: `https://steamcommunity.com/profiles/${steamId}/`, avatar_url: prof.avatar };
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: meta });
  if (created.error && !/already/i.test(created.error.message)) return fail(created.error.message);
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) return fail(link.error.message);
  const ses = await anon.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties.hashed_token });
  if (ses.error || !ses.data.session) return fail(ses.error?.message ?? "no session");
  const s = ses.data.session;
  return redirect(`${back}#/auth?at=${encodeURIComponent(s.access_token)}&rt=${encodeURIComponent(s.refresh_token)}`);
});

// GENERATED from entry.ts by scripts/build-functions.mjs — do not edit by hand
// @ts-nocheck

// supabase/functions/steam-login/entry.ts
import { createClient } from "npm:@supabase/supabase-js@2";

// src/server/steam.ts
var STEAM_OPENID = "https://steamcommunity.com/openid/login";
var ID_PREFIX = "https://steamcommunity.com/openid/id/";
function safeReturn(r, allowed) {
  if (!r) return null;
  try {
    const u = new URL(r);
    if (u.protocol !== "https:" && !(u.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))) return null;
    const clean = u.origin + u.pathname;
    return allowed.some((a) => a && clean.startsWith(a)) ? u.origin + u.pathname : null;
  } catch {
    return null;
  }
}
function checkAssertion(params, selfUrl) {
  if (params.get("openid.mode") !== "id_res") return { error: "Steam did not log you in (cancelled?)." };
  if (params.get("openid.op_endpoint") !== STEAM_OPENID) return { error: "the answer did not come from Steam." };
  if (params.get("openid.return_to") !== selfUrl) return { error: "the answer was made for another website." };
  const claimed = params.get("openid.claimed_id") ?? "";
  if (params.get("openid.identity") !== claimed) return { error: "the answer names two different accounts." };
  const m = /^(\d{17})$/.exec(claimed.startsWith(ID_PREFIX) ? claimed.slice(ID_PREFIX.length) : "");
  if (!m) return { error: "no Steam id." };
  const signed = (params.get("openid.signed") ?? "").split(",");
  for (const f of ["op_endpoint", "claimed_id", "identity", "return_to", "response_nonce", "assoc_handle"]) {
    if (!signed.includes(f)) return { error: `Steam did not sign "${f}".` };
  }
  return { steamId: m[1] };
}

// supabase/functions/steam-login/entry.ts
var URL_ = Deno.env.get("SUPABASE_URL");
var SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
var ANON = Deno.env.get("SUPABASE_ANON_KEY");
var ALLOWED = (Deno.env.get("SITE_URLS") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
var admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
var anon = createClient(URL_, ANON, { auth: { persistSession: false } });
var redirect = (to) => new Response(null, { status: 302, headers: { Location: to } });
var fail = (msg) => new Response(`Steam login failed: ${msg}`, { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } });
var safeReturn2 = (r) => safeReturn(r, ALLOWED);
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
  const back = safeReturn2(url.searchParams.get("return"));
  if (!back) return fail("this site address is not allowed (set SITE_URLS).");
  const self = `${URL_}/functions/v1/steam-login?return=${encodeURIComponent(back)}`;
  const failBack = (msg) => redirect(`${back}#/auth?error=${encodeURIComponent(msg)}`);
  if (!url.searchParams.get("openid.mode")) {
    const q = new URLSearchParams({
      "openid.ns": "http://specs.openid.net/auth/2.0",
      "openid.mode": "checkid_setup",
      "openid.return_to": self,
      "openid.realm": new URL(URL_).origin,
      "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
      "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select"
    });
    return redirect(`${STEAM_OPENID}?${q}`);
  }
  const a = checkAssertion(url.searchParams, self);
  if ("error" in a) return failBack(a.error);
  const steamId = a.steamId;
  const check = new URLSearchParams();
  for (const [k, v] of url.searchParams) if (k.startsWith("openid.")) check.set(k, v);
  check.set("openid.mode", "check_authentication");
  const ok = await (await fetch(STEAM_OPENID, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: check })).text();
  if (!/is_valid\s*:\s*true/.test(ok)) return failBack("Steam did not confirm the login.");
  const email = `steam_${steamId}@users.shc2arena.app`;
  const prof = await steamName(steamId);
  const meta = { steam_id: steamId, steam_name: prof.name, steam_url: `https://steamcommunity.com/profiles/${steamId}/`, avatar_url: prof.avatar };
  const created = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: meta });
  if (created.error && !/already/i.test(created.error.message)) return failBack(created.error.message);
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) return failBack(link.error.message);
  const ses = await anon.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties.hashed_token });
  if (ses.error || !ses.data.session) return failBack(ses.error?.message ?? "no session");
  const s = ses.data.session;
  return redirect(`${back}#/auth?at=${encodeURIComponent(s.access_token)}&rt=${encodeURIComponent(s.refresh_token)}`);
});

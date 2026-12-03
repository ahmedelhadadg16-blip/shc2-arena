// Pure checks for "Sign in with Steam" (OpenID 2.0), shared by the steam-login server function and the tests.

export const STEAM_OPENID = 'https://steamcommunity.com/openid/login';
const ID_PREFIX = 'https://steamcommunity.com/openid/id/';

/** The page to send the player back to — only one of the site's own addresses (SITE_URLS). */
export function safeReturn(r: string | null, allowed: string[]): string | null {
  if (!r) return null;
  try {
    const u = new URL(r);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))) return null;
    const clean = u.origin + u.pathname; // compare the cleaned-up address, so "/site/../other" can't slip through
    return allowed.some((a) => a && clean.startsWith(a)) ? u.origin + u.pathname : null;
  } catch { return null; }
}

/**
 * Checks Steam's answer BEFORE asking Steam to confirm its signature:
 * - it is a positive answer from Steam's own login server,
 * - it was made for THIS function (return_to) — otherwise a login made on another website
 *   could be replayed here to sign in as that player,
 * - it names a Steam account.
 * Returns the 17-digit SteamID64, or an error message.
 */
export function checkAssertion(params: URLSearchParams, selfUrl: string): { steamId: string } | { error: string } {
  if (params.get('openid.mode') !== 'id_res') return { error: 'Steam did not log you in (cancelled?).' };
  if (params.get('openid.op_endpoint') !== STEAM_OPENID) return { error: 'the answer did not come from Steam.' };
  if (params.get('openid.return_to') !== selfUrl) return { error: 'the answer was made for another website.' };
  const claimed = params.get('openid.claimed_id') ?? '';
  if (params.get('openid.identity') !== claimed) return { error: 'the answer names two different accounts.' };
  const m = /^(\d{17})$/.exec(claimed.startsWith(ID_PREFIX) ? claimed.slice(ID_PREFIX.length) : '');
  if (!m) return { error: 'no Steam id.' };
  const signed = (params.get('openid.signed') ?? '').split(',');
  for (const f of ['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce', 'assoc_handle']) {
    if (!signed.includes(f)) return { error: `Steam did not sign "${f}".` };
  }
  return { steamId: m[1] };
}

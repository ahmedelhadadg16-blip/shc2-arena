import { describe, expect, it } from 'vitest';
import { checkAssertion, safeReturn, STEAM_OPENID } from './steam';

const SITE = 'https://ahmedelhadadg16-blip.github.io/shc2-arena/';
const SELF = `https://example.supabase.co/functions/v1/steam-login?return=${encodeURIComponent(SITE)}`;
const ID = '76561199489952592';

function answer(over: Record<string, string | null> = {}) {
  const p: Record<string, string | null> = {
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'id_res',
    'openid.op_endpoint': STEAM_OPENID,
    'openid.claimed_id': `https://steamcommunity.com/openid/id/${ID}`,
    'openid.identity': `https://steamcommunity.com/openid/id/${ID}`,
    'openid.return_to': SELF,
    'openid.response_nonce': '2026-12-04T00:00:00Zabc',
    'openid.assoc_handle': '1234567890',
    'openid.signed': 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle',
    'openid.sig': 'x',
    ...over,
  };
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v !== null) u.set(k, v);
  return u;
}

describe('Steam login checks', () => {
  it('accepts a normal Steam answer made for this site', () => {
    expect(checkAssertion(answer(), SELF)).toEqual({ steamId: ID });
  });
  it('refuses an answer made for another website (replay)', () => {
    const r = checkAssertion(answer({ 'openid.return_to': 'https://evil.example/login' }), SELF);
    expect('error' in r && r.error).toMatch(/another website/);
  });
  it('refuses answers that do not come from Steam, are cancelled, or name no account', () => {
    expect('error' in checkAssertion(answer({ 'openid.op_endpoint': 'https://evil.example/openid' }), SELF)).toBe(true);
    expect('error' in checkAssertion(answer({ 'openid.mode': 'cancel' }), SELF)).toBe(true);
    expect('error' in checkAssertion(answer({ 'openid.claimed_id': 'https://evil.example/openid/id/76561199489952592', 'openid.identity': 'https://evil.example/openid/id/76561199489952592' }), SELF)).toBe(true);
    expect('error' in checkAssertion(answer({ 'openid.identity': 'https://steamcommunity.com/openid/id/76561190000000000' }), SELF)).toBe(true);
    expect('error' in checkAssertion(answer({ 'openid.signed': 'signed,op_endpoint,claimed_id,identity' }), SELF)).toBe(true);
  });
  it('only sends players back to the site itself', () => {
    expect(safeReturn(SITE, [SITE])).toBe(SITE);
    expect(safeReturn(SITE + '?x=1#/t/abc', [SITE])).toBe(SITE);
    expect(safeReturn('https://ahmedelhadadg16-blip.github.io/shc2-arena/../other/', [SITE])).toBeNull();
    expect(safeReturn('https://evil.example/shc2-arena/', [SITE])).toBeNull();
    expect(safeReturn('javascript:alert(1)', [SITE])).toBeNull();
    expect(safeReturn('http://localhost:5173/', ['http://localhost:5173/'])).toBe('http://localhost:5173/');
    expect(safeReturn(null, [SITE])).toBeNull();
  });
});

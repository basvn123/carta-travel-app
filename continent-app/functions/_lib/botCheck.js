/**
 * The bot check in front of a written Ask answer (a6, ROADMAP E3): Cloudflare
 * Turnstile, checked here on the server, once per half hour.
 *
 * Off unless the flag `ask-bot-check` is on AND the account holds both
 * secrets (TURNSTILE_SECRET, ASK_COOKIE_SECRET): without the owner's keys
 * nothing changes. Only a written answer asks for it; the facts answer and a
 * cached answer never do.
 *
 * Once it is on it fails closed: no token, a refused token or no reply from
 * Cloudflare means no written answer.
 *
 * The cookie holds a time and a signature, nothing about the visitor. The
 * address is part of what is signed, so a copied cookie is worth nothing on
 * another network.
 */
import { isOn } from '../../src/lib/flags.js';
import { hmacHex, networkOf } from './askLimits.js';

const VERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const COOKIE = 'vt_ask';
export const TOKEN_HEADER = 'x-bot-check';
const LASTS_S = 30 * 60;

export const botCheckOn = (env) => isOn('ask-bot-check') && !!env?.TURNSTILE_SECRET && !!env?.ASK_COOKIE_SECRET;

const sign = (env, until, ip) => hmacHex(env.ASK_COOKIE_SECRET, `${until}|${networkOf(ip)}`);

/** Compares every character, so the time taken says nothing about the match. */
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function cookieHolds(request, env, ip, now) {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d{10})\\.([0-9a-f]{64})(?:;|$)`).exec(request.headers.get('cookie') || '');
  return !!m && Number(m[1]) > now && same(m[2], await sign(env, m[1], ip));
}

/**
 * May this request have a written answer? { ok: true, setCookie? } or
 * { ok: false }: the app then fetches a token and asks once more.
 */
export async function passBotCheck(request, env, ip, { fetchImpl = fetch, now = Math.floor(Date.now() / 1000) } = {}) {
  if (!botCheckOn(env)) return { ok: true };
  if (await cookieHolds(request, env, ip, now)) return { ok: true };
  const token = request.headers.get(TOKEN_HEADER) || '';
  if (!token || token.length > 2048) return { ok: false };
  try {
    const res = await fetchImpl(VERIFY, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok || (await res.json()).success !== true) return { ok: false };
  } catch {
    return { ok: false };
  }
  const until = String(now + LASTS_S);
  return { ok: true, setCookie: `${COOKIE}=${until}.${await sign(env, until, ip)}; Max-Age=${LASTS_S}; Path=/api/ask; HttpOnly; Secure; SameSite=Strict` };
}

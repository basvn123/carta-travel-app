/**
 * Who may still have a written Ask answer today (a6, ROADMAP E3 and E4).
 *
 * The free daily Neurons are shared by everybody, so one script could use them
 * all. Three limits, in this order, and none of them touches the facts answer
 * or a cached answer:
 *   1. one visitor: VISITOR_CAP written answers a day (an address, or the
 *      account when the app sent its token)
 *   2. the shared count: guests stop at the guest ceiling, accounts at CAP
 *   3. a Pass holder skips both and is stopped only by the room under the
 *      account's own free allowance, so nothing is ever billed
 *
 * KV has no atomic add: two isolates can read the same count and both write.
 * createTally adds what this isolate has booked itself, without a gap between
 * the check and the booking, so a burst on one isolate never passes the
 * ceiling; across isolates the count can still run behind by the answers in
 * flight. The room between CAP and the free 10,000 is there for that.
 */

/** Written answers a day for one visitor. */
export const VISITOR_CAP = 20;
/** Neurons a day at which each audience stops; the free allowance is 10,000. */
export const CEILINGS = Object.freeze({ guest: 7200, free: 9000, pass: 9900 });

const TTL = 2 * 86400;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function hmacHex(secret, text) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

/**
 * Counters over KV with this isolate's own bookings on top. A key ends in its
 * day, and only today's keys are remembered.
 */
export function createTally() {
  const mine = new Map();
  let today = '';
  const read = async (kv, key) => {
    if (!kv) return 0;
    try { return Number(await kv.get(key)) || 0; } catch { return 0; /* count on from our own */ }
  };
  const keep = async (kv, key, value) => {
    mine.set(key, value);
    // KV takes one write a second per key: a refused write costs nothing here,
    // since our own count stands and the next booking writes it again.
    if (kv) { try { await kv.put(key, String(value), { expirationTtl: TTL }); } catch { /* see above */ } }
  };
  return {
    /** Book `amount` when it still fits under `ceiling`; false when it does not. */
    async reserve(kv, key, amount, ceiling, day) {
      if (day !== today) { mine.clear(); today = day; }
      const stored = await read(kv, key);
      // Our own count is read after the last await, and keep() books before its
      // first one: no other request can slip in between.
      const used = Math.max(stored, mine.get(key) || 0);
      if (used + amount > ceiling) return false;
      await keep(kv, key, used + amount);
      return true;
    },
    /** Correct a booking afterwards: what it really took, or all of it back. */
    async settle(kv, key, delta) {
      const stored = await read(kv, key);
      await keep(kv, key, Math.max(0, Math.max(stored, mine.get(key) || 0) + delta));
    },
  };
}

/** One visitor's network: an IPv6 household holds a whole /64, so the last half says nothing. */
export function networkOf(ip) {
  const s = String(ip || 'unknown');
  if (!s.includes(':')) return s;
  const [head, tail = ''] = s.split('::');
  const a = head.split(':').filter(Boolean);
  const b = tail.split(':').filter(Boolean);
  const full = s.includes('::') ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a;
  return full.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, '')).join(':');
}

/**
 * The counter key of one visitor for one day, and whether it may be stored.
 * An address is personal data: it goes to KV only as a keyed hash that changes
 * every day, and only when the account has a secret for it. Without one the
 * count stays in this isolate's memory.
 */
export async function visitorKey({ ip, userId = null, day, secret }) {
  const who = userId ? `u:${userId}` : `a:${networkOf(ip)}`;
  if (!secret) return { key: `v:${who}:${day}`, stored: false };
  return { key: `v:${(await hmacHex(secret, `${day}:${who}`)).slice(0, 32)}:${day}`, stored: true };
}

/**
 * Guest, free account or Pass, from the traveller's own Supabase token. The
 * app sends the token only after a guest refusal (generate.js), so a question
 * normally travels without any account. Supabase checks the token; anything
 * that goes wrong reads as a guest.
 */
export async function audienceOfRequest(request, env, { fetchImpl = fetch } = {}) {
  const guest = { audience: 'guest', userId: null };
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(request.headers.get('authorization') || '')?.[1];
  const url = String(env?.SUPABASE_URL || '').replace(/\/+$/, '');
  if (!token || !url || !env?.SUPABASE_ANON_KEY) return guest;
  try {
    const res = await fetchImpl(`${url}/rest/v1/rpc/ai_status`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return guest;
    const row = await res.json();
    const tier = (Array.isArray(row) ? row[0] : row)?.tier;
    // Supabase has just accepted this token, so its claims are its own.
    const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!tier || claims.role !== 'authenticated' || !claims.sub) return guest;
    return { audience: tier === 'free' ? 'free' : 'pass', userId: claims.sub };
  } catch {
    return guest;
  }
}

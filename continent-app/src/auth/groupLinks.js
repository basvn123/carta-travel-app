/**
 * groupLinks.js: the link that brings someone into a kring or a group trip,
 * also someone not on Viantra yet (K1, owner 2026-12-09, migration 082).
 *
 *   #circle=<id>&k=<token>   a kring
 *   #gtrip=<id>&k=<token>    a group trip
 *
 * In the hash like every link this app hands out, so the token never reaches
 * a server log. Held in this tab's session storage through sign-up or
 * sign-in (Google leaves the page and comes back). Signed in, the link is
 * answered once by join_circle_by_link / join_group_by_link: a matching
 * token makes you a joined member; anything else answers 'invalid'.
 * A kring link without k (the older #circle=<id>) still opens the kring for
 * its members, as before.
 */
import { getSupabase } from '../lib/supabaseClient.js';

const KINDS = { circle: 'circle', gtrip: 'gtrip' };
const KEY_PARAM = 'k';
const HOLD_KEY = 'carta.pendingGroupLink';
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The link to pass on, or null without a token (082 not applied, a mock). */
export function groupLink(kind, id, token) {
  if (typeof window === 'undefined' || !KINDS[kind] || !ID.test(id || '') || !TOKEN.test(token || '')) return null;
  return `${window.location.origin}${window.location.pathname}#${kind}=${id}&${KEY_PARAM}=${token}`;
}

/** { kind, id, key } from the hash or the held link, or null. key may be null. */
export function readGroupLink() {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
  let link = null;
  for (const kind of Object.keys(KINDS)) {
    if (params.has(kind)) { link = { kind, id: params.get(kind), key: params.get(KEY_PARAM) }; break; }
  }
  if (!link) {
    try { link = JSON.parse(sessionStorage.getItem(HOLD_KEY) || 'null'); } catch { link = null; }
  }
  if (!link || !KINDS[link.kind] || !ID.test(link.id || '')) return null;
  return { kind: link.kind, id: link.id, key: TOKEN.test(link.key || '') ? link.key : null };
}

export function holdGroupLink(link) {
  try {
    if (link) sessionStorage.setItem(HOLD_KEY, JSON.stringify(link));
    else sessionStorage.removeItem(HOLD_KEY);
  } catch { /* private mode */ }
}

export function stripGroupLink() {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
  let changed = false;
  for (const p of [...Object.keys(KINDS), KEY_PARAM]) if (params.has(p)) { params.delete(p); changed = true; }
  if (!changed) return;
  const rest = params.toString();
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${rest ? `#${rest}` : ''}`);
}

/** Join through the link. Resolves 'joined' or 'invalid'; throws on a fault. */
export async function joinByLink({ kind, id, key }) {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const fn = kind === 'gtrip' ? 'join_group_by_link' : 'join_circle_by_link';
  const args = kind === 'gtrip' ? { g: id, k: key } : { c: id, k: key };
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data === 'joined' ? 'joined' : 'invalid';
}

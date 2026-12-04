/**
 * auth/costLinks.js, the calls behind costs shared by link (K1 reel tabs v2,
 * G15 phase 2, build-plan-costs.md sections A and D; migration 079, its
 * shapes in .work/2026-11-29-reel-tabs-v2/migration-079-notes.md).
 *
 * 079 is written but applied only by the owner. Until it is, every call
 * would answer PostgREST's PGRST202 (no such function). So link sharing is
 * off until one cheap probe proves the functions exist: `probeLinks()` calls
 * `costs_open` once with a token no ledger can have; the answer `gone` means
 * 079 is there, PGRST202 means it is not, and that "not" is kept for the
 * session, so no screen offers the link and nothing calls again.
 *
 * The token is a bearer secret. It lives in the URL fragment
 * (`#costs=<token>`, which no server log sees), travels only in the rpc
 * body, and never appears in a thrown message, a log or a query string.
 *
 *   makeCostLinks(rpc)  rpc(name, args) -> { data, error }, the Supabase
 *                       client's rpc; tests pass a mock. Default: the app's
 *                       client, loaded on first use.
 */

/** The refusal words 079 answers with (notes 1.4); anything else reads as `failed`. */
export const LINK_ERRORS = Object.freeze([
  'gone', 'too_many', 'locked', 'join_first', 'inactive', 'not_yours', 'full',
  'taken', 'no_person', 'bad_name', 'name_taken',
  'bad_entry', 'bad_client_id', 'bad_amount', 'bad_description', 'bad_person', 'bad_shares',
  'bad_currency', 'bad_rate', 'bad_category', 'bad_about', 'bad_date', 'bad_settlement',
  'too_many_links', 'bad_expiry', 'bad_action', 'is_owner', 'in_use', 'already_member',
]);

/** A refusal with its word only: no argument, token or key is ever part of it. */
export class CostLinkError extends Error {
  constructor(word) {
    super(`cost link: ${String(word).replace(/_/g, ' ')}`);
    this.name = 'CostLinkError';
    this.code = word;
  }
}

const TOKEN_RE = /^[0-9a-f]{64}$/;
/** A token or guest key as 079 makes them: 64 lowercase hex. */
export const isToken = (s) => typeof s === 'string' && TOKEN_RE.test(s);

/** The token from a URL fragment (`#costs=<token>`, among other parts), or null. */
export function tokenFromHash(hash) {
  const m = String(hash || '').replace(/^#/, '').split('&').map((p) => p.split('=')).find(([k]) => k === 'costs');
  return m && isToken(m[1]) ? m[1] : null;
}

/** The link to share: the token in the fragment, never in the query. */
export function linkUrl(base, token) {
  if (!isToken(token)) throw new CostLinkError('bad_token');
  const u = new URL(base);
  u.search = '';
  u.hash = `costs=${token}`;
  return u.toString();
}

// One answer a session: null (not asked), a promise (asking), true or false.
let probed = null;
/** Tests only: forget the session's answer. */
export function resetLinkProbe() { probed = null; }
/** Whether 079's functions answered (sync; false until a probe said yes). */
export const linksKnownAvailable = () => probed === true;

/** A token no ledger can have (079 hashes tokens; this one only proves the function is there). */
const PROBE_TOKEN = '0'.repeat(64);

export function makeCostLinks(rpc = null) {
  // The client's .rpc() is called right here, not through an injected
  // default, so the contract gate (scripts/ci/contract.mjs) follows call()
  // as a wrapper and checks every costs_* name and argument below against 079.
  async function call(name, args) {
    if (probed === false) throw new CostLinkError('missing');
    let out;
    try {
      if (rpc) out = await rpc(name, args);
      else {
        const { getSupabase } = await import('../lib/supabaseClient.js');
        const sb = await getSupabase();
        out = sb ? await sb.rpc(name, args) : { data: null, error: { code: 'no_client' } };
      }
    } catch { throw new CostLinkError('offline'); }
    const { data, error } = out || {};
    if (error) {
      if (error.code === 'PGRST202') { probed = false; throw new CostLinkError('missing'); }
      if (error.code === '42501') throw new CostLinkError('denied');
      // error.message is not passed on: PostgREST may echo the arguments.
      throw new CostLinkError('failed');
    }
    if (data && typeof data === 'object' && !Array.isArray(data) && data.error) {
      throw new CostLinkError(LINK_ERRORS.includes(data.error) ? data.error : 'failed');
    }
    return data;
  }

  /** -> true when 079 is there; asks once a session. */
  async function probe() {
    if (probed === true || probed === false) return probed;
    if (!probed) {
      probed = (async () => {
        try {
          await call('costs_open', { p_token: PROBE_TOKEN, p_key: null, p_since_rev: null });
          return true;
        } catch (e) {
          // gone or too_many: the function ran, so 079 is there.
          if (e.code === 'gone' || e.code === 'too_many') return true;
          // offline or a failed call says nothing about 079: ask again next time.
          if (e.code === 'missing') return false;
          return null;
        }
      })().then((v) => { probed = v; return v === true; });
    }
    return probed;
  }

  const need = (token) => { if (!isToken(token)) throw new CostLinkError('gone'); };
  return {
    probe,
    async open(token, key = null, sinceRev = null) {
      need(token);
      return call('costs_open', { p_token: token, p_key: key, p_since_rev: sinceRev });
    },
    async join(token, { name = null, person = null } = {}) {
      need(token);
      return call('costs_join', { p_token: token, p_name: name, p_person: person });
    },
    async putEntry(token, key, entry) {
      need(token);
      return call('costs_put_entry', { p_token: token, p_key: key, p_entry: entry });
    },
    async deleteEntry(token, key, clientId) {
      need(token);
      return call('costs_delete_entry', { p_token: token, p_key: key, p_client_id: clientId });
    },
    async putSettlement(token, key, settlement) {
      need(token);
      return call('costs_put_settlement', { p_token: token, p_key: key, p_settlement: settlement });
    },
    async deleteSettlement(token, key, clientId) {
      need(token);
      return call('costs_delete_settlement', { p_token: token, p_key: key, p_client_id: clientId });
    },

    /* ── For an account (notes 1.2): the import and the member forms ── */
    /** The phone's costs as a new ledger (idempotent on clientRef); withLink makes its first link. */
    createLedger({ clientRef, title = '', people = [], entries = [], settlements = [], startsOn = null, endsOn = null, withLink = false }) {
      return call('costs_create_ledger', {
        p_client_ref: clientRef, p_title: title, p_plan: null, p_people: people, p_entries: entries,
        p_settlements: settlements, p_starts_on: startsOn, p_ends_on: endsOn, p_with_link: withLink,
      });
    },
    memberOpen: (ledger, sinceRev = null) => call('costs_member_open', { p_ledger: ledger, p_since_rev: sinceRev }),
    memberPutEntry: (ledger, entry) => call('costs_member_put_entry', { p_ledger: ledger, p_entry: entry }),
    memberDeleteEntry: (ledger, clientId) => call('costs_member_delete_entry', { p_ledger: ledger, p_client_id: clientId }),
    memberPutSettlement: (ledger, settlement) => call('costs_member_put_settlement', { p_ledger: ledger, p_settlement: settlement }),
    memberDeleteSettlement: (ledger, clientId) => call('costs_member_delete_settlement', { p_ledger: ledger, p_client_id: clientId }),

    /* ── For the ledger's owner (notes 1.3); anyone else gets `denied` ── */
    createLink: (ledger, expiresAt = null) => call('costs_create_link', { p_ledger: ledger, p_expires_at: expiresAt }),
    listLinks: (ledger) => call('costs_list_links', { p_ledger: ledger }),
    /** One link, or every live link when `link` is null. */
    revokeLink: (ledger, link = null) => call('costs_revoke_link', { p_ledger: ledger, p_link: link }),
    rotateLink: (ledger, link) => call('costs_rotate_link', { p_ledger: ledger, p_link: link }),
    setLocked: (ledger, locked) => call('costs_set_locked', { p_ledger: ledger, p_locked: Boolean(locked) }),
    renameLedger: (ledger, title) => call('costs_rename_ledger', { p_ledger: ledger, p_title: String(title || '').trim().slice(0, 80) }),
  };
}

/* ── The guest's token in this tab, and the guest key in this browser ── */

const HELD = 'viantra.costsGuest.v1';
/** Keeps a link's token for this tab only (sessionStorage), so a reload stays on the guest page. */
export function holdGuestToken(token, store = globalThis.sessionStorage) {
  if (!isToken(token)) return false;
  try { store?.setItem(HELD, token); } catch { /* storage blocked: memory only */ }
  return true;
}
export function heldGuestToken(store = globalThis.sessionStorage) {
  try { const v = store?.getItem(HELD); return isToken(v) ? v : null; } catch { return null; }
}
export function dropGuestToken(store = globalThis.sessionStorage) {
  try { store?.removeItem(HELD); } catch { /* nothing held */ }
}

/**
 * The guest key's place in localStorage: named by a short hash of the token,
 * so the token itself is never written there (plan A: the key stays in that
 * browser, the token only in the tab).
 */
export async function guestKeySlot(token) {
  const bytes = new TextEncoder().encode(`viantra-costs:${token}`);
  const sum = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return `viantra.costsKey.${[...new Uint8Array(sum)].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

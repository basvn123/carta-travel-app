/**
 * costs/backends/link.js, a ledger shared by link with people who have no
 * account (K1 reel tabs v2, G15 phase 2, build-plan-costs.md sections A and
 * C; migration 079, written, applied only by the owner). The same object as
 * the phone and group back ends, over auth/costLinks.js.
 *
 * Hidden until 079 answers: `linkAvailable()` is false until costLinks'
 * probe has seen the functions this session, so pickBackend never picks a
 * link ledger and no screen offers one. `linkLedger()` with no token is the
 * same "not available" shape it was before 079 was written: it reads
 * nothing, writes nothing and calls nothing.
 *
 *   linkLedger({ token, key, api, onKey, now })
 *     token   the link's 64 hex (from `#costs=`), held by the caller, never logged
 *     key     this browser's guest key, or null before joining
 *     api     makeCostLinks(rpc) (injected, so the tests need no network)
 *     onKey   (key) => void, keeps a new guest key (the caller's localStorage)
 *
 * People are the ledger's person uuids; yours reads as 'me'. Refusals come
 * back as errors whose `code` is 079's word (`gone`, `too_many`, `locked`,
 * `join_first`, `not_yours`, ...); `state` keeps the last one that changes
 * what the screen shows (gone, locked, too many, who are you).
 */
import { fromLink, toLink } from '../../lib/costs/ledger.js';
import { ME, kasBalances, kasTransfers } from '../../lib/spend/model.js';
import { linksKnownAvailable, CostLinkError } from '../../auth/costLinks.js';

/** Whether link ledgers can be offered: only once 079 answered this session. */
export const linkAvailable = () => linksKnownAvailable();

const unavailable = async () => { throw new CostLinkError('not_available'); };

function unavailableLedger() {
  return {
    kind: 'link',
    available: false,
    caps: { edit: false, del: () => false, payLinks: false, lock: false, nudge: false, about: false, guests: false },
    people: [{ id: ME, name: '', me: true }],
    rows: [],
    settled: [],
    state: { missing: true },
    balances: () => ({}),
    transfers: () => [],
    load: async () => ({ missing: true }),
    join: unavailable,
    putRow: unavailable,
    deleteRow: unavailable,
    markPaid: unavailable,
    unmarkPaid: unavailable,
    subscribe: () => () => {},
  };
}

// The refusals that change the whole screen; the rest belong to one write.
const SCREEN = { gone: 'gone', locked: 'locked', too_many: 'tooMany', join_first: 'joinFirst', inactive: 'inactive', missing: 'missing' };

export function linkLedger({ token = null, key = null, api = null, onKey = null, now = () => Date.now() } = {}) {
  if (!token || !api) return unavailableLedger();
  let snap = null; // 079's snapshot
  let guestKey = key;
  let state = {};
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  const me = () => snap?.me?.person || null;
  const pid = (id) => (id && id === me() ? ME : id || null);
  const uid = (id) => (id === ME ? me() : id);
  const rows = () => (snap?.entries || []).map((e) => fromLink(e, { me: me() })).filter(Boolean);
  const settled = () => (snap?.settlements || []).map((s) => ({
    id: String(s.id), clientId: s.client_id, from: pid(s.from_person), to: pid(s.to_person),
    cents: s.amount_cents, at: s.created_at, by: pid(s.created_by_person),
  }));
  const people = () => (snap?.people || []).map((p) => ({ id: pid(p.id), name: p.name || '', me: p.id === me(), active: p.active !== false }));

  // A refusal: kept in `state` when it changes the screen, then thrown on.
  const fail = (e) => {
    const word = e?.code || 'failed';
    if (SCREEN[word]) { state = { ...state, [SCREEN[word]]: true }; emit(); }
    throw e instanceof CostLinkError ? e : new CostLinkError('failed');
  };
  const run = async (fn) => { try { return await fn(); } catch (e) { return fail(e); } };

  const reload = () => run(async () => {
    const out = await api.open(token, guestKey, snap?.rev ?? null);
    if (!out?.unchanged) snap = out;
    state = { locked: Boolean(snap?.ledger?.locked), joinFirst: !me() };
    emit();
    return { rev: snap?.rev ?? null };
  });
  const mineOnly = (row) => Boolean(row) && row.by === ME;
  const needMe = () => { if (!me()) throw new CostLinkError('join_first'); };

  return {
    kind: 'link',
    available: true,
    caps: { edit: true, del: mineOnly, payLinks: false, lock: false, nudge: false, about: true, guests: true },
    get people() { return people(); },
    get rows() { return rows(); },
    get settled() { return settled(); },
    get state() { return state; },
    get title() { return snap?.ledger?.title || ''; },
    balances() { return kasBalances(rows(), settled(), people()); },
    transfers() { return kasTransfers(this.balances()); },
    load: reload,
    /** "Who are you?": an unclaimed person's id, or a typed name. */
    join: ({ name = null, person = null } = {}) => run(async () => {
      const out = await api.join(token, { name, person });
      if (out?.key) { guestKey = out.key; onKey?.(out.key); }
      await reload();
      return { person: out?.person || null };
    }),
    /** Add, or edit your own (the same client id is an edit; 079 refuses someone else's). */
    putRow: (row) => run(async () => {
      needMe();
      const clientId = row.clientId || `l${now()}`;
      const out = await api.putEntry(token, guestKey, toLink(row, { clientId, meId: me() }));
      await reload();
      return { id: out?.entry?.id ? String(out.entry.id) : null, clientId };
    }),
    canEdit: (row) => mineOnly(row) && Boolean(row?.clientId),
    updateRow(row) { return this.putRow(row); },
    deleteRow: (id) => run(async () => {
      needMe();
      const row = rows().find((r) => r.id === String(id));
      if (!row) return { already: true };
      if (!mineOnly(row)) throw new CostLinkError('not_yours');
      await api.deleteEntry(token, guestKey, row.clientId);
      await reload();
      return {};
    }),
    /** Only a transfer you are in (079's rule, checked here first). */
    markPaid: (tr) => run(async () => {
      needMe();
      if (tr.from !== ME && tr.to !== ME) return { notYours: true };
      const out = await api.putSettlement(token, guestKey, {
        client_id: `s${now()}`, from_person: uid(tr.from), to_person: uid(tr.to), amount_cents: tr.cents,
      });
      await reload();
      return { id: out?.settlement?.id ? String(out.settlement.id) : null };
    }),
    unmarkPaid: (id) => run(async () => {
      needMe();
      const s = settled().find((x) => x.id === String(id));
      if (!s) return { already: true };
      await api.deleteSettlement(token, guestKey, s.clientId);
      await reload();
      return {};
    }),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

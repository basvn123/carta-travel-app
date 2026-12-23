/**
 * costs/backends/linkMemory.js, a stand-in for migration 079's functions
 * (K1 reel tabs v2, G15 phase 2), as costs/backends/groupMemory.js is for
 * the group ledger. Two users: the node tests, and the ?costsmock seam that
 * verify_costs.mjs walks (owner makes a link, a guest joins and adds, the
 * owner revokes). It answers with the shapes and error words of
 * .work/2026-11-29-reel-tabs-v2/migration-079-notes.md section 1, and keeps
 * 079's rules that the screens depend on: one answer `gone` for every dead
 * token, guests edit and delete only their own, a mark only by someone in
 * the transfer, locked refuses writes, three live links, 30 people.
 *
 * It is not 079: no hashing, no rate limits beyond a counter the tests can
 * trip, no SQL. Under ?costsmock its data lives in localStorage so the
 * owner's page and the guest's page (one browser) see one ledger.
 *
 *   memoryCostsRpc({ uid, store, key, tooMany })
 *     uid      the signed-in account, or null for a guest (anon)
 *     store    { getItem, setItem } to share the data between pages; default memory
 *     tooMany  () => boolean, answers `too_many` when true (tests)
 * -> rpc(name, args) -> Promise<{ data, error }>, as supabase.rpc
 */
import { cleanAbout } from '../../lib/costs/ledger.js';

const CAT = ['food', 'transport', 'activities', 'other'];
const CID = /^[A-Za-z0-9_.:-]{1,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
// eslint-disable-next-line no-control-regex -- refusing control characters is the point
const BAD_TEXT = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/;

const hex = (n) => {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
};
const uuid = () => globalThis.crypto.randomUUID();
const now = () => new Date().toISOString();
const empty = () => ({ ledgers: [], people: [], entries: [], settlements: [], links: [] });

function nameOk(s) {
  const v = String(s ?? '').trim();
  return v.length >= 1 && v.length <= 40 && !BAD_TEXT.test(v) && !/http/i.test(v) ? v : null;
}

export function memoryCostsRpc({ uid = null, store = null, key = 'viantra.costsmock.v1', tooMany = () => false } = {}) {
  let mem = empty();
  const load = () => {
    if (!store) return mem;
    try { return JSON.parse(store.getItem(key) || 'null') || empty(); } catch { return empty(); }
  };
  const save = (db) => { mem = db; if (store) store.setItem(key, JSON.stringify(db)); };

  const liveLink = (db, token) => db.links.find((l) => l.token === token && !l.revoked_at && (!l.expires_at || l.expires_at > now()));
  const peopleOf = (db, lid) => db.people.filter((p) => p.ledger === lid);
  const bump = (L) => { L.rev += 1; return L.rev; };
  const snapshot = (db, L, person, owner, withId) => ({
    ok: true, rev: L.rev,
    ledger: { id: withId ? L.id : null, title: L.title, starts_on: L.starts_on, ends_on: L.ends_on, locked: Boolean(L.locked_at), created_at: L.created_at },
    me: { person: person?.id || null, owner: Boolean(owner), active: person ? person.active : true },
    people: peopleOf(db, L.id).map((p) => ({
      id: p.id, name: p.name, claimed: Boolean(p.key || p.user_id), active: p.active, client_ref: owner ? p.client_ref : null,
    })),
    entries: db.entries.filter((e) => e.ledger === L.id).map(({ ledger, ...e }) => e), // eslint-disable-line no-unused-vars -- the ledger id is not sent
    settlements: db.settlements.filter((s) => s.ledger === L.id).map(({ ledger, ...s }) => s), // eslint-disable-line no-unused-vars -- as above
  });

  /** Token (and key) or account to { L, person, owner }, or an error word. */
  function actor(db, token, k) {
    if (tooMany()) return { error: 'too_many' };
    const link = typeof token === 'string' && /^[0-9a-f]{64}$/.test(token) ? liveLink(db, token) : null;
    const L = link && db.ledgers.find((x) => x.id === link.ledger);
    if (!L) return { error: 'gone' };
    link.last_used_at = now();
    link.uses += 1;
    const person = peopleOf(db, L.id).find((p) => (k && p.key === k) || (uid && p.user_id === uid)) || null;
    return { L, person, owner: Boolean(uid && L.owner === uid) };
  }
  const member = (db, lid) => {
    const L = db.ledgers.find((x) => x.id === lid);
    if (!L || !uid) return { error: 'gone' };
    const person = peopleOf(db, L.id).find((p) => p.user_id === uid) || null;
    if (L.owner !== uid && !person) return { error: 'gone' };
    return { L, person, owner: L.owner === uid };
  };
  const canWrite = (a) => (a.L.locked_at ? 'locked' : !a.person ? 'join_first' : !a.person.active ? 'inactive' : null);

  function checkEntry(db, L, e) {
    if (!e || typeof e !== 'object') return 'bad_entry';
    if (!CID.test(String(e.client_id || ''))) return 'bad_client_id';
    const cents = e.amount_cents;
    if (!Number.isInteger(cents) || cents < 1 || cents > 10000000) return 'bad_amount';
    const desc = String(e.description ?? '');
    if (desc.length > 80 || BAD_TEXT.test(desc)) return 'bad_description';
    const ids = new Set(peopleOf(db, L.id).map((p) => p.id));
    if (!ids.has(e.paid_by)) return 'bad_person';
    const sh = e.shares && typeof e.shares === 'object' ? Object.entries(e.shares) : [];
    if (!sh.length || sh.length > 30 || sh.some(([id, c]) => !ids.has(id) || !Number.isInteger(c) || c < 0)
      || sh.reduce((s, [, c]) => s + c, 0) !== cents) return 'bad_shares';
    if (e.currency != null && !/^[A-Z]{3}$/.test(e.currency)) return 'bad_currency';
    if (e.rate != null && !(Number(e.rate) > 0)) return 'bad_rate';
    if (e.category != null && !CAT.includes(e.category)) return 'bad_category';
    if (e.about != null && !cleanAbout(e.about)) return 'bad_about';
    if (e.spent_on != null && !DAY.test(e.spent_on)) return 'bad_date';
    return null;
  }
  function putEntry(db, a, e) {
    const w = canWrite(a); if (w) return { error: w };
    const bad = checkEntry(db, a.L, e); if (bad) return { error: bad };
    const old = db.entries.find((x) => x.ledger === a.L.id && x.client_id === e.client_id);
    if (old && old.created_by_person !== a.person.id) return { error: 'not_yours' };
    if (!old && db.entries.filter((x) => x.ledger === a.L.id).length >= 2000) return { error: 'full' };
    const entry = {
      id: old ? old.id : uuid(), ledger: a.L.id, client_id: e.client_id, paid_by: e.paid_by, amount_cents: e.amount_cents,
      description: String(e.description ?? ''), shares: { ...e.shares }, currency: e.currency || 'EUR', amount_orig: e.amount_orig ?? null,
      rate: e.rate ?? null, category: e.category || 'other', about: e.about ?? null, spent_on: e.spent_on ?? null,
      created_by_person: old ? old.created_by_person : a.person.id, created_at: old ? old.created_at : now(), updated_at: old ? now() : null,
    };
    db.entries = [...db.entries.filter((x) => x !== old), entry];
    const { ledger, ...out } = entry; // eslint-disable-line no-unused-vars -- the ledger id is not sent
    return { ok: true, rev: bump(a.L), entry: out };
  }
  function deleteEntry(db, a, cid) {
    const w = canWrite(a); if (w) return { error: w };
    const e = db.entries.find((x) => x.ledger === a.L.id && x.client_id === cid);
    if (!e) return { ok: true, already: true };
    if (e.created_by_person !== a.person.id && !a.owner) return { error: 'not_yours' };
    db.entries = db.entries.filter((x) => x !== e);
    return { ok: true, rev: bump(a.L) };
  }
  function putSettlement(db, a, s) {
    const w = canWrite(a); if (w) return { error: w };
    const ids = new Set(peopleOf(db, a.L.id).map((p) => p.id));
    if (!s || !CID.test(String(s.client_id || '')) || !ids.has(s.from_person) || !ids.has(s.to_person) || s.from_person === s.to_person
      || !Number.isInteger(s.amount_cents) || s.amount_cents < 1 || s.amount_cents > 10000000) return { error: 'bad_settlement' };
    if (!a.owner && a.person.id !== s.from_person && a.person.id !== s.to_person) return { error: 'not_yours' };
    const old = db.settlements.find((x) => x.ledger === a.L.id && x.client_id === s.client_id);
    const strip = ({ ledger, ...x }) => x; // eslint-disable-line no-unused-vars -- the ledger id is not sent
    if (old) return { ok: true, already: true, settlement: strip(old) };
    if (db.settlements.filter((x) => x.ledger === a.L.id).length >= 500) return { error: 'full' };
    const row = { id: uuid(), ledger: a.L.id, client_id: s.client_id, from_person: s.from_person, to_person: s.to_person, amount_cents: s.amount_cents, created_by_person: a.person.id, created_at: now() };
    db.settlements.push(row);
    return { ok: true, rev: bump(a.L), settlement: strip(row) };
  }
  function deleteSettlement(db, a, cid) {
    const w = canWrite(a); if (w) return { error: w };
    const s = db.settlements.find((x) => x.ledger === a.L.id && x.client_id === cid);
    if (!s) return { ok: true, already: true };
    if (s.created_by_person !== a.person.id) return { error: 'not_yours' };
    db.settlements = db.settlements.filter((x) => x !== s);
    return { ok: true, rev: bump(a.L) };
  }
  function newLink(db, L, expiresAt = null) {
    if (db.links.filter((l) => l.ledger === L.id && !l.revoked_at).length >= 3) return { error: 'too_many_links' };
    const l = { id: uuid(), ledger: L.id, token: hex(32), created_at: now(), expires_at: expiresAt, revoked_at: null, last_used_at: null, uses: 0 };
    db.links.push(l);
    return { ok: true, id: l.id, token: l.token, created_at: l.created_at, expires_at: l.expires_at };
  }
  const owned = (db, lid) => db.ledgers.find((x) => x.id === lid && uid && x.owner === uid) || null;
  const DENIED = { denied: true };

  const fns = {
    costs_open: (db, { p_token, p_key = null, p_since_rev = null }) => {
      const a = actor(db, p_token, p_key); if (a.error) return a;
      if (p_since_rev != null && Number(p_since_rev) === a.L.rev) return { ok: true, unchanged: true, rev: a.L.rev };
      return snapshot(db, a.L, a.person, a.owner, false);
    },
    costs_join: (db, { p_token, p_name = null, p_person = null }) => {
      const a = actor(db, p_token, null); if (a.error) return a;
      if (a.L.locked_at) return { error: 'locked' };
      if (uid && a.person) return { ok: true, already: true, person: a.person.id, key: null };
      const list = peopleOf(db, a.L.id);
      let p = null;
      if (p_person) {
        p = list.find((x) => x.id === p_person);
        if (!p) return { error: 'no_person' };
        if (p.key || p.user_id) return { error: 'taken' };
      } else {
        const name = nameOk(p_name);
        if (!name) return { error: 'bad_name' };
        const same = list.find((x) => x.name.toLowerCase() === name.toLowerCase());
        if (same && (same.key || same.user_id)) return { error: 'name_taken' };
        p = same;
        if (!p) {
          if (list.length >= 30) return { error: 'full' };
          p = { id: uuid(), ledger: a.L.id, name, user_id: null, key: null, client_ref: null, active: true };
          db.people.push(p);
        }
      }
      const k = uid ? null : hex(32);
      if (uid) p.user_id = uid; else p.key = k;
      return { ok: true, person: p.id, key: k, rev: bump(a.L) };
    },
    costs_put_entry: (db, { p_token, p_key, p_entry }) => { const a = actor(db, p_token, p_key); return a.error ? a : putEntry(db, a, p_entry); },
    costs_delete_entry: (db, { p_token, p_key, p_client_id }) => { const a = actor(db, p_token, p_key); return a.error ? a : deleteEntry(db, a, p_client_id); },
    costs_put_settlement: (db, { p_token, p_key, p_settlement }) => { const a = actor(db, p_token, p_key); return a.error ? a : putSettlement(db, a, p_settlement); },
    costs_delete_settlement: (db, { p_token, p_key, p_client_id }) => { const a = actor(db, p_token, p_key); return a.error ? a : deleteSettlement(db, a, p_client_id); },

    costs_create_ledger: (db, { p_client_ref, p_title = '', p_people = [], p_entries = [], p_settlements = [], p_starts_on = null, p_ends_on = null, p_with_link = false }) => {
      if (!uid) return DENIED;
      if (!CID.test(String(p_client_ref || ''))) return { error: 'bad_ref' };
      if (String(p_title || '').length > 80) return { error: 'bad_title' };
      if (!Array.isArray(p_people) || p_people.length > 30 || (p_people.length && p_people.filter((p) => p.me).length !== 1)
        || p_people.some((p) => !nameOk(p.name) || !CID.test(String(p.ref || '')))) return { error: 'bad_people' };
      let L = db.ledgers.find((x) => x.owner === uid && x.client_ref === p_client_ref);
      const created = !L;
      if (!L) {
        L = { id: uuid(), owner: uid, client_ref: p_client_ref, title: String(p_title || ''), starts_on: p_starts_on, ends_on: p_ends_on, locked_at: null, rev: 1, created_at: now() };
        db.ledgers.push(L);
      }
      const map = {};
      for (const p of p_people) {
        let row = peopleOf(db, L.id).find((x) => x.client_ref === p.ref);
        if (!row) {
          row = { id: uuid(), ledger: L.id, name: nameOk(p.name), user_id: p.me ? uid : null, key: null, client_ref: p.ref, active: true };
          db.people.push(row);
        }
        map[p.ref] = row.id;
      }
      const me = peopleOf(db, L.id).find((x) => x.user_id === uid);
      const byRef = (r) => map[r] || null;
      for (const e of p_entries || []) {
        if (db.entries.some((x) => x.ledger === L.id && x.client_id === e.client_id)) continue;
        const shares = Object.fromEntries(Object.entries(e.shares || {}).map(([r, c]) => [byRef(r), c]));
        const out = putEntry(db, { L, person: me, owner: true }, { ...e, paid_by: byRef(e.paid_by), shares });
        if (out.error) return { error: 'bad_entries' };
      }
      for (const s of p_settlements || []) {
        const out = putSettlement(db, { L, person: me, owner: true }, { ...s, from_person: byRef(s.from_person), to_person: byRef(s.to_person) });
        if (out.error) return { error: 'bad_settlements' };
      }
      const link = created && p_with_link ? newLink(db, L) : null;
      return { ok: true, ledger: L.id, created, me: me?.id || null, people: map, rev: L.rev, link: link && !link.error ? link : null };
    },
    costs_member_open: (db, { p_ledger, p_since_rev = null }) => {
      const a = member(db, p_ledger); if (a.error) return a;
      if (p_since_rev != null && Number(p_since_rev) === a.L.rev) return { ok: true, unchanged: true, rev: a.L.rev };
      return snapshot(db, a.L, a.person, a.owner, true);
    },
    costs_member_put_entry: (db, { p_ledger, p_entry }) => { const a = member(db, p_ledger); return a.error ? a : putEntry(db, a, p_entry); },
    costs_member_delete_entry: (db, { p_ledger, p_client_id }) => { const a = member(db, p_ledger); return a.error ? a : deleteEntry(db, a, p_client_id); },
    costs_member_put_settlement: (db, { p_ledger, p_settlement }) => { const a = member(db, p_ledger); return a.error ? a : putSettlement(db, a, p_settlement); },
    costs_member_delete_settlement: (db, { p_ledger, p_client_id }) => { const a = member(db, p_ledger); return a.error ? a : deleteSettlement(db, a, p_client_id); },

    costs_create_link: (db, { p_ledger, p_expires_at = null }) => { const L = owned(db, p_ledger); return L ? newLink(db, L, p_expires_at) : DENIED; },
    costs_list_links: (db, { p_ledger }) => {
      const L = owned(db, p_ledger); if (!L) return DENIED;
      return { ok: true, links: db.links.filter((l) => l.ledger === L.id && !l.revoked_at).map(({ id, created_at, expires_at, last_used_at, uses }) => ({ id, created_at, expires_at, last_used_at, uses })) };
    },
    costs_revoke_link: (db, { p_ledger, p_link = null }) => {
      const L = owned(db, p_ledger); if (!L) return DENIED;
      const hit = db.links.filter((l) => l.ledger === L.id && !l.revoked_at && (!p_link || l.id === p_link));
      hit.forEach((l) => { l.revoked_at = now(); });
      return { ok: true, revoked: hit.length };
    },
    costs_rotate_link: (db, { p_ledger, p_link }) => {
      const L = owned(db, p_ledger); if (!L) return DENIED;
      db.links.filter((l) => l.ledger === L.id && l.id === p_link && !l.revoked_at).forEach((l) => { l.revoked_at = now(); });
      return newLink(db, L);
    },
    costs_set_locked: (db, { p_ledger, p_locked }) => {
      const L = owned(db, p_ledger); if (!L) return DENIED;
      L.locked_at = p_locked ? now() : null;
      return { ok: true, locked: Boolean(p_locked), rev: bump(L) };
    },
    costs_rename_ledger: (db, { p_ledger, p_title }) => {
      const L = owned(db, p_ledger); if (!L) return DENIED;
      const v = String(p_title ?? '');
      if (v.length > 80 || BAD_TEXT.test(v)) return { error: 'bad_title' };
      L.title = v;
      return { ok: true, title: v, rev: bump(L) };
    },
  };

  return async function rpc(name, args = {}) {
    const fn = fns[name];
    if (!fn) return { data: null, error: { code: 'PGRST202' } };
    const db = load();
    const out = fn(db, args);
    if (out === DENIED) return { data: null, error: { code: '42501' } };
    save(db);
    return { data: out, error: null };
  };
}

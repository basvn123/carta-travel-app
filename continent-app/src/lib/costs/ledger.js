/**
 * costs/ledger.js, one row shape for the three places a trip's costs can
 * live (K1 reel tabs v2, G15 phase 2, build-plan-costs.md section C): the
 * on-phone ledger (`extras.expenses`, lib/spend/model.js), the Friends
 * group ledger (migrations 058 and 077, auth/groupExpenses.js) and a link
 * ledger (migration 079, not applied yet). Pure: no React, no storage, no
 * network; every amount in whole euro cents.
 *
 * The canonical row is readSpend's shape plus three fields:
 *   about   which plan line the cost pays for (ABOUT keys below) or null
 *   by      who wrote it (a person id; 'me' for the traveller holding the phone)
 *   mirror  true on a phone copy of a group or link row (never in a balance)
 *
 * People are keyed by id in every back end: 'me' for you, crew ids (p0, p1)
 * on the phone, account uids in a group, person ids in a link ledger. Your
 * own uid or person id reads as 'me', so `mine` is always split.me.
 */
import { DAY_CATS, ME, readSpend, splitSum } from '../spend/model.js';

const int = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n)) : 0);

/** The plan line a cost can be about: the way there and home, a stop's bed, a leg between two stops. */
export const ABOUT = Object.freeze({
  travel: 'travel',
  stay: (destId) => `stay:${destId}`,
  leg: (fromId, toId) => `leg:${fromId}-${toId}`,
});

const ABOUT_RE = /^(travel|stay:[A-Za-z0-9_.:-]{1,60}|leg:[A-Za-z0-9_.:-]{1,60}-[A-Za-z0-9_.:-]{1,60})$/;

/** A valid `about` key or null (anything else is dropped, never guessed). */
export function cleanAbout(v) {
  const s = typeof v === 'string' ? v.trim() : '';
  return s.length <= 128 && ABOUT_RE.test(s) ? s : null;
}

/** Eight hex characters of a plan key (FNV-1a), the stable prefix of a row's client id. */
export function planTag(planKey) {
  let h = 0x811c9dc5;
  const s = String(planKey || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * The id a phone row carries into a shared ledger: `<8 hex of the plan>:<row id>`.
 * The same row always gives the same id, so a second send inserts nothing.
 */
export function clientIdOf(planKey, rowId) {
  return `${planTag(planKey)}:${String(rowId)}`.slice(0, 64);
}

/**
 * Shares that add up to `cents` exactly: each rounded to a whole cent, the
 * cents left over (or too many) on the largest share (owner rule: the
 * leftover cent goes to the largest line). Zero and negative shares drop.
 */
export function fitShares(split, cents) {
  const out = {};
  Object.entries(split || {}).forEach(([id, v]) => { const c = int(v); if (c > 0) out[id] = c; });
  const ids = Object.keys(out);
  if (!ids.length || int(cents) <= 0) return {};
  const diff = int(cents) - splitSum(out);
  if (diff) {
    const big = ids.reduce((a, id) => (out[id] > out[a] ? id : a), ids[0]);
    out[big] += diff;
    if (out[big] <= 0) return {};
  }
  return out;
}

/** An equal split over `ids`, adding up exactly; the leftover cents to the first ids in order. */
export function equalShares(cents, ids) {
  const list = [...new Set((ids || []).filter(Boolean))];
  const total = int(cents);
  if (!list.length || total <= 0) return {};
  const base = Math.floor(total / list.length);
  let rest = total - base * list.length;
  const out = {};
  list.forEach((id) => { out[id] = base + (rest > 0 ? 1 : 0); if (rest > 0) rest -= 1; });
  return out;
}

/** Rename keys through `map` (an id -> id function); a key it drops (null) makes the whole split null. */
function renameSplit(split, map) {
  const out = {};
  for (const [k, v] of Object.entries(split || {})) {
    const id = map(k);
    if (!id) return null;
    out[id] = (out[id] || 0) + int(v);
  }
  return out;
}

/**
 * A phone row as the canonical row, or null (memory rows, no amount).
 *   row      an `extras.expenses` row
 *   people   kasPeople()
 *   toEur    lib/currency toEur, for an old row with no cents
 */
export function fromPhone(row, people, toEur) {
  const r = readSpend(row, people, toEur);
  if (!r) return null;
  return { ...r, about: cleanAbout(row.about), by: row.by || ME, mirror: row.mirror === true, clientId: row.clientId || null };
}

/**
 * A group expense (fetchGroupLedger's shape, with 077's columns) as the
 * canonical row. Your uid reads as 'me'. 058 rows with no `shares` split
 * equally over `splitAmong`, the same cents settle.js splitCents gives
 * (ids in sorted order, the odd cents to the first), so a balance reads
 * the same as Settle up has always shown it.
 */
export function fromGroup(e, { me } = {}) {
  const cents = int(e?.amountCents);
  if (!e || cents <= 0) return null;
  const pid = (uid) => (uid && uid === me ? ME : uid || null);
  const shares = e.shares && typeof e.shares === 'object' && splitSum(e.shares) === cents ? e.shares : null;
  const raw = shares || equalShares(cents, [...new Set(e.splitAmong || [])].sort());
  const split = renameSplit(raw, pid) || {};
  const rate = Number(e.rate) > 0 ? Number(e.rate) : 1;
  const amount = Number(e.amountOrig) > 0 ? Number(e.amountOrig) : cents / 100;
  return {
    id: String(e.id), desc: e.description || '', cat: DAY_CATS.includes(e.category) ? e.category : 'other',
    date: e.spentOn || (e.createdAt ? String(e.createdAt).slice(0, 10) : null),
    currency: e.currency || 'EUR', amount, rate, cents, src: 'hand', photoId: null,
    payer: pid(e.paidBy), split, mine: int(split[ME]), priv: false, legacy: false,
    about: cleanAbout(e.about), by: pid(e.createdBy), mirror: false, clientId: e.clientId || null,
  };
}

/**
 * A link ledger entry (079's `costs_open` jsonb) as the canonical row; your
 * person id reads as 'me'. Shares that do not add up are refused (null).
 */
export function fromLink(e, { me } = {}) {
  const cents = int(e?.amount_cents);
  if (!e || cents <= 0) return null;
  const pid = (id) => (id && id === me ? ME : id || null);
  if (!e.shares || splitSum(e.shares) !== cents) return null;
  const split = renameSplit(e.shares, pid);
  if (!split) return null;
  return {
    id: String(e.id), desc: e.description || '', cat: DAY_CATS.includes(e.category) ? e.category : 'other',
    date: e.spent_on || null, currency: e.currency || 'EUR',
    amount: Number(e.amount_orig) > 0 ? Number(e.amount_orig) : cents / 100,
    rate: Number(e.rate) > 0 ? Number(e.rate) : 1, cents, src: 'hand', photoId: null,
    payer: pid(e.paid_by), split, mine: int(split[ME]), priv: false, legacy: false,
    about: cleanAbout(e.about), by: pid(e.created_by_person), mirror: false, clientId: e.client_id || null,
  };
}

/**
 * The phone's read-only copy of a shared row (a v2 row flagged `mirror`), so
 * Spent today, Your Europe and the year card keep reading `extras.expenses`
 * offline. kasBalances never counts it; the shared ledger is the truth.
 */
export function toPhone(row) {
  return {
    id: `m:${row.id}`, v: 2, mirror: true, desc: row.desc, amount: row.amount, currency: row.currency,
    rate: row.rate || 1, cents: row.cents, date: row.date, cat: row.cat, src: 'hand',
    payer: row.payer, split: { ...row.split }, mineCents: int(row.split?.[ME]), priv: false,
    ...(row.about ? { about: row.about } : {}), by: row.by || null,
    paidBy: 0, sharers: null,
  };
}

/**
 * A canonical row as a group_trip_expenses insert (058 plus 077's columns).
 *   uidOf(personId)  the account uid of a person ('me' gives yours), null when they have none
 * -> { payload } or { unmapped: [personId] } (a person with no account stops the move)
 */
export function toGroup(row, { clientId, uidOf }) {
  const ids = [...new Set([row.payer, ...Object.keys(row.split || {})].filter(Boolean))];
  const unmapped = ids.filter((id) => !uidOf(id));
  if (unmapped.length) return { unmapped };
  const shares = renameSplit(fitShares(row.split, row.cents), uidOf);
  return {
    payload: {
      paid_by: uidOf(row.payer),
      amount_cents: int(row.cents),
      description: String(row.desc || '').trim().slice(0, 80),
      split_among: Object.keys(shares),
      shares,
      currency: /^[A-Z]{3}$/.test(row.currency || '') ? row.currency : 'EUR',
      amount_orig: Number(row.amount) > 0 ? Math.round(Number(row.amount) * 100) / 100 : null,
      rate: Number(row.rate) > 0 ? Number(row.rate) : null,
      category: DAY_CATS.includes(row.cat) ? row.cat : 'other',
      client_id: clientId,
      spent_on: /^\d{4}-\d{2}-\d{2}$/.test(row.date || '') ? row.date : null,
      ...(row.about ? { about: row.about } : {}),
    },
  };
}

/** A canonical row as a link ledger entry for 079's `costs_put_entry` (person ids as they are; 'me' through `meId`). */
export function toLink(row, { clientId, meId }) {
  const pid = (id) => (id === ME ? meId : id);
  return {
    client_id: clientId,
    paid_by: pid(row.payer),
    amount_cents: int(row.cents),
    description: String(row.desc || '').trim().slice(0, 80),
    shares: renameSplit(fitShares(row.split, row.cents), pid),
    currency: row.currency || 'EUR',
    amount_orig: Number(row.amount) > 0 ? Number(row.amount) : null,
    rate: Number(row.rate) > 0 ? Number(row.rate) : null,
    category: DAY_CATS.includes(row.cat) ? row.cat : 'other',
    about: row.about || null,
    spent_on: row.date || null,
  };
}

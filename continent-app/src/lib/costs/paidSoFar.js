/**
 * costs/paidSoFar.js, the one "Paid so far" (K1 reel tabs v2, G15 phase 2,
 * build-plan-costs.md section C). The plan knows prices the traveller typed
 * as paid (their own flight fare, a bed they priced, bookedReceipt.js); the
 * ledger knows costs with a payer. This adds the two and never counts a
 * cost twice. Pure, node tested (tests/costsPaidSoFar.test.mjs).
 *
 * The rule: each plan line has one key (ledger.js ABOUT). If any ledger row
 * is `about` that key, the line's paid figure is the sum of those rows and
 * the plan's own price for the line is left out; otherwise it is the plan's
 * own paid price, with no payer. One source a key, never both. Rows with no
 * `about` add under their category. A line with no figure is "Not yet" and
 * is in no sum. Every figure is whole cents; the lines add up to `paidCents`
 * exactly (no Rounding line, owner 2026-12-02).
 */
import { costTiles } from '../price/tiles.js';
import { cleanAbout } from './ledger.js';

const cents = (eur) => (Number.isFinite(Number(eur)) ? Math.round(Number(eur) * 100) : 0);

/** The plan's own paid prices by key, in cents for the group: travel and each stay the traveller priced. */
function planPaid(priced) {
  const out = [];
  const stays = new Map();
  if (!priced?.parts) return out;
  if (priced.flight?.own && !priced.flight?.driving && Number(priced.parts.travel) > 0) {
    out.push({ key: 'travel', cents: cents(priced.parts.travel) });
  }
  (priced.stayCosts || []).forEach((s, i) => {
    const id = priced.stopDetails?.[i]?.destinationId;
    if (s?.ownAccom && id && Number(s.accomTotal) > 0) stays.set(id, (stays.get(id) || 0) + cents(s.accomTotal));
  });
  // One line a town, both visits in it: a ledger row says which town it is about, not which visit.
  stays.forEach((c, id) => out.push({ key: `stay:${id}`, cents: c }));
  return out;
}

/** Group cents as one person's, the way the plan divides a total by the party (whole cents). */
const perHead = (c, head) => Math.round(c / Math.max(1, head));

/**
 * What is paid so far, against the estimate.
 *   priced   quoteTrip()'s result (or null: the ledger alone)
 *   rows     canonical ledger rows (ledger.js), one back end's; mirror rows are skipped
 *   unit     'group' (every row's whole cost) or 'person' (your share: `mine`, plan figures over the party)
 *   head     the party size, for 'person'
 * -> { paidCents, estimateCents, notYet: [tile key],
 *      lines: [{ key, paidCents, source: 'ledger' | 'plan', payers: [id], rowIds: [id] }] }
 * `estimateCents` is null when the plan has no total.
 */
export function paidSoFar(priced, rows, { unit = 'group', head = 1 } = {}) {
  const person = unit === 'person';
  const live = (rows || []).filter((r) => r && !r.mirror && Number(r.cents) > 0);
  const lines = new Map();
  const line = (key) => {
    if (!lines.has(key)) lines.set(key, { key, paidCents: 0, source: 'ledger', payers: [], rowIds: [] });
    return lines.get(key);
  };
  // The ledger: a row about a plan line under that key, else under its category.
  live.forEach((r) => {
    const about = cleanAbout(r.about);
    const l = line(about || `cat:${r.cat || 'other'}`);
    l.paidCents += person ? Math.round(Number(r.mine) || 0) : Math.round(Number(r.cents));
    if (r.payer && !l.payers.includes(r.payer)) l.payers.push(r.payer);
    l.rowIds.push(r.id);
  });
  // The plan's own paid price, only for a key no row is about.
  planPaid(priced).forEach((p) => {
    if (lines.has(p.key)) return;
    lines.set(p.key, { key: p.key, paidCents: person ? perHead(p.cents, head) : p.cents, source: 'plan', payers: [], rowIds: [] });
  });
  const out = [...lines.values()].filter((l) => l.paidCents > 0 || l.rowIds.length);
  const total = Number.isFinite(priced?.grandTotal) ? cents(priced.grandTotal) : null;
  let notYet = [];
  try { notYet = priced?.parts ? costTiles(priced).filter((x) => x.missing).map((x) => x.key) : []; } catch { notYet = []; }
  return {
    paidCents: out.reduce((n, l) => n + l.paidCents, 0),
    estimateCents: total == null ? null : (person ? perHead(total, head) : total),
    notYet,
    lines: out,
  };
}

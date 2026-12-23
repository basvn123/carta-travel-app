/**
 * costs/costsView.js, what the trip's Costs tab prints (K1 reel tabs v2,
 * G15 phase 2, build-plan-costs.md commit 3). Pure, node tested
 * (tests/costsView.test.mjs). Every figure is whole euro cents.
 *
 * One list holds the estimate and what was really paid: a line for each
 * part of the plan (getting there, the beds, food, getting around), with
 * what the ledger or the plan says is paid on it, then a line for each kind
 * of cost the plan does not estimate (tickets, other). The estimates are
 * rounded so they add up to the trip's own total; the cent that is left
 * goes to the largest line, so no "Rounding" line is ever needed (owner,
 * 2026-12-02).
 */
import { costTiles, tileNotYet } from '../price/tiles.js';

/** Which plan part a paidSoFar line belongs to. */
export function partOf(key) {
  if (key === 'travel') return 'travel';
  if (key.startsWith('stay:')) return 'stay';
  if (key.startsWith('leg:') || key === 'cat:transport') return 'around';
  if (key === 'cat:food') return 'food';
  if (key === 'cat:activities') return 'activities';
  return 'other';
}

/**
 * Whole-cent parts that add up to `total` cents: each rounded, the few cents
 * the rounding leaves on the largest. A gap wider than rounding (a part of
 * the total no line holds) is left alone, never hidden in a line.
 */
export function fitCents(parts, total) {
  const out = parts.map((v) => (Number.isFinite(v) ? Math.round(v) : null));
  if (!Number.isFinite(total)) return out;
  const known = out.map((v, i) => (v == null ? -1 : i)).filter((i) => i >= 0);
  if (!known.length) return out;
  const left = Math.round(total) - known.reduce((s, i) => s + out[i], 0);
  if (Math.abs(left) > known.length) return out;
  const big = known.reduce((a, i) => (parts[i] > parts[a] ? i : a), known[0]);
  out[big] += left;
  return out;
}

/**
 * The Costs list.
 *   priced   quoteTrip()'s result, or null
 *   psf      paidSoFar()'s result in the same unit
 *   div      1 for the group, the party size for a person
 * -> [{ key, estCents | null, paidCents, payers, rowIds, notYet, empty, source }]
 * A line with no estimate and nothing paid is left out; Not yet is in no sum.
 */
export function costLines(priced, psf, { div = 1 } = {}) {
  const tiles = costTiles(priced);
  const total = Number.isFinite(priced?.grandTotal) ? (priced.grandTotal * 100) / div : null;
  const raw = tiles.map((x) => (tileNotYet(x) || x.empty ? null : (x.eur * 100) / div));
  const est = fitCents(raw, total);
  const paid = {};
  (psf?.lines || []).forEach((l) => {
    const k = partOf(l.key);
    const p = paid[k] || (paid[k] = { paidCents: 0, payers: [], rowIds: [], source: l.source });
    p.paidCents += l.paidCents;
    l.payers.forEach((id) => { if (!p.payers.includes(id)) p.payers.push(id); });
    p.rowIds.push(...l.rowIds);
    if (l.source === 'ledger') p.source = 'ledger';
  });
  const none = { paidCents: 0, payers: [], rowIds: [], source: null };
  const lines = tiles.map((x, i) => ({
    key: x.key, estCents: est[i], notYet: tileNotYet(x), empty: x.empty && !tileNotYet(x), driving: x.driving, ...(paid[x.key] || none),
  }));
  ['activities', 'other'].forEach((k) => { if (paid[k]) lines.push({ key: k, estCents: null, notYet: false, empty: false, ...paid[k] }); });
  return lines.filter((l) => l.estCents != null || l.paidCents > 0 || l.notYet);
}

/**
 * One person's sums behind their balance, as the person sheet prints them:
 * what they paid, their part of the shared costs, transfers they sent and
 * got. `net` is kasBalances' figure for them (paid - part + sent - got).
 */
export function personSums(rows, settled, id) {
  let paidCents = 0;
  let partCents = 0;
  (rows || []).forEach((r) => {
    if (r.priv || r.legacy || r.mirror || !r.payer) return;
    if (r.payer === id) paidCents += r.cents;
    partCents += Math.round(Number(r.split?.[id]) || 0);
  });
  let sentCents = 0;
  let gotCents = 0;
  (settled || []).forEach((s) => {
    const c = Math.round(Number(s?.cents) || 0);
    if (c <= 0 || s.from === s.to) return;
    if (s.from === id) sentCents += c;
    if (s.to === id) gotCents += c;
  });
  return { paidCents, partCents, sentCents, gotCents, net: paidCents - partCents + sentCents - gotCents };
}

/** A balance's sign and word key: 'plus' gets money back, 'minus' owes, 'even'. */
export function balanceSide(cents) {
  if (!Number.isFinite(cents) || Math.round(cents) === 0) return 'even';
  return cents > 0 ? 'plus' : 'minus';
}

/** Whether a trip is under way on `todayIso` (start and end inclusive). */
export function underWay(startIso, endIso, todayIso) {
  if (!startIso || !endIso || !todayIso) return false;
  return startIso <= todayIso && todayIso <= endIso;
}

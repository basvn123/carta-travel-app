/**
 * Your Europe's statistics in numbers (K1, owner 2026-12-10, comp v2 B):
 * what the trips cost for one year or all, and the busiest year. Pure, so
 * the Statistics sheet and its row on Your Europe read the same figures.
 */

/** The categories a memory and the road ledger hold; anything else is Other. */
const COST_CATS = ['flights', 'stay', 'food', 'transport', 'activities', 'other'];
/** Whole euros that add up to `total` exactly: each part rounded, the euro
 *  left over goes to the largest part (honest numbers, no rounding line). */
function wholeParts(parts, total) {
  const out = parts.map((p) => ({ ...p, e: Math.round(p.v) }));
  const left = total - out.reduce((n, p) => n + p.e, 0);
  if (out.length && left) out.reduce((m, p) => (p.v > m.v ? p : m), out[0]).e += left;
  return out;
}

/**
 * What the trips cost, for one year (or all) and per day or per trip: the
 * trips of that year dearest first, their plain average, the picked trip
 * (the dearest unless one is picked), how far it is from the average, and
 * its parts, at most three (the two largest named ones and the rest as
 * Other), in whole euros that add up, each with its difference from the
 * average trip's same part. A year without spending gives no rows.
 *   trips  [{ id, title, year, nights, spendPP, spendByCat, ... }]
 */
export function costView({ trips = [], year = null, per = 'day', pick = '' }) {
  const rows = trips.filter((x) => year == null || x.year === year).map((x) => {
    const d = per === 'day' ? Math.max(1, x.nights) : 1;
    const by = {};
    Object.entries(x.spendByCat || {}).forEach(([k, v]) => {
      const cat = COST_CATS.includes(k) ? k : 'other';
      if (Number(v) > 0) by[cat] = (by[cat] || 0) + Number(v) / d;
    });
    return { x, v: x.spendPP / d, by };
  }).sort((a, b) => b.v - a.v);
  if (!rows.length) return { rows, avg: null, sel: null, dv: 0, parts: [] };
  const avg = rows.reduce((s, r) => s + r.v, 0) / rows.length;
  const sel = rows.find((r) => r.x.id === pick) || rows[0];
  const selE = Math.round(sel.v);
  const ranked = Object.entries(sel.by).map(([cat, v]) => ({ cat, v })).sort((a, b) => b.v - a.v);
  let groups = ranked;
  if (ranked.length > 3) {
    const top = ranked.filter((p) => p.cat !== 'other').slice(0, 2);
    const rest = ranked.filter((p) => !top.includes(p));
    groups = [...top, { cat: 'other', v: rest.reduce((s, p) => s + p.v, 0), rest: rest.map((p) => p.cat) }];
  }
  const avgOf = (p) => {
    const cats = p.rest || [p.cat];
    return Math.round(rows.reduce((k, r) => k + cats.reduce((m, c) => m + (r.by[c] || 0), 0), 0) / rows.length);
  };
  const parts = wholeParts(groups, selE).map((p) => ({ ...p, d: p.e - avgOf(p) }));
  return { rows, avg, sel, dv: selE - Math.round(avg), parts };
}

/** The year with the most nights; a tie goes to the later year. */
export function busiestYear(bars = []) {
  return bars.reduce((a, b) => (a == null || b.nights >= a.nights ? b : a), null)?.year ?? null;
}

/**
 * price/extras.js, the traveller's own extras (K1 round 4, decision-b.md
 * section 3, owner note 63 d): what a travel style adds on top of the
 * engine's estimate. Two figures the traveller sets, never estimates (no
 * source gives an honest souvenir figure per place, explore-estimate.md):
 *
 *   souvenirs   euros a person for the whole trip (gifts, things to take
 *               home): 0, 25, 50, 100 or the traveller's own whole number
 *   buffer_pct  room for the unexpected, a percent of the parts: 0, 5, 10
 *               or 15 (the budget search's buffer, lib/budgetSearch.js)
 *
 * Both are lines of kind 'yours' wherever a price is built: the day row
 * (priceDay.js: souvenirs spread over the nights, the margin on the day's
 * parts), the place's stay (nights.js), the trip (trip.js parts) and the
 * style's own figure (styleDay.js). With 0 and 0 there is no line anywhere
 * and every price is what it was. Plain JS, no React.
 */

export const SOUVENIR_STEPS = Object.freeze([0, 25, 50, 100]);
export const BUFFER_STEPS = Object.freeze([0, 5, 10, 15]);
/** The highest own amount a person (euros for a trip). */
export const SOUVENIR_MAX = 5000;

export const NO_EXTRAS = Object.freeze({ souvenirs: 0, buffer_pct: 0 });

/** The extras made safe: a whole euro amount from 0 to SOUVENIR_MAX and one
 *  of BUFFER_STEPS; anything else is 0. */
export function normalizeExtras(raw) {
  if (!raw || typeof raw !== 'object') return { ...NO_EXTRAS };
  const n = Math.round(Number(raw.souvenirs));
  const souvenirs = Number.isFinite(n) ? Math.min(SOUVENIR_MAX, Math.max(0, n)) : 0;
  const b = Number(raw.buffer_pct);
  return { souvenirs, buffer_pct: BUFFER_STEPS.includes(b) ? b : 0 };
}

/** Whether the extras add anything at all. */
export function hasExtras(raw) {
  const x = normalizeExtras(raw);
  return x.souvenirs > 0 || x.buffer_pct > 0;
}

const cents = (v) => Math.round(v * 100) / 100;

/**
 * The two extras for a sum of parts, in whole cents:
 *   souvenirsEur   the souvenirs for `people` over `share` of the trip (1 for
 *                  the whole trip, 1 / nights for a day)
 *   marginEur      buffer_pct of (parts + souvenirs)
 * Each is 0 when not set. The caller adds them as their own lines, so the
 * lines and the total agree to the cent.
 */
export function extrasFor(raw, partsEur, { people = 1, share = 1 } = {}) {
  const x = normalizeExtras(raw);
  const souvenirsEur = x.souvenirs > 0 ? cents(x.souvenirs * Math.max(1, people) * share) : 0;
  const base = (Number.isFinite(partsEur) ? partsEur : 0) + souvenirsEur;
  const marginEur = x.buffer_pct > 0 ? cents(base * x.buffer_pct / 100) : 0;
  return { souvenirsEur, marginEur };
}

/**
 * Whole units that add up to `total` (rounded): each part rounded, and what
 * the rounding leaves goes to the largest part, so a line of figures never
 * needs a "Rounding" line (the costs view's fitCents rule, owner 2026-12-02).
 * A gap wider than rounding is left alone, never hidden in a part.
 */
export function fitWhole(parts, total) {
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

/**
 * A country's best months (engine E5, ROADMAP G4, judgement B1): one answer for
 * every screen that names them. The country page counted votes, the compare
 * sheet read the researched list and Help me choose averaged the month score,
 * so Italy was May, or May and September, or four months.
 *
 *   countryMonths(rows, opts)   { scores, best } from the places' month scores,
 *                               for what the traveller asked (monthScore.js opts)
 *   countryBest(rows)           the best months for anyone, or null: then the
 *                               screen keeps the answer it had
 *   withCountryMonths(rec, country, destinations)
 *                               a country_insights record with those months in it
 */
import { isOn } from './flags.js';
import { monthScores, monthWord } from './monthScore.js';
import { isGateway } from './rating.js';

/**
 * The country's months from the one month score (E5, F-3): the mean over its
 * places for what the traveller asked, set against the country's own top month.
 * null when no place carries a monthly climate.
 */
export function countryMonths(rows, opts) {
  const sum = Array(12).fill(0);
  let n = 0;
  for (const d of rows) {
    const s = monthScores(d, opts);
    if (!s) continue;
    n += 1;
    for (let i = 0; i < 12; i += 1) sum[i] += s[i];
  }
  const top = Math.max(...sum);
  if (!n || !(top > 0)) return null;
  const scores = sum.map((x) => x / top);
  return { scores, best: scores.map((x, i) => (monthWord(x) === 'best' ? i + 1 : 0)).filter(Boolean) };
}

/**
 * Null while E5 is old, and while a part of the country's files is still on its
 * way: a light record names its months but has no scores, and the mean of the
 * few places that landed first would change under the reader's eyes.
 */
export function countryBest(rows) {
  if (!isOn('E5')) return null;
  const towns = rows.filter((d) => d && !isGateway(d));
  if (towns.some((d) => d.climate?.best?.length && !monthScores(d))) return null;
  return countryMonths(towns)?.best ?? null;
}

/**
 * The researched record as a screen should show it. Its sentence argues for its
 * own months ("June and September are ideal for Alpine hiking"), so it stays
 * only while it covers every month named above it. The same record comes back
 * while E5 is old or the country has no scored places.
 */
export function withCountryMonths(rec, country, destinations) {
  if (!rec || !isOn('E5')) return rec;
  const best = countryBest(Object.values(destinations || {}).filter((d) => d?.country === country));
  if (!best) return rec;
  const covered = best.every((m) => (rec.best_months || []).includes(m));
  return { ...rec, best_months: best, best_time_note: covered ? rec.best_time_note : null };
}

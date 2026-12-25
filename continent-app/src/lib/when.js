// T649: the traveller's "when", read in ONE place.
//
// The settings line holds three kinds of answer (exact dates, a month, any
// time) and the Explore month filter (xm) can set a month of its own. Every
// surface that speaks of "the month" (the Crowds stat, the Explore quiet flag,
// the month fact, the rails) reads it through resolveWhen(), never from
// departDate directly, so two screens cannot disagree about the month.
//
//   { kind: 'exact', month, months }  exact dates: month is the start month;
//                                     months holds every month the trip touches
//   { kind: 'month', month, months }  a month picked (dateFlex 'month' or xm)
//   { kind: 'any',   month: null, months: [] }  no month: the yearly pattern
//
// Dates without a second day read as 'any', as the price reads them
// (lib/settings/model.js datesOk): a screen that named the month while the
// price beside it was the year's said two things (F-17).
//
// Viantra's own default dates are not the traveller's choice: they read as 'any'
// (carta-design "Month": a month is shown only when the traveller has one).

const monthOfIso = (iso) => {
  const m = /^\d{4}-(\d{2})/.exec(String(iso || ''));
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= 12 ? n : null;
};

/** Every month from one ISO date to a later one, in travel order, each once. */
function monthsBetween(from, to) {
  const at = (iso) => Number(String(iso).slice(0, 4)) * 12 + monthOfIso(iso) - 1;
  const n = Math.min(12, at(to) - at(from) + 1);
  return Array.from({ length: n }, (_, k) => ((at(from) + k) % 12) + 1);
}

const ANY = Object.freeze({ kind: 'any', month: null, months: Object.freeze([]) });

/**
 * @param {object} s  { dateFlex, departDate, returnDate, ownDates, xm }
 *   xm is the Explore month filter (1 to 12); when set it wins.
 */
export function resolveWhen(s = {}) {
  const xm = Number(s.xm);
  if (Number.isInteger(xm) && xm >= 1 && xm <= 12) return { kind: 'month', month: xm, months: [xm] };
  if (s.dateFlex === 'any') return ANY;
  const start = monthOfIso(s.departDate);
  if (!start) return ANY;
  if (s.dateFlex === 'month') return { kind: 'month', month: start, months: [start] };
  if (!s.ownDates) return ANY;
  if (!monthOfIso(s.returnDate) || String(s.returnDate) <= String(s.departDate)) return ANY;
  return { kind: 'exact', month: start, months: monthsBetween(s.departDate, s.returnDate) };
}

/**
 * The Explore month filter (xm) from a query string ("?tab=map&xm=11"), or
 * null. The destination page reads it here so it follows the filter the
 * reader came from (ExploreTab keeps xm in the URL).
 */
export function xmFromSearch(search) {
  try {
    const n = Number(new URLSearchParams(search || '').get('xm'));
    return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
  } catch { return null; }
}

/** The single month the traveller has (the start month), or null. This is the
 *  value App.jsx publishes as travelMonth. */
export const whenMonth = (w) => (w && w.kind !== 'any' ? w.month : null);

/**
 * The month a per-month series should be read at: the one month, or for a
 * trip spanning several the busiest of them by `share` (crowd share), else the
 * first. Null for 'any'.
 */
export function busiestMonth(w, share) {
  if (!w || w.kind === 'any' || !w.months.length) return null;
  if (w.months.length === 1 || !Array.isArray(share)) return w.months[0];
  return w.months.reduce((best, m) => ((share[m - 1] ?? -1) > (share[best - 1] ?? -1) ? m : best), w.months[0]);
}

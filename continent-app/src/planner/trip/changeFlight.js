/**
 * The flights Change flight offers for one way (T840, owner board panel 6):
 * every flight of the day the live search answered, that fits the trip's
 * flight preferences, cheapest first, each priced for the party the way the
 * trip prices it (legCost plus a baby's lap fee) and against the flight the
 * trip is priced on now. Pure, so the node tests hold it.
 *
 *   answer    the /api/flights answer for that day ({ flights }) or null
 *   current   priced.cartaFlight[dir] (a leg with its cost) or null
 *   prefs     { direct, after, before } or null
 *   party     { paying, babies, bagKey }
 *   by        'total' (the planner: what the trip pays) or 'fare' (the
 *             flights screen, G12 D10: rows show the fare, so they sort on
 *             it; a list sorted on a figure it does not show looks unsorted)
 *
 * Returns { rows, known } where a row is { leg, total, delta, current } and
 * `known` is false when only the priced flight is known (no live answer).
 */
import { fitsPrefs, legCost, sweptDay } from '../../lib/flights/flights.js';
import { BABY_LAP_FEE_LEG } from '../../lib/party.js';
import { sameFlight } from '../../lib/flights/flightChoices.js';

const r2 = (n) => Math.round(n * 100) / 100;

export function flightRows({ answer = null, current = null, prefs = null, party = {}, by = 'total' } = {}) {
  const { paying = 1, babies = 0, bagKey } = party;
  const lap = babies * BABY_LAP_FEE_LEG;
  const now = current?.cost?.total ?? null;
  const flights = Array.isArray(answer?.flights) ? answer.flights : null;
  if (!flights) {
    return { rows: current ? [{ leg: current, total: now, delta: 0, current: true }] : [], known: false };
  }
  const rows = flights
    .filter((f) => Number.isFinite(f.price) && fitsPrefs(f, prefs))
    .map((f) => {
      const isCurrent = sameFlight(f, current);
      const total = isCurrent && Number.isFinite(now) ? now : r2(legCost(f, { paying, bagKey }).total + lap);
      return { leg: f, total, delta: Number.isFinite(now) ? r2(total - now) : null, current: isCurrent };
    })
    .sort(by === 'fare'
      ? (a, b) => a.leg.price - b.leg.price || String(a.leg.dep).localeCompare(String(b.leg.dep))
      : (a, b) => a.total - b.total);
  return { rows, known: true };
}

/**
 * K1 Reizen round 2 (L7, comp v6 Flight): the sweep's days around the trip's
 * day for one way, for the sheet's strip. Each day is the sweep's own: a
 * fresh fare a seat (`price`), 'none' when the sweep found no flight that
 * day, or 'unknown' when it has not searched it (or the fare is too old),
 * never a guess. `ok` is false for a day the trip cannot move to (before
 * `minDate`, after `maxDate`).
 *
 *   file    the home airport's swept file ({ from, to, back })
 *   dir     'out' | 'back'
 *   query   the way's live query { o, d, date } (date = the trip's day)
 *   spread  days either side (2: five days)
 */
const DAY = 86400000;
export const shiftIso = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

export function sweptStrip({ file = null, dir = 'out', query = null, spread = 2, minDate = '', maxDate = '', now = Date.now() } = {}) {
  if (!query?.date) return [];
  const airport = dir === 'back' ? query.o : query.d;
  const days = [];
  for (let k = -spread; k <= spread; k++) {
    const date = shiftIso(query.date, k);
    const leg = file ? sweptDay(file, dir, airport, date, now) : undefined;
    days.push({
      date, shift: k,
      leg: leg || null,
      price: leg ? leg.price : null,
      state: leg ? 'fare' : leg === null ? 'none' : 'unknown',
      ok: (!minDate || date >= minDate) && (!maxDate || date <= maxDate),
    });
  }
  return days;
}

/** The strip's cheapest day that a trip may move to, when it beats the trip's own day's fare; else null. */
export function cheaperDay(strip) {
  const own = strip.find((d) => d.shift === 0);
  if (!own || !Number.isFinite(own.price)) return null;
  const best = strip.filter((d) => d.ok && d.shift !== 0 && Number.isFinite(d.price))
    .reduce((a, d) => (!a || d.price < a.price ? d : a), null);
  return best && best.price < own.price ? { ...best, saving: own.price - best.price } : null;
}

/**
 * The flights the sheet lists for one day, cheapest seat first: every live
 * flight of that day that fits the preferences, the sweep's flight of that
 * day when the live list does not hold it, and on the trip's own day the
 * flight the trip is priced on. A row: { leg, current, source }.
 */
export function dayFlights({ answer = null, swept = null, current = null, prefs = null } = {}) {
  const rows = [];
  const has = (f) => rows.some((r) => sameFlight(r.leg, f));
  const live = Array.isArray(answer?.flights) ? answer.flights : [];
  for (const f of live) {
    if (Number.isFinite(f.price) && fitsPrefs(f, prefs) && !has(f)) rows.push({ leg: f, current: sameFlight(f, current), source: 'live' });
  }
  if (swept && Number.isFinite(swept.price) && fitsPrefs(swept, prefs) && !has(swept)) rows.push({ leg: swept, current: sameFlight(swept, current), source: 'swept' });
  if (current && Number.isFinite(current.price) && !has(current)) rows.push({ leg: current, current: true, source: current.source || 'live' });
  return rows.sort((a, b) => a.leg.price - b.leg.price || String(a.leg.dep).localeCompare(String(b.leg.dep)));
}

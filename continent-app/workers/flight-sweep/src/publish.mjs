/**
 * The file the app reads for one home airport: data/flights/{IATA}.json (T514).
 *
 *   { v: 1, from: "BRU", checked: "2026-10-21T21:07:00Z",
 *     to:   { BCN: { "2026-11-18": [87, "VY", "21:55", "23:59", 0, 29355847] } },
 *     back: { BCN: { "2026-11-25": [64, "FR", "06:30", "08:40", 0, 29355901] } } }
 *
 * `to` is the way out from the home airport, `back` the way home to it, so a
 * home airport's one file prices a whole return trip and the app never has
 * to fetch a second file per destination.
 * Per day: the cheapest flight's price (EUR, one adult, one way), airline
 * IATA code, local departure and arrival, number of stops and the minute it
 * was checked (minutes since 1970), then the tier whose age limit it keeps
 * (E4d: 'n' near, 'f' far, 'l' late). Documented in docs/SCHEMA.md.
 *
 * A day Google itself says has no flight stands apart, with its own check
 * minute and tier, so it ages like a fare:
 *     none: { to: { BCN: { "2026-11-19": [29355847, "n"] } }, back: { } }
 * l9 (2026-12-24): it was a null among the fares, and 10 of 33 of those we
 * asked again were failed pages, 5 had a flight. A row from before the proof
 * existed has no NONE_FLIGHT mark and is left out: not checked.
 */

import { DENSE_NEAR, FAST_UNTIL, km } from './plan.mjs';
import PRICING from '../../../config/pricing.json' with { type: 'json' };

export const FILE_VERSION = 1;

/**
 * The publish gate (T645). A one-way cheapest fare above this ceiling for the
 * route's distance, or at or below zero, is a parsing slip (cents read as
 * euros, a currency other than EUR), not a price: the day is left out of the
 * file, as if not searched, so the app shows no price rather than a wrong one.
 * Moves to config/pricing.json in F3.
 */
// T693: config/pricing.json gate.sweep, the one copy app and pipeline read.
const SWEEP = PRICING.rules['gate.sweep'].value;
export const PRICE_CEILING = {
  base: SWEEP.ceiling_base_eur, perKm: SWEEP.ceiling_per_km_eur,
  min: SWEEP.ceiling_min_eur, noDistance: SWEEP.ceiling_no_distance_eur,
};
export const ROUTE_MOVE = SWEEP.route_move;

const distance = (a, b) => (a && b ? km(a, b) : null);

/** True when a price is a believable one-way fare for that distance (km or null). */
export function priceOk(price, distance) {
  if (!(price > 0)) return false;
  const cap = distance == null ? PRICE_CEILING.noDistance
    : Math.max(PRICE_CEILING.min, PRICE_CEILING.base + PRICE_CEILING.perKm * distance);
  return price <= cap;
}

/** fares.flight_no of a day proven to have no flight (price NULL). */
export const NONE_FLIGHT = 'NONE';

/** The tier whose age limit a check keeps, by how far ahead the day was then. */
export function tierOf(date, checkedSec) {
  const ahead = (Date.parse(`${date}T00:00:00Z`) / 1000 - checkedSec) / 86400;
  if (ahead <= DENSE_NEAR) return 'n';
  return ahead <= FAST_UNTIL ? 'f' : 'l';
}

const minuteOf = (r) => Math.floor(r.checked / 60);
const day = (r) => [r.price, r.airline, r.dep, r.arr, r.stops, minuteOf(r), tierOf(r.date, r.checked)];

/**
 * out:  D1 rows {dest, date, price, airline, dep, arr, stops, checked} from the origin
 * back: D1 rows {origin, date, ...} into the origin
 * airports: {IATA: [lat, lon]} from _routes.json, for the price ceiling
 * stats: an object that gets `rejected`, the number of days left out
 */
export function buildFile(origin, out, checkedIso, back = [], airports = null, stats = null) {
  const to = {};
  const home = {};
  let rejected = 0;
  const none = { to: {}, back: {} };
  const keep = (r, other, way) => {
    if (r.price == null) {
      if (r.flight_no === NONE_FLIGHT) (none[way][other] ||= {})[r.date] = [minuteOf(r), tierOf(r.date, r.checked)];
      return false;
    }
    const ok = priceOk(r.price, airports ? distance(airports[origin], airports[other]) : null);
    if (!ok) rejected += 1;
    return ok;
  };
  for (const r of out) if (keep(r, r.dest, 'to')) (to[r.dest] ||= {})[r.date] = day(r);
  for (const r of back) if (keep(r, r.origin, 'back')) (home[r.origin] ||= {})[r.date] = day(r);
  if (stats) stats.rejected = (stats.rejected || 0) + rejected;
  return { v: FILE_VERSION, from: origin, checked: checkedIso, to, back: home, none };
}

const medianOf = (xs) => {
  const s = xs.filter((x) => x > 0).sort((a, b) => a - b);
  if (!s.length) return null;
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/**
 * Report, not block: routes out of one airport whose median price moved more
 * than ROUTE_MOVE between the published file and the new one. [{dest, old, new}]
 */
export function routeMoves(prevFile, nextFile, limit = ROUTE_MOVE) {
  const moves = [];
  for (const [dest, days] of Object.entries(nextFile?.to || {})) {
    const old = medianOf(Object.values(prevFile?.to?.[dest] || {}).map((d) => d && d[0]));
    const now = medianOf(Object.values(days).map((d) => d && d[0]));
    if (old && now && Math.abs(now / old - 1) > limit) moves.push({ dest, old, new: now });
  }
  return moves;
}

/**
 * data/flights/_index.json: which origins have a file (priced days each) and
 * every airline seen, code to name, with logo true when
 * data/airlines/{code}.png exists. The app reads it once for names and logos.
 */
export function buildIndex(counts, airlines, checkedIso) {
  const named = {};
  for (const a of [...airlines].sort((x, y) => x.code.localeCompare(y.code))) {
    named[a.code] = { name: a.name, logo: a.logo === 1 };
  }
  return { v: FILE_VERSION, checked: checkedIso, origins: counts, airlines: named };
}

/** Google's own small airline logo, copied once per airline into R2. */
export const logoSource = (code) => `https://www.gstatic.com/flights/airline_logos/70px/${code}.png`;

/**
 * T739: one publish run may make at most 1,000 calls (D1, R2, fetch), and an
 * airport costs four (two D1 reads, one R2 read, one R2 write). With every
 * airport changed after the 2026-10-23 seed, a single run needed about 1,900
 * and Cloudflare stopped it each hour, so nothing was published for three
 * days. Publishing now works through a queue, PUBLISH_BATCH airports a run.
 *
 * pending:  the saved queue {queue: [...codes], started} or null
 * changed:  airports changed since the last full publish (read only when no
 *           queue is pending)
 * returns   {batch, rest, started}: publish `batch` now; save `rest` (and
 *           `started`) when it is not empty; else the publish is complete and
 *           `started` becomes the new published_at, so a fare checked while
 *           the queue drained is picked up next time.
 */
export const PUBLISH_BATCH = 60;

export function nextBatch(pending, changed, now, size = PUBLISH_BATCH) {
  const fresh = !(pending && Array.isArray(pending.queue) && pending.queue.length);
  const queue = fresh ? [...new Set(changed)].sort() : pending.queue;
  const started = fresh ? now : pending.started;
  return { batch: queue.slice(0, size), rest: queue.slice(size), started };
}

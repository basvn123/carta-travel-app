/**
 * The day price (T662, plan section 3): what one day at a destination costs
 * one person, for one price request. The only door every day-price screen
 * goes through (V1, V2); it wraps lib/costIndex.js, which wraps bedPrice
 * (lib/stayPrice.js) and groundSpendPerPerson (lib/runtime_pricing.js), so
 * the bounds a tier (stay.bounds_pp_night), the country repair, the child share and
 * the rounding are the same on every path.
 *
 * The answer is the cost row computeCosts documents (stayEur, foodEur,
 * dayEur, bands, levels) with two changes and one addition:
 *
 *   rounding  every line is euros per person per day in whole cents, and
 *             dayEur is the sum of the included lines, so for any stay of
 *             n nights and p seats: total = dayEur x p x n = the sum of the
 *             line totals, and dayEur = total / p / n (rule 7, B6, V3)
 *   lines     one per item (bed, food, transport, car, activities):
 *               { key, status, eur, quality, basis, provenance }
 *             status   'included' | 'optional' | 'not_included' | 'excluded'
 *             quality  'measured' | 'modelled' | 'missing'
 *             An item without data carries eur null and quality 'missing':
 *             it is never counted as zero (rule 8, V5).
 *             basis and provenance are stored with every price and are for
 *             internal views only (rule 5); a traveller sees the amount.
 *   request   the request the row was priced for
 */
import { COST_SLICE, costContext, costContextSteps, costRow, dayBandOf, roomRow, runSteps } from '../costIndex.js';
import { isOn } from '../flags.js';
import { groundSpendPerPerson } from '../runtime_pricing.js';
import { foodShare, ticketShare } from '../party.js';
import { DEFAULT_PRICE_REQUEST, carSeatsOf, costChoices, seatsOf } from './request.js';
import { carHire } from './car.js';
import { rule } from './config.js';
import { extrasFor, normalizeExtras } from './extras.js';

const RIDES = rule('transport.rides_per_day');
const THIN = rule('stay.thin_obs');

const cents = (v) => Math.round(v * 100) / 100;
const num = (v) => (v != null && Number.isFinite(v) ? cents(v) : null);

// T1075 (D10): a bed tier priced from THIN observations or fewer is thin. The
// count is the wire's own src[tier].n; unknown is not thin (no guess).
export const isThin = (n) => n != null && Number.isFinite(n) && n <= THIN;

function bedQuality(row) {
  if (row.stayEur == null) return 'missing';
  // REQ-data-2: one rule, stayPrice.isMeasured (the pipeline's bed_rules.is_measured): q measured, beds
  // and a capture date. A modelled block is never measured; a block with no capture date is undated.
  return row.stayMeasured === true ? 'measured' : 'modelled';
}

// The month a hire is priced in: the exact start, the month's middle, or
// none (the year's average season).
function hireStart(req) {
  const w = req.when;
  if (w.kind === 'exact') return w.start;
  if (w.kind === 'month' && w.ym) return `${w.ym}-15`;
  return null;
}

function carLine(iso2, req, chosen, st) {
  const seats = seatsOf(req);
  // R4: cars are counted over every car seat, babies too, as quoteTrip's hire
  // counts them; the cost is still shared over the paying seats.
  const hire = iso2 ? carHire(iso2, req.nights, hireStart(req), carSeatsOf(req)) : null;
  const eur = hire ? num(hire.eur_total / seats / req.nights) : null;
  return {
    key: 'car', status: st('car', 'not_included'), eur,
    quality: eur == null ? 'missing' : 'modelled',
    basis: { chosen, cars: hire?.cars ?? null, days: req.nights, seats },
    provenance: eur == null ? null : { source: 'config car.model + car.rental_by_country (rentalEstimate)' },
  };
}

/**
 * Local transport a person a day (T714, plan F8, owner B11): the place's
 * fare record (local_transport.fare: ride_eur, day_pass_eur, currency,
 * source, date, quality) times the rides a day its kind of place takes
 * (config transport.rides_per_day), capped by a day pass, at the party's
 * ticket share for children. In the day as soon as the place has a fare;
 * without one the line is missing and the day is bed and food (rule 8: never
 * a zero).
 */
function transportLine(dest, req, st) {
  const fare = dest?.local_transport?.fare;
  const okEur = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  const euro = fare && (!fare.currency || String(fare.currency).toUpperCase() === 'EUR');
  const rides = RIDES[dest?.place?.class] ?? RIDES.town;
  const byRide = euro && okEur(fare.ride_eur) ? fare.ride_eur * rides : null;
  const pass = euro && okEur(fare.day_pass_eur) ? fare.day_pass_eur : null;
  const adult = byRide != null && pass != null ? Math.min(byRide, pass) : (byRide ?? pass);
  if (adult == null) {
    return { key: 'transport', status: st('transport', 'not_included'), eur: null, quality: 'missing', basis: null, provenance: null };
  }
  const share = ticketShare({ ...req.group, seats: seatsOf(req) });
  // R4: a party that hires a car drives itself around, so bus and metro
  // fares would count getting around twice. The figure stays for the opened
  // price; only the status says it is not in the day. The trip adds the
  // car's own local cost instead (parking and driving, quoteTrip carLocal).
  const status = req.hire ? 'not_included' : 'included';
  return {
    key: 'transport', status: st('transport', status), eur: num(adult * share),
    quality: fare.quality === 'measured' ? 'measured' : 'modelled',
    basis: { rides, ride_eur: fare.ride_eur ?? null, day_pass_eur: fare.day_pass_eur ?? null, share, capped: pass != null && byRide != null && pass < byRide,
      ...(req.hire ? { reason: 'hire' } : {}) },
    provenance: { source: fare.source || null, date: fare.date || null },
  };
}

function linesOf(row, req, iso2, dest = null) {
  const off = new Set(req.excluded || []);
  const st = (key, status) => (off.has(key) ? 'excluded' : status);
  const car = req.transport === 'car';
  return [
    {
      key: 'bed', status: st('bed', 'included'), eur: num(row.stayEur), quality: bedQuality(row),
      ...(row.stayEur != null && bedQuality(row) === 'modelled' ? { modelled: true } : {}),
      thin: isThin(row.stayN),
      ...(row.stayEur != null && row.stayGuess ? { guess: true, ...(row.stayGuessFrom ? { guessFrom: row.stayGuessFrom } : {}) } : {}),
      basis: { tier: row.stayTier, tierAsked: row.stayTier, tierFallback: !!row.tierFallback, nights: req.nights, seats: seatsOf(req),
        when: req.when.kind, observations: row.stayN ?? null, ...(row.stayUnits || {}) },
      provenance: { level: row.stayLevel, source: row.stayBasis, from: row.source, km: row.stayKm,
        captured: row.captured, repaired: !!row.stayRepaired, scaled: !!row.stayScaled },
    },
    {
      key: 'food', status: st('food', 'included'), eur: num(row.foodEur),
      quality: row.foodEur == null ? 'missing' : row.foodLevel === 'city' ? 'measured' : 'modelled',
      basis: { share: foodShare({ ...req.group, seats: seatsOf(req) }) },
      provenance: { level: row.foodLevel, source: row.foodBasis },
    },
    // T714 (F8, B11): local transport in the day once the place has a fare.
    transportLine(dest, req, st),
    // T702 (F6): the car hire (lib/price/car.js, rentalEstimate) a person a
    // day, with the cars the party fills in its basis (seven people are two
    // cars, V6). Never in the day: going by car on Explore is driving one's
    // own car there (the way there prices it), and a hire is a trip choice
    // the trip price adds (quoteTrip, transport 'car'). basis.chosen still
    // says whether the traveller goes by car.
    carLine(iso2, req, car, st),
    // F9: activities are optional and off by default.
    { key: 'activities', status: st('activities', 'optional'), eur: null, quality: 'missing', basis: null, provenance: null },
    // T695: events (festivals, concerts) have no price data yet; the line is
    // the placeholder the opened price shows (owner, 2026-10-24).
    { key: 'events', status: st('events', 'optional'), eur: null, quality: 'missing', basis: null, provenance: null },
  ];
}

/**
 * K1 round 4 (decision-b.md section 3): the style's own extras as two lines
 * of the traveller's own (quality 'yours', never an estimate), only when
 * set: the souvenirs a person for the trip spread over the request's nights,
 * and the margin, a percent of the day's other included lines. Without
 * extras there is no line and the day is what it was.
 */
function extraLines(lines, req, st) {
  const x = normalizeExtras(req.extras);
  if (!x.souvenirs && !x.buffer_pct) return [];
  const out = [];
  const nights = Math.max(1, req.nights || 1);
  if (x.souvenirs > 0) {
    out.push({ key: 'souvenirs', status: st('souvenirs', 'included'), eur: cents(x.souvenirs / nights),
      quality: 'yours', basis: { trip_eur: x.souvenirs, nights }, provenance: null });
  }
  if (x.buffer_pct > 0) {
    // The margin is a percent of every other line in the day, the
    // souvenirs too; with one of them unpriced it has no figure either.
    const parts = [...lines, ...out].filter((l) => l.status === 'included');
    const known = parts.every((l) => l.eur != null);
    const { marginEur } = extrasFor({ buffer_pct: x.buffer_pct }, parts.reduce((s, l) => s + (l.eur || 0), 0));
    out.push({ key: 'margin', status: st('margin', 'included'), eur: known ? marginEur : null,
      quality: known ? 'yours' : 'missing', basis: { pct: x.buffer_pct }, provenance: null });
  }
  return out;
}

function answer(row, req, iso2 = null, dest = null) {
  const base = linesOf(row, req, iso2, dest);
  const off = new Set(req.excluded || []);
  const lines = [...base, ...extraLines(base, req, (key, status) => (off.has(key) ? 'excluded' : status))];
  const counted = lines.filter((l) => l.status === 'included');
  // A day needs every included line priced: a bed or food line without data
  // leaves the day unpriced rather than cheaper (rule 8).
  const dayEur = counted.length && counted.every((l) => l.eur != null)
    ? cents(counted.reduce((s, l) => s + l.eur, 0)) : null;
  // E3 (A-7): the day band reads the bed and food lines that are on, food at the adult basis; before, the row's
  // band counted every item and the party's average food.
  // W3-L2: the lines are found by key, so a line added or moved cannot shift the bed and food reads.
  const bed = lines.find((l) => l.key === 'bed');
  const food = lines.find((l) => l.key === 'food');
  const band = isOn('E3')
    ? { dayBand: dayBandOf(bed.status === 'included' ? bed.eur : null, food.status === 'included' ? row.foodAdultEur : null, req.lifestyle, req.stay) }
    : {};
  return {
    ...row,
    ...band,
    stayEur: bed.eur,
    foodEur: food.eur,
    dayEur,
    lines,
    request: req,
  };
}

/** A place's answer, with the town's private room beside it (`room`) where no home and no hotel has a price. */
function answerFor(dest, ctx, req) {
  const row = costRow(dest, ctx);
  const out = answer(row, req, dest.iso2, dest);
  const room = roomRow(dest, ctx, row);
  if (room) out.room = answer(room, { ...req, stay: 'private' }, dest.iso2, dest);
  return out;
}

/**
 * Every destination's day price for one request: Map id -> answer. Compute
 * once per request (useMemo) and hand around.
 */
export function priceDays(destinations, req = DEFAULT_PRICE_REQUEST) {
  return runSteps(priceDaysSteps(destinations, req));
}

/** priceDays as steps, yielding every COST_SLICE places (beds first, then
 *  the rows). The one implementation: priceDays runs it straight through. */
function* priceDaysSteps(destinations, req) {
  const r = req || DEFAULT_PRICE_REQUEST;
  const ctx = yield* costContextSteps(destinations, costChoices(r));
  const out = new Map();
  let n = 0;
  for (const [id, d] of Object.entries(destinations || {})) {
    if (++n % COST_SLICE === 0) yield;
    out.set(id, answerFor(d, ctx, r));
  }
  return out;
}

// A slice of main-thread work before the browser gets a turn: well under the
// 50 ms of a long task even at 4x CPU, so a tap during a re-price is answered.
const SLICE_MS = 12;
const nextTask = () => new Promise((resolve) => {
  if (typeof globalThis.scheduler?.yield === 'function') { globalThis.scheduler.yield().then(resolve); return; }
  if (typeof MessageChannel === 'function') {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => { ch.port1.close(); resolve(); };
    ch.port2.postMessage(0);
    return;
  }
  setTimeout(resolve, 0);
});

/**
 * G12, D10 (explore-top-2): priceDays spread over short tasks, so pricing the
 * catalogue (about 0.7 s at 4x CPU) never blocks input. Resolves to exactly
 * what priceDays returns, or null when `signal` aborts first (a newer
 * request took over; its caller keeps showing the last whole answer).
 */
export async function priceDaysSliced(destinations, req = DEFAULT_PRICE_REQUEST, { signal = null } = {}) {
  const gen = priceDaysSteps(destinations, req);
  const now = () => (globalThis.performance?.now ? performance.now() : Date.now());
  let t0 = now();
  for (;;) {
    if (signal?.aborted) return null;
    const r = gen.next();
    if (r.done) return r.value;
    if (now() - t0 > SLICE_MS) {
      await nextTask();
      t0 = now();
    }
  }
}

/**
 * One destination's day price. Pass the catalogue as `destinations` so a
 * place priced on its own gets the same country repair the catalogue gives
 * it; without it the place is repaired against nothing. Null without a record.
 */
export function priceDay(dest, req = DEFAULT_PRICE_REQUEST, destinations = null) {
  if (!dest) return null;
  const r = req || DEFAULT_PRICE_REQUEST;
  const ctx = costContext(destinations || { [dest.id]: dest }, costChoices(r));
  return answerFor(dest, ctx, r);
}

// The classes a found hotel price is looked for in, the middle one first.
const HOTELS = ['hotel3', 'hotel4', 'hotel2', 'hotel5'];

/**
 * D10 (2026-12-26): the hotel night that stands under a home in the opened price. The entire place leads
 * everywhere, also where few homes back it, so a traveller who opens the price sees what a hotel there costs.
 * `row` is the place's own answer. Only where its bed is priced at the entire place, and only a hotel price
 * found in the town itself: never an estimate, another class standing in, or a borrowed price. It is no line
 * of the day and in no sum.
 *
 *   -> { tier, eur } euros a person a night, or null
 */
export function hotelBeside(dest, row) {
  const bed = (row?.lines || []).find((l) => l.key === 'bed');
  if (!dest || row?.standIn || bed?.status !== 'included' || bed.eur == null || bed.basis?.tier !== 'home') return null;
  for (const tier of HOTELS) {
    if (!(dest.accommodation?.beds?.[tier] > 0)) continue;
    const a = priceDay(dest, { ...DEFAULT_PRICE_REQUEST, ...row.request, stay: tier });
    if (a.stayEur > 0 && !a.tierFallback && !a.stayGuess && a.stayMeasured) return { tier, eur: a.stayEur };
  }
  return null;
}

/**
 * The food line item by item (dinners, lunches, ...), euros per person over
 * `days` at the request's lifestyle and child share: the same figures the
 * food line sums. For the destination's food fold and the prerendered week.
 */
export function foodBreakdown(dest, req = DEFAULT_PRICE_REQUEST, days = 1) {
  const r = req || DEFAULT_PRICE_REQUEST;
  if (!dest?.costs) return null;
  const g = groundSpendPerPerson(dest, days, r.lifestyle);
  if (!g) return null;
  const share = foodShare({ ...r.group, seats: seatsOf(r) });
  const out = {};
  for (const [k, v] of Object.entries(g)) out[k] = typeof v === 'number' ? v * share : v;
  return out;
}

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * A typical night of one stay tier for the party (T862, for the stay types
 * of lib/sleepGroups.js): the median, over the places (the trip's named
 * countries when given, else the catalogue), of the engine's bed a person a
 * night (priceDay's stayEur, any time of year, for the party and the
 * nights), a person and for the group. Places that cannot price the tier
 * itself (the engine falls back to another, or estimates it) are left out.
 * Null when none can.
 *
 *   -> { perPerson, perNight, n }
 */
export function typicalNight(destinations, tier, { adults = 2, children = 0, nights = 7, countries = null } = {}) {
  const want = Array.isArray(countries) && countries.length ? new Set(countries) : null;
  const req = { ...DEFAULT_PRICE_REQUEST, stay: tier, nights: Math.max(1, Math.round(nights || 7)), group: { adults: Math.max(1, adults), children: Math.max(0, children), babies: 0 } };
  const seats = seatsOf(req);
  const pp = [];
  for (const d of Object.values(destinations || {})) {
    if (!d?.accommodation?.beds) continue;
    if (want && !want.has(d.iso2) && !want.has(d.country)) continue;
    const day = priceDay(d, req, destinations);
    if (!day || day.tierFallback || day.stayGuess || !(day.stayEur > 0)) continue;
    pp.push(day.stayEur);
  }
  const night = median(pp);
  if (night == null) return null;
  return { perPerson: cents(night), perNight: cents(night * seats), n: pp.length };
}

/**
 * Flight prices for a trip, from the sweep's file or a live search (T517).
 *
 * Two sources, one shape:
 *   - the sweep's file for the home airport (data/flights/{IATA}.json, see
 *     workers/flight-sweep/src/publish.mjs): the cheapest flight per route
 *     and day, both directions, checked at most a few hours ago for the next
 *     two weeks and at most a week ago for later dates;
 *   - a live search (/api/flights, functions/api/flights.js): every flight
 *     of one day, used by the trip planner for its exact dates and hours.
 *
 * A leg: { date, price, airline, dep, arr, stops, checked, source }, price in
 * EUR for one adult one way, `checked` an epoch in ms, source 'live' or
 * 'swept'. Prices are Google Flights' and are always shown with the airline
 * and the time they were checked. A typed fare the traveller paid wins over
 * both (tripTotal.js); a day with no flight is null, never a guess.
 *
 * Pure: no fetching here (flightData.js and useLiveFlights.js do that).
 */
import { bagFee } from './bagFees.js';
import { rule } from '../price/config.js';
import { isOn } from '../flags.js';

const NEAREST_SPREAD = rule('flights.nearest_day_spread');
// T691: one default bag for every flight price (config request.default_bag).
const DEFAULT_BAG = rule('request.default_bag');

/**
 * Anything older than this is ignored: a stale price reads as current. T692
 * (plan 6.1, config flights.max_age_days): the age follows the sweep's
 * cadence. T780 slowed the sweep after Google refused it: the next two weeks
 * are checked every 3 days and later dates every 2 weeks, so a near fare may
 * be 5 days old and a far one 16 (were 3 and 8). T798: dates about 6 to 10
 * months out (T805: to day 314) come from the box every 4 weeks, so a late
 * one may be 32. D10: the far weeks past day 104 are searched every 4 weeks
 * too, so the late age starts at day 90 (late_after_days).
 */
const AGE = rule('flights.max_age_days');
const DAY_MS = 86400000;
export const MAX_AGE_MS = AGE.near * DAY_MS;
export function maxAgeMs(date, now = Date.now()) {
  const ahead = (Date.parse(`${date}T00:00:00Z`) - now) / DAY_MS;
  if (ahead > AGE.late_after_days) return AGE.late * DAY_MS;
  return (ahead > AGE.far_after_days ? AGE.far : AGE.near) * DAY_MS;
}

export const HOURS = Object.freeze({
  any: [0, 24],
  morning: [5, 12],
  midday: [12, 17],
  evening: [17, 24],
});

/**
 * The trip's flight preferences (T840, owner 2026-10-29: kept on the trip
 * and steering which flight is priced): { direct, after, before }, `direct`
 * only flights with no stop, `after` and `before` whole hours 0 to 24 the
 * departure falls in. Missing or default preferences let every flight in.
 * `maxStops` (G12, optional) caps the changes of planes; a travel style's
 * trade-offs set it (planner/flow/tripSettings.js flightPrefsFor).
 */
export const NO_FLIGHT_PREFS = Object.freeze({ direct: false, after: 0, before: 24 });
export function fitsPrefs(f, prefs = null) {
  if (!prefs) return true;
  if (prefs.direct && (Number(f?.stops) || 0) > 0) return false;
  if (Number.isFinite(prefs.maxStops) && (Number(f?.stops) || 0) > prefs.maxStops) return false;
  const after = Number.isFinite(prefs.after) ? prefs.after : 0;
  const before = Number.isFinite(prefs.before) ? prefs.before : 24;
  if (after <= 0 && before >= 24) return true;
  if (!f?.dep) return false;
  const h = Number(f.dep.slice(0, 2)) + Number(f.dep.slice(3, 5)) / 60;
  return h >= after && h < before;
}

export function fitsHours(dep, band = 'any') {
  const [from, to] = HOURS[band] || HOURS.any;
  if (!dep) return band === 'any';
  const h = Number(dep.slice(0, 2)) + Number(dep.slice(3, 5)) / 60;
  return h >= from && h < to;
}

// Flight file v2 (E4d, B-12, B-13), additive on v1: a day is [price, airline, dep, arr, stops, checkedMinute, tier?]; `tier` is
// 'n', 'f' or 'l', the sweep tier that checked the day (near, far, late), so a fare's age is held to its own tier's limit and not
// to how far ahead the day is now, until the day is close (tierAge).
// l9 (2026-12-24): a no-flight day stands apart, file.none[to|back][airport][date] = [checkedMinute, tier], written only when
// Google itself says there is none, and it ages like a fare with every flag. A plain null in a day is from before that proof
// existed: 10 of the 33 we asked again were failed pages and 5 had a flight, so it reads as not checked. The array form
// [null, null, null, null, null, checkedMinute, tier] was agreed in E4d and never published; it is still read.
const TIER_AGE = { n: AGE.near, f: AGE.far, l: AGE.late };
const fromDay = (date, v, source = 'swept') => (Array.isArray(v) && v[0] != null
  ? { date, price: v[0], airline: v[1], dep: v[2], arr: v[3], stops: v[4], checked: v[5] * 60000, source }
  : null);
// A day that has come close goes by the near limit whatever tier checked it: of 121 fares 10 to 16 days old for a day at most
// 3 days off, 16% were still within 10% and 74% were too cheap; 14 to 30 days off it was 82% within 10% (2026-12-24).
const tierAge = (date, tier, now) => {
  const byDay = maxAgeMs(date, now);
  return TIER_AGE[tier] && byDay > MAX_AGE_MS ? TIER_AGE[tier] * DAY_MS : byDay;
};
const noneFresh = (date, minute, tier, now) => now - minute * 60000 <= tierAge(date, tier, now);
const limitFor = (date, v, now) => (isOn('E4') ? tierAge(date, v?.[6], now) : maxAgeMs(date, now));

/** The swept cheapest flight for one day: a leg, null (no flight that day, and Google says so) or undefined (not checked). */
export function sweptDay(file, dir, airport, date, now = Date.now()) {
  const way = dir === 'back' ? 'back' : 'to';
  const none = file?.none?.[way]?.[airport]?.[date];
  if (Array.isArray(none) && noneFresh(date, none[0], none[1], now)) return null;
  const v = file?.[way]?.[airport]?.[date];
  if (!Array.isArray(v)) return undefined;
  if (v[0] == null) return noneFresh(date, v[5], v[6], now) ? null : undefined;
  const leg = fromDay(date, v);
  return leg && now - leg.checked <= limitFor(date, v, now) ? leg : undefined;
}

/** Every fresh swept flight one way in a month ('2026-11'), or over all days. */
export function sweptLegs(file, dir, airport, month = null, now = Date.now()) {
  const days = file?.[dir === 'back' ? 'back' : 'to']?.[airport];
  if (!days) return [];
  return Object.entries(days)
    .filter(([date]) => !month || date.startsWith(month))
    .map(([date, v]) => [fromDay(date, v), v])
    .filter(([leg, v]) => leg && now - leg.checked <= limitFor(leg.date, v, now))
    .map(([leg]) => leg);
}

/** The cheapest swept flight in a month ('2026-11') or over all days: a leg or null. */
export function sweptCheapest(file, dir, airport, month = null, now = Date.now()) {
  return sweptLegs(file, dir, airport, month, now)
    .reduce((best, leg) => (!best || leg.price < best.price ? leg : best), null);
}

/** Hours a traveller who puts comfort first would rather not fly at. */
const unsocial = (dep, arr) => {
  const h = (t) => (t ? Number(t.slice(0, 2)) + Number(t.slice(3, 5)) / 60 : 12);
  return h(dep) < 7 || h(dep) >= 22 || h(arr) < 6.5 || h(arr) >= 23.5;
};

/** What a stop and an unsocial hour are worth, in euros a seat, per rank
 *  (the trip settings' "what matters most", flowGraph flightRanking). */
const RANK_COST = {
  price: { stop: 0, hour: 0 },
  balanced: { stop: 35, hour: 25 },
  comfort: { stop: 120, hour: 70 },
};

/**
 * Flights of one day in the order a rank wants them (T657): `price` keeps
 * the cheapest first (the list as it arrives); `balanced` and `comfort` add
 * a cost to each stop and to an early or late flight before comparing, so a
 * direct flight at a decent hour wins over a cheaper one with a change at
 * dawn. Ties keep the cheaper flight first.
 */
export function rankFlights(flights, rank = 'price') {
  const c = RANK_COST[rank] || RANK_COST.price;
  if (!c.stop && !c.hour) return flights;
  const score = (f) => (Number(f.price) || 0) + (Number(f.stops) || 0) * c.stop + (unsocial(f.dep, f.arr) ? c.hour : 0);
  return [...flights].sort((a, b) => score(a) - score(b) || (a.price - b.price));
}

/**
 * The flight for one direction of a trip: the first live flight in the
 * hours wanted, in the order the trip's rank wants them (the cheapest when
 * price comes first), else the swept one if it fits those hours.
 * live: the /api/flights answer for that day ({checked, flights}) or null.
 * A `partial` one (Google had not finished its list) counts as no answer: its
 * cheapest can be five times the real one, so the swept fare stays.
 */
export function pickLeg({ file, live, dir, airport, date, hours = 'any', rank = 'price', prefs = null, now = Date.now() }) {
  if (live && Array.isArray(live.flights) && !live.partial) {
    const f = rankFlights(live.flights, rank).find((x) => fitsHours(x.dep, hours) && fitsPrefs(x, prefs));
    if (f) {
      return {
        date, price: f.price, airline: f.airline, dep: f.dep, arr: f.arr, stops: f.stops,
        flightNo: f.flightNo, checked: Date.parse(live.checked) || now, source: 'live', link: live.link,
      };
    }
    if (live.flights.length === 0) return null;
  }
  const swept = sweptDay(file, dir, airport, date, now);
  if (swept === null) return null;
  if (swept && fitsHours(swept.dep, hours) && fitsPrefs(swept, prefs)) return swept;
  return undefined;
}

/**
 * What one leg costs the party: fare per seat times the seats that pay
 * (babies on a lap fly almost free and are left out), plus the bag on
 * `bagKey` for everyone with a seat.
 * party: { paying } ; returns { fare, bags, bagsKnown, total, perSeat }
 */
export function legCost(leg, { paying = 1, bagKey = DEFAULT_BAG } = {}) {
  if (!leg) return null;
  const seats = Math.max(1, paying);
  const bag = bagFee(leg.airline, bagKey);
  const fare = leg.price * seats;
  const bags = bag.eur * seats;
  return { fare, bags, bagsKnown: bag.known, total: fare + bags, perSeat: leg.price + bag.eur };
}

/** The Google Flights search for a route: one way on `date`, or the return
 *  when `back` is given, in the reader's language (T537: the app and the
 *  sweep Worker used to build two different links, the Worker's always in
 *  English, and a pair of flights linked to two one-way searches). */
export function googleFlightsLink(from, to, date, { back = null, lang = 'en' } = {}) {
  const what = back
    ? `Flights from ${from} to ${to} on ${date} returning ${back}`
    : `Flights from ${from} to ${to} on ${date} one way`;
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(what)}&curr=EUR&hl=${encodeURIComponent(lang)}`;
}

/**
 * The return trip from the home airport's file: cheapest out in `month` and
 * cheapest back in the same month or the next, for a card's "from" price.
 * Returns { out, back, perSeat } or null when either way has no flight.
 */
export function cheapestReturn(file, airport, month, now = Date.now()) {
  // T1019: the cheapest PAIR whose way home is after the way out, home in the
  // month or the next (picking the two cheapest on their own put a 12 Jan
  // flight home under a 16 Jan flight out). One pass over both ways, latest
  // first: by each way out, `home` is the cheapest way home after it, the
  // earliest of equal prices, and of equal pairs the shorter trip wins.
  const latest = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const outs = sweptLegs(file, 'out', airport, month, now).sort(latest);
  const backs = [...sweptLegs(file, 'back', airport, month, now), ...sweptLegs(file, 'back', airport, nextMonth(month), now)].sort(latest);
  let best = null;
  let home = null;
  let i = 0;
  for (const out of outs) {
    for (; i < backs.length && backs[i].date > out.date; i += 1) {
      if (!home || backs[i].price <= home.price) home = backs[i];
    }
    const perSeat = home ? out.price + home.price : Infinity;
    const days = (r) => Date.parse(r.back.date) - Date.parse(r.out.date);
    if (home && (!best || perSeat < best.perSeat || (perSeat === best.perSeat && days({ out, back: home }) < days(best)))) {
      best = { out, back: home, perSeat };
    }
  }
  return best;
}

/**
 * Whenever is cheapest (T578, "any time"): the cheapest return over every
 * month the sweep has flights for, each month paired as cheapestReturn pairs
 * it, so the way home never comes before the way out.
 */
export function cheapestReturnAnyMonth(file, airport, now = Date.now()) {
  const days = file?.to?.[airport];
  if (!days) return null;
  const months = [...new Set(Object.keys(days).map((d) => d.slice(0, 7)))];
  let best = null;
  for (const m of months) {
    const r = cheapestReturn(file, airport, m, now);
    if (r && (!best || r.perSeat < best.perSeat)) best = r;
  }
  return best;
}

/**
 * The cheapest week of a month (owner, 2026-11-27): a month picked without
 * dates starts on the day whose swept flight out plus the flight home
 * `nights` later costs least a seat, across every file given (each ticked
 * home airport). Beds move by the month, so the flights decide the week.
 * Returns { out, back, perSeat } or null when no such pair is swept, and the
 * caller keeps its first Saturday.
 */
export function cheapestWeekIn(files, airport, month, nights, now = Date.now()) {
  if (!airport || !month || !(nights > 0)) return null;
  let best = null;
  for (const file of [].concat(files || []).filter(Boolean)) {
    const backs = new Map([...sweptLegs(file, 'back', airport, month, now), ...sweptLegs(file, 'back', airport, nextMonth(month), now)]
      .map((leg) => [leg.date, leg]));
    for (const out of sweptLegs(file, 'out', airport, month, now)) {
      const [y, m, d] = out.date.split('-').map(Number);
      const home = backs.get(new Date(Date.UTC(y, m - 1, d + nights)).toISOString().slice(0, 10));
      if (!home) continue;
      const perSeat = out.price + home.price;
      if (!best || perSeat < best.perSeat || (perSeat === best.perSeat && out.date < best.out.date)) best = { out, back: home, perSeat };
    }
  }
  return best;
}

export function nextMonth(month) {
  if (!month) return null;
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/**
 * The swept flight nearest a wanted day, at most `spread` days either side
 * (the sweep checks every other day for two weeks, then one day a week on a
 * weekday that moves by one each week, so a wanted day is never more than
 * four days from a checked one), or
 * null. The leg keeps its own date, which every screen shows beside it, so a
 * price for the 19th is never presented as the 18th's.
 */
export function sweptNear(file, dir, airport, date, { spread = NEAREST_SPREAD, now = Date.now(), after = null } = {}) {
  if (!date) return null;
  const at = Date.parse(`${date}T00:00:00Z`);
  let best = null;
  for (let k = 0; k <= spread; k++) {
    for (const s of k ? [-k, k] : [0]) {
      const day = new Date(at + s * 86400000).toISOString().slice(0, 10);
      const leg = sweptDay(file, dir, airport, day, now);
      // T1019: `after` (the way out's day) keeps a way home after the way out.
      if (leg && (!after || leg.date > after) && (!best || leg.price < best.price)) best = leg;
    }
    if (best) return best;
  }
  return null;
}

const shiftDay = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

/**
 * T855: a whole trip moved onto swept flight days with its nights kept: the
 * smallest shift (0, then 1 day either way, up to `spread`) for which the
 * way out on outDate + shift and the way home on backDate + shift both have
 * a fresh swept fare; of two shifts the same distance away, the cheaper
 * pair. { shift, out, back } or null. The trip's dates then move by
 * `shift`, so check-in is the day the flight lands and check-out the day
 * the flight home leaves.
 */
export function sweptShift(file, airport, outDate, backDate, { spread = NEAREST_SPREAD, now = Date.now() } = {}) {
  if (!outDate || !backDate) return null;
  for (let k = 0; k <= spread; k++) {
    let best = null;
    for (const s of k ? [-k, k] : [0]) {
      const out = sweptDay(file, 'out', airport, shiftDay(outDate, s), now);
      const back = out && sweptDay(file, 'back', airport, shiftDay(backDate, s), now);
      if (out && back && (!best || out.price + back.price < best.out.price + best.back.price)) best = { shift: s, out, back };
    }
    if (best) return best;
  }
  return null;
}

/**
 * T855: the nearest swept flights for a trip whose dates cannot move (an
 * exact date the traveller set, something booked): the way out nearest
 * outDate, the way home nearest backDate but never before it, so nobody is
 * flown home before check-out. { out, back } or null; each leg keeps its
 * own day, which the card and the trip page name.
 */
export function sweptFixedDates(file, airport, outDate, backDate, { spread = NEAREST_SPREAD, now = Date.now() } = {}) {
  const out = sweptNear(file, 'out', airport, outDate, { spread, now });
  if (!out || !backDate) return null;
  const dayBefore = shiftDay(backDate, -1);
  const back = sweptNear(file, 'back', airport, backDate, { spread, now, after: out.date > dayBefore ? out.date : dayBefore });
  return back ? { out, back } : null;
}

/**
 * A return flight for screens that price a stay at the app's dates (the
 * destination page, trip styles, curated weeks, city cards): out near
 * `outDate`, home near `backDate`, from the home airport's swept file.
 * Returns { out, back, fare, bags, bagsKnown, total, perSeat, checked } for
 * the party, or null when either way has no flight near those days.
 */
export function roundTripNear(file, airport, outDate, backDate, { paying = 1, bagKey = DEFAULT_BAG, now = Date.now() } = {}) {
  if (!file || !airport || airport === file.from) return null;
  const out = sweptNear(file, 'out', airport, outDate, { now });
  const back = out && sweptNear(file, 'back', airport, backDate, { now, after: out.date });
  if (!out || !back) return null;
  const a = legCost(out, { paying, bagKey });
  const b = legCost(back, { paying, bagKey });
  return {
    out, back,
    fare: a.fare + b.fare,
    bags: a.bags + b.bags,
    bagsKnown: a.bagsKnown && b.bagsKnown,
    total: a.total + b.total,
    perSeat: a.perSeat + b.perSeat,
    checked: Math.min(out.checked, back.checked),
  };
}

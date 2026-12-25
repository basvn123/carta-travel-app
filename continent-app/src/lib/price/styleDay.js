/**
 * price/styleDay.js: what a travel style costs, so a style is chosen knowing
 * its price (decision 0011, ROADMAP G12). One figure per style: a person's
 * bed and food for one day at the middle place of the catalogue (the median
 * of every place the engine can price), from the engine's own day prices
 * (priceDays, the ones Explore's cards print), at the style's party, bed and
 * Lifestyle. No flight, no getting around, no guess: a style the engine
 * cannot price returns null and shows no figure.
 *
 * K1 round 4 (decision-b.md section 3): the style's own extras join the
 * figure as their own parts, the traveller's figures: the souvenirs a
 * person for a trip spread over the default stay (request.default_nights),
 * and the margin, a percent of the rest. The bed and the food are the
 * median place's own (two middle places averaged), so the parts add up to
 * the figure exactly.
 */
import { priceDays, priceDaysSliced } from './priceDay.js';
import { DEFAULT_NIGHTS, priceRequest } from './request.js';
import { extrasFor, normalizeExtras } from './extras.js';
import { choicesFromStyle } from '../travelStyles.js';
import { staysDataVersion } from '../staysData.js';

/**
 * The figures already worked out, per catalogue (a WeakMap, so a new
 * catalogue drops them) and per priced part of a style. Pricing one style
 * walks every place (about 3,350), and every list of style figures asks
 * again after any save (G12 fixes r1 A4: Save froze the page for seconds),
 * so a style whose party, bed and table did not change costs nothing now.
 * The extras are not in the key: they are added on top, so a tap on
 * Extra's never walks the catalogue again. The stays version is in it: the
 * beds move when a stays file arrives, on the same catalogue. An older
 * version's figures leave with the oldest, at KNOWN_MAX.
 */
const KNOWN = new WeakMap();
const KNOWN_MAX = 64;

const pricedKey = (c) => JSON.stringify([c.group_size, c.children, c.babies, c.stay_tier, c.lifestyle, c.transport_mode, staysDataVersion()]);
const cents = (v) => Math.round(v * 100) / 100;

function memo(destinations) {
  let byKey = KNOWN.get(destinations);
  if (!byKey) { byKey = new Map(); KNOWN.set(destinations, byKey); }
  return byKey;
}
function keep(byKey, key, v) {
  if (byKey.size >= KNOWN_MAX) byKey.delete(byKey.keys().next().value);
  byKey.set(key, v);
}

/** The request the median day is priced at: the choices without extras
 *  (they are added on top), a person, nothing switched off. */
const baseRequest = (choices) => {
  const { extras: _x, ...rest } = choices || {};
  return priceRequest({ choices: { ...rest, price_view: 'pp', price_excluded: [] } });
};

/**
 * The day's parts at a median { bed, food } and the extras:
 *   { total, bed, food, souvenirs, margin } euros a person a day, in cents,
 * where total = bed + food + souvenirs + margin. Null without a median.
 */
export function dayParts(base, extras) {
  if (!base) return null;
  const parts = cents(base.bed + base.food);
  const { souvenirsEur, marginEur } = extrasFor(normalizeExtras(extras), parts, { share: 1 / DEFAULT_NIGHTS });
  return {
    total: cents(parts + souvenirsEur + marginEur),
    bed: cents(base.bed),
    food: cents(base.food),
    souvenirs: souvenirsEur,
    margin: marginEur,
  };
}

/** The median day of a style as its parts (see dayParts), or null. */
export function styleDayParts(style, destinations) {
  if (!style || !destinations || !Object.keys(destinations).length) return null;
  const choices = choicesFromStyle(style);
  const key = pricedKey(choices);
  const byKey = memo(destinations);
  if (!byKey.has(key)) keep(byKey, key, medianOf(priceDays(destinations, baseRequest(choices))));
  return dayParts(byKey.get(key), choices.extras);
}

/** The median day (bed plus food and the style's extras, a person), or null. */
export function styleDayEur(style, destinations) {
  return styleDayParts(style, destinations)?.total ?? null;
}

/**
 * The same median day at the app's current choices (party, bed, table,
 * extras), so the place receipt (G12, D10) compares a place with the
 * traveller's usual day as priced now: with the style not held, these are
 * the style's own choices and the figure is styleDayEur's. Shares its memo.
 * Sliced over short tasks (priceDaysSliced), since a receipt asks for it as
 * it opens; resolves null when `signal` aborts first.
 */
export async function usualDayEur(choices, destinations, { signal = null } = {}) {
  if (!choices || !destinations || !Object.keys(destinations).length) return null;
  const key = pricedKey(choices);
  const byKey = memo(destinations);
  if (!byKey.has(key)) {
    const days = await priceDaysSliced(destinations, baseRequest(choices), { signal });
    if (!days) return null;
    keep(byKey, key, medianOf(days));
  }
  return dayParts(byKey.get(key), choices.extras)?.total ?? null;
}

/** The median place's bed and food ({ bed, food }, two middle places
 *  averaged), or null when no place prices. */
function medianOf(answers) {
  const days = [];
  for (const a of answers.values()) {
    // A place that cannot price this bed falls back to another tier
    // (tierFallback); counting it priced a dorm at a hotel's rate, so a
    // hostel read dearer than a 3-star (flow-1 M1). Left out, as
    // typicalNight in priceDay.js leaves it out.
    if (!a || a.tierFallback) continue;
    if (a.stayEur == null || a.foodEur == null) continue;
    const v = a.stayEur + a.foodEur;
    if (Number.isFinite(v)) days.push({ v, bed: a.stayEur, food: a.foodEur });
  }
  if (!days.length) return null;
  days.sort((a, b) => a.v - b.v);
  const mid = Math.floor(days.length / 2);
  if (days.length % 2) return { bed: days[mid].bed, food: days[mid].food };
  const [x, y] = [days[mid - 1], days[mid]];
  return { bed: (x.bed + y.bed) / 2, food: (x.food + y.food) / 2 };
}

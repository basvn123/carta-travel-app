/**
 * tripFigure.js, the found trip's one figure and its split (K1 Plan round 2,
 * owner notes 82 and 83: "too much numbers"; one figure with two words to
 * flip, the split as circles on the ground). Pure; FoundTripPage draws it.
 *
 * Four readings of the same engine figures: the whole trip or a day, for
 * the party or a person. Every reading is the engine's own group total and
 * its own slot figures divided by the same thing (the people, the nights or
 * both), so a day is the total divided by the days and the people, as shown
 * (build brief, honest numbers), and the circles follow the flips. The
 * printed parts are whole euros that add up to the printed figure exactly
 * (wholeParts: the euro the rounding leaves goes to the largest part). A
 * line without a figure is out of every sum and listed apart.
 */
import { groupHead, wholeParts } from './finderText.js';
import { PRICE_SLOTS, absentSlot, unpricedSlot } from './priceCard.js';

/** Can the trip be read a day? Only with nights to divide by and a total. */
export function canDay(trip) {
  return Number.isFinite(trip?.total?.group) && Number.isInteger(trip?.nights) && trip.nights > 0;
}

/** The slots the split shows, in the price's order, then any other priced slot; a line the trip does not have is none of them. */
function splitSlots(trip) {
  const slots = trip?.slots || [];
  const known = PRICE_SLOTS.map((id) => slots.find((s) => s.id === id)).filter((s) => s && !absentSlot(s));
  // A priced slot outside the usual five (the activities, when a trip prices
  // them) is in the engine's total, so it is a printed part too.
  const other = slots.filter((s) => !PRICE_SLOTS.includes(s.id) && Number.isFinite(s.eurGroup) && s.eurGroup > 0);
  return [...known, ...other];
}

/**
 * One reading.
 *   trip    a finder trip
 *   view    { group: boolean, day: boolean }
 * -> { group, day, head, nights, total,
 *      parts: [{ id, eur }]  whole euros adding up to `total`, the engine's order
 *      apart: [id]           lines with no figure, out of every sum }
 * `total` is null when the engine has no group total (no parts then).
 */
export function tripReading(trip, { group = true, day = false } = {}) {
  const head = groupHead(trip);
  const nights = trip?.nights || 0;
  const isDay = Boolean(day) && canDay(trip);
  const isGroup = head <= 1 ? true : Boolean(group);
  const div = (isGroup ? 1 : head) * (isDay ? nights : 1);
  const slots = splitSlots(trip);
  const apart = slots.filter(unpricedSlot).map((s) => s.id);
  const priced = slots.filter((s) => !unpricedSlot(s) && Number.isFinite(s.eurGroup));
  const engine = trip?.total?.group;
  const base = { group: isGroup, day: isDay, head, nights, apart };
  if (!Number.isFinite(engine)) return { ...base, total: null, parts: [] };
  const exact = priced.map((s) => s.eurGroup / div);
  const whole = wholeParts(exact, engine / div);
  return {
    ...base,
    total: Math.round(engine / div),
    parts: priced.map((s, i) => ({ id: s.id, eur: whole[i] })).filter((p) => p.eur !== 0 || p.id === 'stay' || p.id === 'food'),
  };
}

/**
 * The circles' sizes: each circle's area follows its amount, so its
 * diameter is the square root of its share of the largest part (0 to 1).
 * `inside` says the figure fits in the circle; a small one carries only its
 * icon and the figure sits under it.
 *   parts   [{ id, eur }]
 * -> { [id]: { k, inside } }
 */
export const INSIDE_FROM = 0.7;
export const SMALLEST = 0.36;
export function circleSizes(parts) {
  const max = Math.max(0, ...parts.map((p) => (Number.isFinite(p.eur) ? p.eur : 0)));
  const out = {};
  for (const p of parts) {
    const k = max > 0 && p.eur > 0 ? Math.sqrt(p.eur / max) : 0;
    // A tiny part keeps a circle the eye can find (and a 44 px target around it).
    const shown = Math.max(SMALLEST, Math.round(k * 1000) / 1000);
    out[p.id] = { k: shown, inside: shown >= INSIDE_FROM };
  }
  return out;
}

/**
 * The words under the figure, as i18n keys (lowercase; the page lifts the
 * first letter where it starts a line):
 *   the flight: 'with' (in the total), 'withDrive', 'without' (open, not in
 *   it) or 'ground' (no flight: the way there is not in it either);
 *   then 'soFar' when another line has no figure yet.
 *   fs      flightSlot(trip, settings) (lane L's flightSlot.js)
 *   apart   the reading's lines with no figure
 * -> [key]
 */
export function unitWords(fs, apart = []) {
  const words = [];
  if (fs?.state === 'priced') words.push(fs.kind === 'car' ? 'withDrive' : 'with');
  else if (fs?.state === 'open') words.push('without');
  else if (fs?.state === 'none') words.push('ground');
  if (apart.some((id) => id !== 'flight')) words.push('soFar');
  return words;
}

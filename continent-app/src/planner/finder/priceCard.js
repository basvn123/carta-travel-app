/**
 * priceCard.js, the found trip's price two ways (K1, reel tabs v2, plan
 * commit 8; owner: "let people choose how they see it, a day or total").
 * The same engine figures, shown for the whole trip or a day there, for the
 * group or a person. Pure; FoundTripPage draws it.
 *
 * Honest numbers: nothing is invented. The whole trip reads the slots and
 * the engine's totals. A day is the engine's own day basis (dayPrice:
 * lib/budgetBasis dayBasisSpend, the bed and the days' spend a person a
 * night, the unit Explore prices a place in) and its two parts are the same
 * quote parts it adds (beds, days); for the group it is that figure times
 * the party, as the day budget reads it. What is paid once (the way there,
 * hops, a hire car and the style's extras) stands apart under "Once"; a line with no
 * figure stands under "Not priced yet", out of every sum. The printed parts
 * add up to the printed figure (wholeParts: the leftover on the largest
 * part); there is no Rounding line.
 */
import { localFares } from '../../lib/recommend/adapters/local.js';
import { dayPrice, groupHead, totalLeavesOut, wholeParts } from './finderText.js';

/** The slots the price shows, in order. A trip has an extras slot only when
 *  the style sets souvenirs or a margin (adapters/extras.js); it is in the
 *  total, so it is a printed part too. A ferry slot stands only on a trip
 *  that takes a ferry nothing prices (E4, adapters/ferry.js). */
export const PRICE_SLOTS = Object.freeze(['flight', 'local', 'stay', 'food', 'extras', 'ferry']);

/** A line this trip does not have: nothing to price in it (adapters/local.js), so it is neither drawn nor "not yet". */
export const absentSlot = (s) => Boolean(s.absent) && !(s.eurGroup > 0);

/** A line with no figure yet: none at all, or a leg or a hire car that found no fare. */
export const unpricedSlot = (s) => !absentSlot(s)
  && (s.eurGroup == null || (s.id === 'local' && ['public', 'car'].includes(s.pick?.id) && s.eurGroup === 0));

/** The trip without its ferry line, for the words that mean "without the flight". */
const withoutFerry = (trip) => ({ ...trip, slots: (trip.slots || []).filter((s) => s.id !== 'ferry') });

/**
 * The word beside a whole trip total, one rule for the list card, the best
 * trip, Compare's postcard and the found trip (judgement trips 5): 'Partial'
 * (without the flight), 'SoFar' (another line Not yet, a ferry too) or '' (all in).
 */
export function totalUnit(trip) {
  if (totalLeavesOut(withoutFerry(trip))) return 'Partial';
  return PRICE_SLOTS.some((id) => {
    const s = trip.slots?.find((x) => x.id === id);
    return s ? unpricedSlot(s) : false;
  }) ? 'SoFar' : '';
}

/** Can the trip be shown a day? Only with the engine's day figure and its parts. */
export function hasDay(trip) {
  const parts = trip?.quote?.parts;
  return dayPrice(trip) != null && Number.isFinite(parts?.beds) && Number.isFinite(parts?.days) && trip.nights > 0;
}

/**
 * The price in one view.
 *   trip    a finder trip (its hidden quote read for the day view)
 *   view    { span: 'trip' | 'day', group: boolean }
 * -> { span, group, head, total, partial, soFar, fares,
 *      sum:   [{ id, eur }]  the parts of the figure, whole euros, adding up to it
 *      once:  [{ id, eur }]  paid once (day view only), whole euros
 *      apart: [id]           not priced yet }
 * `total` is null when there is no figure.
 */
export function priceCardView(trip, { span = 'trip', group = true } = {}) {
  const head = groupHead(trip);
  const slots = PRICE_SLOTS.map((id) => trip.slots.find((s) => s.id === id)).filter((s) => s && !absentSlot(s));
  const apart = slots.filter(unpricedSlot).map((s) => s.id);
  const priced = slots.filter((s) => !unpricedSlot(s));
  const partial = totalLeavesOut(withoutFerry(trip));
  const soFar = !partial && apart.length > 0;
  const per = group ? 1 : head;

  if (span === 'day' && hasDay(trip)) {
    const { parts } = trip.quote;
    const each = group ? head : 1;
    const nights = trip.nights;
    const bed = (parts.beds / head / nights) * each;
    const days = (parts.days / head / nights) * each;
    const total = dayPrice(trip) * each;
    const [bedW, daysW] = wholeParts([bed, days], total);
    const fares = localFares(trip.quote) > 0;
    const once = [];
    const flight = priced.find((s) => s.id === 'flight');
    if (flight) once.push({ id: 'flight', eur: Math.round(group ? flight.eurGroup : flight.eur) });
    const local = priced.find((s) => s.id === 'local');
    // Getting around less the local fares the day figure already holds.
    const localOnce = local ? local.eurGroup - localFares(trip.quote) : 0;
    if (local && Math.round(localOnce / per) > 0) once.push({ id: 'local', eur: Math.round(localOnce / per) });
    // The souvenirs and the margin are for the whole trip, not a day.
    const extras = priced.find((s) => s.id === 'extras');
    if (extras) once.push({ id: 'extras', eur: Math.round(group ? extras.eurGroup : extras.eur) });
    return {
      span: 'day', group, head, total: Math.round(total), partial, soFar, fares,
      sum: [{ id: 'stay', eur: bedW }, { id: 'days', eur: daysW }],
      once,
      apart: apart.filter((id) => id !== 'stay' && id !== 'food'),
    };
  }

  // Judgement trips 5: no group total is no figure for the group, never the
  // per person total printed under "for two".
  const engineTotal = group ? trip.total?.group : trip.total?.perPerson;
  const whole = wholeParts(priced.map((s) => (group ? s.eurGroup : s.eur)), engineTotal);
  return {
    span: 'trip', group, head,
    total: Number.isFinite(engineTotal) ? Math.round(engineTotal) : null,
    partial, soFar, fares: false,
    sum: priced.map((s, i) => ({ id: s.id, eur: whole[i] })),
    once: [],
    apart,
  };
}

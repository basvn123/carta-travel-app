/**
 * listModel.js, what the round 2 trips list prints (K1 Plan round 2, owner
 * notes 81 to 84, comp v4 final-06 and final-07). Pure, so node tests hold
 * it; the words come from the caller's `t`.
 *
 *   cardFigures   the total, its unit, the per day figure and the bed, food
 *                 and flight parts, each the engine's own figure in whole
 *                 euros (priceCard's trip view, so they add up as on the trip
 *                 page); a part with no figure is null and stays out.
 *   ticketWhen    the dates on the one-line ticket: what the trips were
 *                 priced on (bug 17: never "Weet ik nog niet" over trips
 *                 priced on fixed dates).
 */
import { priceCardView, totalUnit } from './priceCard.js';
import { flightSlot } from './flightSlot.js';
import { perDayFigure } from './cardModel.js';
import { ticketWhen } from './ticketWhen.js';
import { groupHead } from './finderText.js';

/**
 * The words under a total, one key per state (the flight slot first: open is
 * "zonder de vlucht"; then a line still Not yet is "tot nu toe"; then the
 * flight in it is "met de vlucht", the drive "met de autorit", and with no
 * flight at all only the party).
 */
export function unitKey(trip, fs = flightSlot(trip)) {
  const you = groupHead(trip) === 1;
  const unit = totalUnit(trip);
  if (fs.state === 'open') return you ? 'tf.card.forYouPartial' : 'tf.card.forNPartial';
  // Another line with no figure: the total is what is priced so far.
  if (unit) return you ? 'tf.card.forYouSoFar' : 'tf.card.forNSoFar';
  if (fs.state === 'priced') return `tf.r2.u.${fs.kind === 'car' ? 'drive' : 'with'}${you ? 'You' : 'N'}`;
  return `tf.r2.u.plain${you ? 'You' : 'N'}`;
}

/**
 * A card's figures for the group.
 *   -> { total, head, day, unitKey, bed, food, flight, fs }
 * `total` is the engine's group total in whole euros (null without one);
 * `day` that total over the nights and the people (cardModel perDayFigure);
 * `bed`, `food`, `flight` whole-euro parts of it (null when not priced).
 */
export function cardFigures(trip, settings = null) {
  const fs = flightSlot(trip, settings);
  const v = priceCardView(trip, { span: 'trip', group: true });
  const part = (id) => v.sum.find((x) => x.id === id)?.eur ?? null;
  const total = v.total;
  return {
    total,
    head: v.head,
    day: perDayFigure(total, trip.nights, v.head),
    unitKey: unitKey(trip, fs),
    bed: part('stay'),
    food: part('food'),
    flight: fs.state === 'priced' ? part('flight') : null,
    fs,
  };
}

/** The dates on the one-line ticket (ticketWhen.js, light, shared with Je concept). */
export { ticketWhen };

/**
 * tripPrice.js, the trip page's price column two ways (K1, reel tabs v2,
 * judgement plan B2: from 1280 px the right column is the approved picture's
 * price column, the found trip's own). The same engine figures as the cost
 * card it replaces, read for the whole trip or a day there, for the group or
 * a person. Pure; TripPrice.jsx draws it.
 *
 * Honest numbers: nothing is invented. The whole trip reads costTiles(), the
 * four sums of quoteTrip()'s parts, in whole euros that add up to the whole
 * euro total (wholeParts: the leftover on the largest part, no Rounding
 * line). A day is the engine's own day basis (lib/budgetBasis
 * dayBasisSpend: the bed and the days' spend a person a night) and its two
 * parts are the quote parts it adds. What is paid once stands under "Once";
 * a part with no figure stands under "Not priced yet", out of every sum; a
 * part the trip does not need is named and counted nowhere.
 */
import { costTiles, tileNotYet } from '../../lib/price/tiles.js';
import { leftOutOf } from '../../lib/price/gaps.js';
import { dayBasisSpend } from '../../lib/budgetBasis.js';
import { localFares } from '../../lib/recommend/adapters/local.js';
import { wholeParts } from '../finder/finderText.js';

/** Can the trip be shown a day? Only with nights and the engine's bed and days parts. */
export function tripHasDay(priced, nights) {
  // A stop without a bed price would spread the other stops' beds over its nights.
  if (leftOutOf(priced?.missing, 'bed').length) return false;
  const p = priced?.parts;
  return nights > 0 && Number.isFinite(p?.beds) && Number.isFinite(p?.days) && p.beds + p.days > 0;
}

/**
 * The price in one view.
 *   priced   quoteTrip()'s result
 *   view     { span: 'trip' | 'day', group: boolean, people, nights }
 * -> { span, group, total, soFar, fares, driving,
 *      sum:   [{ key, eur }]  the parts of the figure, whole euros, adding up to it
 *      once:  [{ key, eur }]  paid once (day view only), whole euros
 *      apart: [key]           not priced yet
 *      none:  [key]           nothing in it and nothing missing (not needed)
 *      noBed: [city]          trip view only: the stops whose bed is not in the figure
 *      absent: [key]          nothing to price at all (tiles.js aroundNeeded): not drawn }
 * `total` is null when there is no figure.
 */
export function tripPriceView(priced, { span = 'trip', group = true, people = 1, nights = 0 } = {}) {
  const head = Math.max(1, people || 1);
  const div = group ? 1 : head;
  const tiles = costTiles(priced);
  const driving = Boolean(tiles[0]?.driving);
  const apart = tiles.filter(tileNotYet).map((x) => x.key);
  const absent = tiles.filter((x) => x.absent).map((x) => x.key);
  const none = tiles.filter((x) => x.empty && !x.absent && !tileNotYet(x)).map((x) => x.key);
  const known = tiles.filter((x) => !x.empty && !tileNotYet(x));
  const noBed = tiles.find((x) => x.key === 'stay')?.leftOut || [];
  const soFar = apart.length > 0 || noBed.length > 0;

  if (span === 'day' && tripHasDay(priced, nights)) {
    const each = group ? head : 1;
    const person = dayBasisSpend(priced.parts, head, nights);
    const total = person * each;
    const [bed, days] = wholeParts([
      (priced.parts.beds / head / nights) * each,
      (priced.parts.days / head / nights) * each,
    ], total);
    return {
      span: 'day', group, total: Math.round(total), soFar, fares: localFares(priced) > 0, driving,
      sum: [{ key: 'stay', eur: bed }, { key: 'food', eur: days }],
      once: known.filter((x) => x.key === 'travel' || x.key === 'around').map((x) => ({ key: x.key, eur: Math.round(x.eur / div) })),
      apart: apart.filter((k) => k !== 'stay' && k !== 'food'),
      none: none.filter((k) => k !== 'stay' && k !== 'food'),
      absent,
    };
  }

  const engine = group ? priced?.grandTotal : priced?.perPerson;
  const total = Number.isFinite(engine) && engine > 0 ? engine : null;
  const whole = wholeParts(known.map((x) => x.eur / div), total);
  return {
    span: 'trip', group, total: total != null ? Math.round(total) : null, soFar, noBed, fares: false, driving,
    sum: known.map((x, i) => ({ key: x.key, eur: whole[i] })),
    once: [],
    apart,
    none,
    absent,
  };
}

/**
 * The getting-around slot (T792): everything between landing and flying
 * home, for the whole party: the hops between stops,
 * a hire car with its vignettes, and local fares where a place has
 * one (T714).
 *
 * The options are the planner's transport choices of config/slots.json
 * (public transport, a hire car), each priced by quoting the same trip
 * again with that choice. A traveller who avoids a car is not offered one;
 * one driving their own car has nothing to swap.
 *
 * A choice with nothing to price (one town by public transport) carries
 * `absent`: the price screens leave the line out instead of calling it "not
 * yet" (finder/priceCard.js), and the slot keeps its options for a swap.
 */
import { quoteTrip } from '../../price/trip.js';
import { aroundNeeded } from '../../price/tiles.js';

/** Local fares the days carry (the transport line of each stop's day). */
export function localFares(quote) {
  let sum = 0;
  quote.stayCosts.forEach((sc) => {
    const l = sc?.day?.lines?.find((x) => x.key === 'transport' && x.status === 'included');
    if (l?.eur) sum += l.eur * sc.nights * sc.seats;
  });
  return sum;
}

/** The party's getting around in one quote. */
export const localOf = (q) => q.parts.between + q.parts.car + localFares(q);

/** `absent` for a quote with nothing under getting around; nothing otherwise. */
const absentOf = (q) => (localOf(q) > 0 || aroundNeeded(q) ? {} : { absent: true });

const idOf = (pref) => (pref === 'car' ? 'car' : pref === 'owncar' ? 'owncar' : 'public');

export const local = {
  price({ row, quote, state, ctx }) {
    const eurGroup = localOf(quote);
    const current = idOf(state.transportPref);
    const facts = (id, q) => ({
      mode: id,
      hops: q.legs.filter((l) => l && !l.no_road).length,
      days: q.plannedNights,
    });
    let options = null;
    if (current !== 'owncar') {
      options = (row.options || [])
        .filter((o) => !(ctx.noCar && o.id === 'car'))
        .map((o) => {
          if (o.id === current) return { id: o.id, labelKey: `tf.opt.local.${o.id}`, facts: facts(o.id, quote), eurGroup, ...absentOf(quote) };
          const q = quoteTrip({ ...state, transportPref: o.transport }, { data: ctx.data, countryInsights: ctx.countryInsights });
          return { id: o.id, labelKey: `tf.opt.local.${o.id}`, facts: facts(o.id, q), eurGroup: localOf(q), ...absentOf(q) };
        });
    }
    return {
      eurGroup,
      pick: { id: current, labelKey: `tf.opt.local.${current}`, facts: facts(current, quote), eurGroup },
      options,
      ...absentOf(quote),
      because: `transport:${state.transportPref || 'auto'}`,
      quality: localFares(quote) > 0 ? 'measured' : 'modelled',
    };
  },
};

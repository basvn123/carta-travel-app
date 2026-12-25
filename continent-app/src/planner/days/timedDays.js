/**
 * timedDays.js: every planned day of a plan with its times, for the PDF and the
 * calendar file (ROADMAP G4).
 *
 * The times come from dayTimes (dayClock.js), the call the day screen makes too.
 * What that screen looks up for the one day that is open is looked up here for
 * all of them: the footpaths, the drive from the door, the way the traveller
 * chose. The two files used to look up their own part and said other times.
 *
 * A router that does not answer in time leaves the estimate the screen starts with. The limits
 * count for the whole file, not per day: somebody tapped a button and is waiting for it.
 */
import { knownRouteDay, routeDay } from '../../lib/dayRoute.js';
import { itemDwell } from '../dayDraft.js';
import { dayTimes, startsWithRide, stayAnchorFor } from '../dayClock.js';
import { dayTripRoads, roadsWithin, wayTo } from './dayTripWay.js';

const NOT_ROUTED = { legs: [], offPath: [], checked: false, walkKm: 0, walkMin: 0 };
// So many days in a row without one routed walk: the router is refusing, and every further day
// sends a public service a handful of requests for nothing. One such day can be an island.
const REFUSED_DAYS = 3;

/**
 *   itemsForStop  (stop) => { items }, with the full list of places of every town
 *   party         { groupSize, stepFree, smallChild }
 *   sources       { destinations, data, countryInsights } for the ways to a town
 *   drive, walk   the two look-ups, injectable for tests
 *   waitMs, walkWaitMs  the longest wait for all drives together, and for all walks together
 * Resolves (si, di) => { items, route, startsAtStart, legs, stayLeg, schedule }, or null for a day without places.
 */
export async function timedDays({
  plan, stops, assignments, itemsForStop, prefs, party, visitFactor, startMin, sources, drive, walk = routeDay, waitMs = 4000, walkWaitMs = 8000,
}) {
  const stay = plan?.stayPoint || null;
  const list = stops.flatMap((s, si) => {
    const { items } = itemsForStop(s);
    const anchor = stayAnchorFor(stay, s.dest);
    return Array.from({ length: s.nights || 1 }, (_, di) => {
      const order = (assignments?.[si]?.[di] || []).filter((i) => items[i]);
      const dayItems = order.map((i) => items[i]);
      return { key: `${si}:${di}`, si, di, dest: s.dest, anchor, order, items: dayItems, rides: Boolean(anchor) && startsWithRide(anchor, dayItems[0]) };
    });
  }).filter((d) => d.items.length);

  const how = { ...(drive ? { lookUp: drive } : {}), waitMs };
  const rides = new Set(list.filter((d) => d.rides).map((d) => d.si));
  const [roads, doors] = await Promise.all([
    dayTripRoads({ plan, stops, sources, rides, ...how }),
    roadsWithin(list.map((d) => (d.rides ? [d.anchor, d.items[0]] : null)), how),
  ]);

  const days = new Map();
  let late = false;
  let refused = 0;
  let timer;
  const limit = new Promise((done) => { timer = setTimeout(() => { late = true; done(null); }, walkWaitMs); });
  for (const [n, d] of list.entries()) {
    const startsAtStart = Boolean(d.anchor) && !d.rides;
    const placed = d.items.filter((it) => it.lat != null && it.lon != null);
    const from = { start: d.anchor, startsAtStart, pace: prefs?.dayPace?.[`${d.si}-${d.di}`] || prefs?.pace || 'balanced', ...party };
    // One day at a time: the routing service is shared and public, and has no time limit of its
    // own. Once the limit has passed, the days that are left do not ask it any more.
    const walked = late || refused >= REFUSED_DAYS ? null
      : await Promise.race([Promise.resolve(walk(placed, from)).catch(() => null), limit]);
    // A day of one stop has no walk to route, so it says nothing about the router.
    if (!walked || walked.legs.length) refused = walked?.checked ? 0 : refused + 1;
    const route = walked || knownRouteDay(placed, from) || NOT_ROUTED;
    const pins = prefs?.bandPins?.[d.key] || {};
    const timed = dayTimes({
      items: d.items, dest: d.dest, stay, route, road: doors[n], party, startMin,
      dwellMin: (it) => itemDwell(it, visitFactor), pinOf: (_, i) => pins[d.order[i]] || null,
      ...wayTo(d.si, { plan, stops, sources, tripModes: prefs?.tripModes, roads }),
    });
    days.set(d.key, { items: d.items, route, startsAtStart, ...timed });
  }
  clearTimeout(timer);
  return (si, di) => days.get(`${si}:${di}`) || null;
}

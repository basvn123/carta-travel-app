/**
 * dayTripWay.js: the way from the stay to a day's town, ONE source of truth.
 * The "Getting there" card, the timeline's first leg, the Google Maps handoff
 * and the exports all speak the same chosen mode, so "car is your best bet"
 * never sits above a three-hour "walk from your stay". Without a screen, so
 * the PDF and the calendar file can ask for a town that is not open.
 */
import { haversineKm, withCityCoords } from '../../lib/runtime_pricing.js';
import { legTransportOptions } from '../../lib/transport.js';
import { fetchDrivingRoute } from '../../lib/routing.js';
import { isOn } from '../../lib/flags.js';
import { rideMinutes, stayAnchorFor } from '../dayClock.js';

/** Where a day trip starts: the stay's address, or the town the traveller stays in. */
export function dayTripFromOf(plan, stop, destinations) {
  if (!plan?.standalone || !stop) return null;
  // Both ends are measured to the CITY centre, never the airport: for
  // airport-tier destinations dest.lat/lon is the runway, so a stay downtown
  // would otherwise read as a needless inter-city hop.
  return plan.stayPoint
    ? {
        city: plan.stayPoint.shortLabel || 'your stay',
        // The real address geocodes in Google Maps; '' forces the lat,lon
        // fallback rather than letting "your stay, Italy" become a query.
        gmapsName: plan.stayPoint.label || plan.stayPoint.shortLabel || '',
        lat: plan.stayPoint.lat,
        lon: plan.stayPoint.lon,
        country: stop.dest?.country,
      }
    : withCityCoords(destinations?.[plan.stayCityId] || null);
}

/** The engine's own ways to the town, `{ local: true }` when the stay is in it, or null. */
export function dayTripOf(from, stop, { data, countryInsights }) {
  if (!from || from.lat == null || !stop?.dest) return null;
  const toDest = withCityCoords(stop.dest);
  if (!toDest || toDest.lat == null) return null;
  const kmAway = haversineKm(from.lat, from.lon, toDest.lat, toDest.lon);
  if (from.city === toDest.city || (kmAway != null && kmAway < 8)) {
    return { local: true, toDest };
  }
  const opts = legTransportOptions(from, toDest, 1, {
    carModel: data?.meta?.car_model || null,
    countryInsights,
  });
  return opts ? { ...opts, toDest } : null;
}

const drives = new Map();

/**
 * The road between two points, { km, min } or null. One answer per session: the files ask for
 * the drives the screen has, and a public router that fails the second time gave them other times.
 */
export function driveBetween([a, b], lookUp = fetchDrivingRoute) {
  const key = [a, b].map((p) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join('>');
  if (!drives.has(key)) {
    drives.set(key, Promise.resolve(lookUp([a, b])).catch(() => null).then((r) => {
      if (!r) drives.delete(key);
      return r ? { km: r.km, min: r.min } : null;
    }));
  }
  return drives.get(key);
}

/** The roads of several pairs, aligned to them. No pair, or no answer within `waitMs`, is null. */
export async function roadsWithin(pairs, { lookUp = driveBetween, waitMs = 4000 } = {}) {
  let timer;
  const late = new Promise((done) => { timer = setTimeout(() => done(null), waitMs); });
  const roads = await Promise.all(pairs.map((pair) => (pair
    ? Promise.race([Promise.resolve().then(() => lookUp(pair)).catch(() => null), late]) : null)));
  clearTimeout(timer);
  return roads;
}

/** What the card and timeline actually speak: the engine's estimate, refined
 *  with the real routed `road` ({ km, min } or null) and filtered down to modes
 *  that exist where the traveller is going (thin local transit = no train to offer). */
export function dayTripViewOf(dayTrip, road, stop) {
  if (!dayTrip || dayTrip.local || !dayTrip.modes) return dayTrip;
  const v = { ...dayTrip, modes: { ...dayTrip.modes } };
  const r2 = (x) => Math.round(x * 100) / 100;
  if (road) {
    const ratio = dayTrip.road_km > 0 ? road.km / dayTrip.road_km : 1;
    v.road_km = Math.round(road.km);
    v.real_road = true;
    const vig = v.modes.car?.vignette_eur || 0; // E4b: the road's length moves the fuel and tolls, not the vignette
    v.modes.car = {
      ...v.modes.car,
      hours: r2(rideMinutes('car', road.km, road.min) / 60),
      eur_pp: r2(((v.modes.car.eur_pp ?? 0) - vig) * ratio + vig),
      eur_total: r2(((v.modes.car.eur_total ?? 0) - vig) * ratio + vig),
    };
    v.modes.bus = {
      ...v.modes.bus,
      // E8 (I-8): the trip planner's own hours for this pair of towns, on the real road's length.
      hours: isOn('E8') ? r2((v.modes.bus?.hours ?? 0) * ratio) : r2(rideMinutes('bus', road.km, road.min) / 60),
      eur_pp: r2(Math.max(5, 0.075 * road.km)),
    };
    if (v.modes.train) {
      v.modes.train = {
        ...v.modes.train,
        // A train does not follow the road, so its shared hours stand (country speed, station access).
        hours: isOn('E8') ? v.modes.train.hours : r2(rideMinutes('train', road.km, road.min) / 60),
        eur_pp: r2(Math.max(8, 0.15 * road.km)),
      };
    }
  }
  // Only offer what's actually there: the pipeline's per-destination
  // transit_quality knows Lake Como's shore has no rail line.
  const lt = stop?.dest?.local_transport;
  if (lt?.transit_quality === 'poor') {
    delete v.modes.train;
    v.train_dropped = true;
  }
  if (lt?.reason && (lt.transit_quality === 'poor' || lt.transit_quality === 'limited')) {
    v.transit_reason = lt.reason;
  }
  // Re-pick the recommendation from the refined times and surviving modes.
  const score = (m) => (m.eur_pp ?? 99) + (m.hours ?? 9) * 3;
  v.recommended = Object.entries(v.modes).sort((a, b) => score(a[1]) - score(b[1]))[0][0];
  return v;
}

/** E8 (I-8): a stay in another town is a day trip, and its ride out and back is part of the
 *  day. One way, in minutes, by the way the traveller chose, else the one Viantra recommends. */
export function dayTripMinutes(view, savedMode) {
  if (!isOn('E8') || !view || view.local || !view.modes) return 0;
  return Math.round((view.modes[chosenWay(view, savedMode)]?.hours || 0) * 60);
}

/** The way there the traveller chose while it exists, else the one Viantra recommends, or null. */
export const chosenWay = (view, savedMode) => (view?.modes?.[savedMode] ? savedMode : view?.recommended || null);

/** The way a ride from the door is timed by: the chosen one, and the car where there is nothing to choose. */
export const doorWay = (view, savedMode) => {
  const way = chosenWay(view, savedMode);
  return view?.modes?.[way] ? way : 'car';
};

/**
 * The roads to the towns of a plan that lie away from the stay: { [stop index]: { km, min } | null }.
 * The screen only looks up the town that is open; the PDF and the calendar file need them all.
 * A road nobody could look up within `waitMs` is null, and the engine's own estimate stands.
 *   sources  { destinations, data, countryInsights }
 *   rides    the stops with a stay in the town and a day that starts with a ride: the way they
 *            ride it is picked on this road too. A day trip's ride only counts with E8
 */
export async function dayTripRoads({ plan, stops, sources, rides = new Set(), ...how }) {
  const pairs = stops.map((stop, si) => {
    const wanted = stayAnchorFor(plan?.stayPoint, stop?.dest) ? rides.has(si) : isOn('E8');
    const x = wanted ? tripTo(plan, stop, sources) : null;
    return x && [x.from, x.trip.toDest];
  });
  return { ...await roadsWithin(pairs, how) };
}

/** The way to stop `si` with the roads of dayTripRoads: the minutes of a day trip, and how a ride from the door goes. */
export function wayTo(si, { plan, stops, sources, tripModes, roads }) {
  const x = tripTo(plan, stops[si], sources);
  const view = x ? dayTripViewOf(x.trip, roads?.[si] || null, stops[si]) : null;
  const inTown = stayAnchorFor(plan?.stayPoint, stops[si]?.dest);
  return { dayTripMin: inTown ? 0 : dayTripMinutes(view, tripModes?.[si]), mode: doorWay(view, tripModes?.[si]) };
}

function tripTo(plan, stop, sources) {
  const from = dayTripFromOf(plan, stop, sources.destinations);
  const trip = dayTripOf(from, stop, sources);
  return trip?.modes ? { from, trip } : null;
}

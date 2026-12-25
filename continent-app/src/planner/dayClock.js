/**
 * One day, one clock (E8, rows I-4 and I-15): the legs of a day and its times,
 * for the screen, the PDF, the calendar file and the builder's preview.
 *
 * They used to time the same day five ways: another street factor, no ride from
 * the stay, no parts of the day. The screen, the PDF and the calendar file now ask
 * dayTimes for the whole day, so a time that changes changes everywhere.
 * Flag E8 picks the clock: `old` is buildDaySchedule as it shipped,
 * `new` is timeDay (the way back, lunch at lunch time, one speed table).
 *
 * Pure but for the flag: no React, no fetch.
 */
import { isOn } from '../lib/flags.js';
import { isWalkable } from '../lib/dayRoute.js';
import { cityCoords, haversineKm } from '../lib/runtime_pricing.js';
import { estimateWalkMinutes } from './dayFormat.js';
import {
  buildDaySchedule, estimateLeg, placedIndex, rideMinutesFor, timeDay,
} from './daySchedule.js';

// Past this straight distance the day starts with a ride, not a walk.
export const STAY_WALK_MAX_KM = 2.5;
// Past this distance from the town the stay is somewhere else: a day trip.
export const STAY_IN_TOWN_KM = 12;
const OLD_STREET_FACTOR = 1.25;

const placed = (p) => p && p.lat != null && p.lon != null;

/** The stay, when the day can start at its door; null for a day trip from elsewhere. */
export function stayAnchorFor(stay, dest) {
  if (!placed(stay) || !dest) return null;
  const c = cityCoords(dest);
  if (c.lat == null) return null;
  const km = haversineKm(stay.lat, stay.lon, c.lat, c.lon);
  return km != null && km <= STAY_IN_TOWN_KM ? stay : null;
}

/** Whether the first hop from the door is a ride. */
export const startsWithRide = (stay, first) => placed(stay) && placed(first)
  && haversineKm(stay.lat, stay.lon, first.lat, first.lon) > STAY_WALK_MAX_KM;

/** A judged leg as a clock reads it: a walk stays, the rest is the ride it is. */
export const judgedLeg = (l) => (isWalkable(l.status)
  ? { ...l, checked: true }
  : { ...l, mode: 'transit', min: rideMinutesFor(l.straightKm) });

/** The leg nobody has routed yet, from the straight line. `measured`: E8's numbers, whatever the flag says. */
export function guessedLeg(a, b, party = {}, measured = isOn('E8')) {
  if (!placed(a) || !placed(b)) return null;
  if (measured) {
    const l = estimateLeg(a, b, party);
    return l.mode === 'ride' ? { ...l, mode: 'transit', checked: false } : { status: l.status, km: l.km, min: l.min, checked: false };
  }
  const km = haversineKm(a.lat, a.lon, b.lat, b.lon) * OLD_STREET_FACTOR;
  return { status: 'ok', km, min: estimateWalkMinutes(km), checked: false };
}

/**
 * The legs between the stops, aligned to them (the last is null).
 *   route  routeDay()'s answer for the stops that have a place, or null
 */
export function dayLegs(items, route = null, party = {}) {
  const at = placedIndex(items);
  return (items || []).map((it, i) => {
    const next = items[i + 1];
    if (!next || at[i] < 0 || at[i + 1] < 0) return null;
    const l = route?.checked ? route.legs[at[i] + (route.lead || 0)] : null;
    return l ? judgedLeg(l) : guessedLeg(it, next, party);
  });
}

/**
 * Door to first sight. `road` is a looked-up drive ({ km, min }) for a first hop
 * past walking range; without it the drive is estimated. `mode` is the way the
 * traveller rides it (car, bus or train). A first stop without a place takes the
 * routed way to the first stop that has one.
 */
export function stayLegFor({ stay, first, route = null, road = null, mode = 'car', party = {} }) {
  if (!placed(stay)) return null;
  if (startsWithRide(stay, first)) {
    const { km, min } = road || guessedDrive(haversineKm(stay.lat, stay.lon, first.lat, first.lon));
    return { ride: true, status: 'far', mode: mode === 'car' ? 'car' : 'transit', km, min: rideMinutes(mode, km, min) };
  }
  if (route?.checked && route.lead && route.legs[0]) return judgedLeg(route.legs[0]);
  return guessedLeg(stay, first, party);
}

// E8: 407 looked-up drives from a town centre to a sight, 2026-12-24: median 1.45 road km a
// straight km at 35 to 42 km/h. The old guess (1.3 at 50 km/h) was a third too fast.
function guessedDrive(straight, measured = isOn('E8')) {
  if (!measured) return { km: straight * 1.3, min: ((straight * 1.3) / 50) * 60 };
  return { km: straight * 1.45, min: ((straight * 1.45) / 35) * 60 };
}

/** Ride time per mode from a routed road leg: cars near the routed time
 *  plus a dynamic parking padding, buses the same road with stops and a
 *  wait, trains their own (rail-speed) model. Shared by the "Getting there"
 *  card and the day's ride from the door. */
export function rideMinutes(mode, roadKm, drivingMin) {
  if (mode === 'car') {
    // Raw routed minutes lie: nobody teleports from the wheel to the sight.
    // Pad with 15% of the drive (floor 5, cap 20) for parking, paying and
    // walking in, so a 60-minute drive honestly reads as ~69.
    const parkPad = Math.min(20, Math.max(5, Math.round(drivingMin * 0.15)));
    return Math.max(5, Math.round(drivingMin + parkPad));
  }
  if (mode === 'bus') return Math.max(10, Math.round(drivingMin * 1.55 + 12));
  return Math.max(10, Math.round((roadKm / (roadKm < 60 ? 68 : 95)) * 60 + 15));
}

/** The way back to the door. Only the new clock counts it; the line under Day done (dayHome.js) asks for it `measured`. */
export function returnLegFor({ stay, last, stayLeg = null, party = {}, measured = isOn('E8') }) {
  if (!placed(stay) || !placed(last)) return null;
  // Who came by car goes back by car.
  if (stayLeg?.mode === 'car' && startsWithRide(stay, last)) {
    const drive = guessedDrive(haversineKm(stay.lat, stay.lon, last.lat, last.lon), measured);
    return { ride: true, mode: 'car', km: drive.km, min: rideMinutes('car', drive.km, drive.min) };
  }
  return guessedLeg(stay, last, party, measured);
}

/**
 * A whole day: its legs, the way there and the times. The day screen, the PDF and the
 * calendar file (days/timedDays.js) all call this one, so they cannot disagree on the rules.
 *   items      the stops, in order
 *   dest       the town, to know whether the stay is in it
 *   stay       the traveller's address or null
 *   route      routeDay() of the stops that have a place, or null
 *   road       the looked-up drive for a first hop past walking range, or null
 *   mode       the way that first hop is ridden: car, bus or train
 *   pinOf      (item, i) => the part of the day it is pinned to
 *   dayTripMin the ride to the town when the stay is somewhere else (E8)
 */
export function dayTimes({
  items, dest, stay = null, route = null, road = null, mode = 'car', dwellMin, startMin, pinOf = null, party = {}, dayTripMin = 0,
}) {
  const anchor = stayAnchorFor(stay, dest);
  // The old clock estimates every walk of a day with a stop that has no place.
  const legs = dayLegs(items, isOn('E8') || items.every(placed) ? route : null, party);
  const stayLeg = stayLegFor({ stay: anchor, first: items[0], route, road, mode, party });
  const back = isOn('E8') ? returnLegFor({ stay: anchor, last: items[items.length - 1], stayLeg, party }) : null;
  const rideInMin = isOn('E8') && !anchor ? dayTripMin : 0;
  const schedule = clockDay({
    items, legMin: (i) => legs[i]?.min ?? null, dwellMin, pinOf,
    stayLegMin: stayLeg?.min || rideInMin, returnLegMin: back?.min || rideInMin,
    ...(Number.isFinite(startMin) ? { startMin } : {}),
  });
  return { legs, stayLeg, schedule };
}

/** The times of a day; see buildDaySchedule for the input and what comes back. */
export function clockDay(args) {
  return isOn('E8') ? timeDay(args) : buildDaySchedule(args);
}

/**
 * The plane way there, door to door, one price for every screen (E4c, ROADMAP
 * D13, owner default 6 of 2026-11-23).
 *
 * Explore and the place page priced the plane as the fare alone, and Places
 * added the transfer from the airport and a hire car where the place needs one,
 * so one flight to one town cost three different amounts and a train or a drive
 * was weighed against a fare with the last leg left out. `planeWay` is the one
 * price: the return fare a seat, the baby's lap fee, the transfer from the
 * landing airport into town, and a share of the hire car where the place
 * needs one. It reads the airport the same way Places flies it (`airRoute`:
 * the place's own anchor, else the nearest served airport within 200 km), so the
 * airport named, the airport priced and the airport flown to are one.
 *
 * Pure: no fetching, no React.
 */
import { airRoute } from '../runtime_pricing.js';
import { round2 } from '../math.js';
import { carHire } from './car.js';
import { BABY_LAP_FEE_LEG } from '../party.js';

/**
 * The airport and the last leg a place is flown to, or null when no served airport reaches it.
 *   -> { airport, lastLeg: { eurOneWay, minutes, kind }, via }
 * `allDests` (the catalogue) lets a place with no anchor of its own fall back to the nearest served airport (B-14).
 */
export function planeRoute(dest, allDests = null, originPref = 'auto') {
  if (!dest) return null;
  const { route, via } = airRoute(dest, { origin_pref: originPref }, allDests);
  if (!route?.anchor_airport) return null;
  return {
    airport: route.anchor_airport,
    lastLeg: { eurOneWay: route.ground_eur || 0, minutes: route.ground_minutes || 0, kind: via?.kind || (dest.tier === 'airport' ? 'none' : 'transfer') },
    via,
  };
}

/** The hire car of a place that needs one: the engine's hire for the trip's nights, or null. */
export function hireFor(dest, nights, seats, start = null) {
  if (!dest?.local_transport?.car_needed) return null;
  const h = carHire(dest.iso2, Math.max(1, nights || 1), start, seats);
  if (!h) return null;
  return {
    cars: h.cars, days: h.days, rate: round2(h.eur_per_day / h.cars),
    total: round2(h.eur_total), per_person: round2(h.eur_total / Math.max(1, seats)),
  };
}

/**
 * The plane way for a party, door to door.
 *   dest   the place
 *   ctx    route    planeRoute's answer (the airport and the last leg)
 *          party    partyOf
 *          fare     the return fare a seat with the bag (cheapestFlight's perSeat), or null: no fare
 *          nights, start  the trip's nights and first night (the hire's days and season)
 *   -> { perPerson, fare, lapFee, lastLeg, hireShare, airport, noFare }
 *      perPerson is null while no fare is known (E1: never a total with the flight left out);
 *      lastLeg and hireShare are a person's share of the return.
 */
export function planeWay(dest, { route, party, fare = null, nights = 7, start = null } = {}) {
  if (!route) return null;
  const seats = Math.max(1, party?.seats || 1);
  const babies = party?.babies || 0;
  const lapFee = round2((babies * BABY_LAP_FEE_LEG * 2) / seats);
  // The transfer is a fare a person each way; a place that needs a car is reached in the hire, which carries it.
  const hire = hireFor(dest, nights, seats, start);
  const lastLeg = round2(hire ? 0 : route.lastLeg.eurOneWay * 2);
  const hireShare = hire ? hire.per_person : 0;
  const noFare = !(fare > 0);
  return {
    perPerson: noFare ? null : round2(fare + lapFee + lastLeg + hireShare),
    fare: noFare ? null : round2(fare),
    lapFee,
    lastLeg,
    hireShare,
    hire,
    airport: route.airport,
    via: route.via,
    transferMinutes: route.lastLeg.minutes,
    noFare,
  };
}

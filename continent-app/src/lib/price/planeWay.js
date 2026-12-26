/**
 * The plane way there, door to door, one price for every screen (E4c, ROADMAP
 * D13, owner default 6 of 2026-11-23).
 *
 * Explore and the place page priced the plane as the fare alone, and Places
 * added a hire car where the place needs one, so one flight to one town cost
 * different amounts. `planeWay` is the one price: the return fare a seat, the
 * baby's lap fee and a share of the hire car where the place needs one. The
 * way from the airport into town is never in it (K1, owner notes 86 and 87):
 * only its minutes are kept, to weigh the ways on time. It reads the airport the same way Places flies it (`airRoute`:
 * the place's own anchor, else the nearest served airport within 200 km), so the
 * airport named, the airport priced and the airport flown to are one.
 *
 * Pure: no fetching, no React.
 */
import { airRoute } from '../runtime_pricing.js';
import { round2 } from '../math.js';
import { carHire } from './car.js';
import { BABY_LAP_FEE_LEG } from '../party.js';
import { isOn } from '../flags.js';
import { landmassOf } from '../countryTransport.js';

/**
 * The airport and the last leg a place is flown to, or null when no served airport reaches it.
 *   -> { airport, transferMinutes, via }
 * `allDests` (the catalogue) lets a place with no anchor of its own fall back to the nearest served airport (B-14).
 */
export function planeRoute(dest, allDests = null, originPref = 'auto') {
  if (!dest) return null;
  const { route, via } = airRoute(dest, { origin_pref: originPref }, allDests);
  if (!route?.anchor_airport) return null;
  return { airport: route.anchor_airport, transferMinutes: route.ground_minutes || 0, via };
}

/**
 * Every airport a place can be priced from, the best first: its own (planeRoute), then the ones the catalogue lists near
 * it (`dest.airports`), the quickest into town first. One across the water counts only for a place no airport on its own
 * shore serves (Hydra from Athens), after the rest and marked `ferry`: the fare is real, the crossing is in no figure.
 */
export function planeRoutes(dest, allDests = null) {
  const own = planeRoute(dest, allDests);
  const land = landmassOf(dest);
  const listed = (dest?.airports || []).filter((a) => a?.iata && a.iata !== own?.airport && allDests?.[a.iata]);
  const quickest = (list, more) => list
    .map((a) => ({ airport: a.iata, transferMinutes: Number.isFinite(a.transfer_min) ? a.transfer_min : null, via: null, nearby: true, ...more }))
    .sort((a, b) => (a.transferMinutes ?? Infinity) - (b.transferMinutes ?? Infinity));
  const ashore = (a) => landmassOf(allDests[a.iata]) === land;
  const near = quickest(listed.filter(ashore));
  if (own) return [own, ...near];
  return near.length ? near : quickest(listed.filter((a) => !ashore(a)), { ferry: true });
}

/**
 * The route a place is priced on: its own airport while that has a fare, else the nearest one that has (l9). Before, a town
 * read "no fare" while the airport an hour further had one every day, and the trip finder (gatewayFor) already flew there.
 *   fareOf(airport)  the fare there, or null
 *   -> { route, fare }, the own route and null when no airport has one; null when none reaches the place
 */
export function pricedRoute(routes, fareOf) {
  for (const route of routes || []) {
    const fare = fareOf(route.airport);
    if (fare) return { route, fare };
  }
  return routes?.length ? { route: routes[0], fare: null } : null;
}

/** The airport the plane is priced to, for a screen that holds no plane row (the car won there); null when none reaches the place. */
export const pricedAirport = (dest, allDests, fareOf) => pricedRoute(planeRoutes(dest, allDests), fareOf)?.route.airport || null;

/** The car seats a hire counts its cars over (B-9): a baby fills one too, with E2 on; the cost is still shared over the seats. */
const hireSeats = (seats, babies) => seats + (isOn('E4') && isOn('E2') ? Math.max(0, babies || 0) : 0);

/** The hire car of a place that needs one: the engine's hire for the trip's nights, or null. */
export function hireFor(dest, nights, seats, start = null, babies = 0) {
  if (!dest?.local_transport?.car_needed) return null;
  const h = carHire(dest.iso2, Math.max(1, nights || 1), start, hireSeats(seats, babies));
  if (!h) return null;
  return {
    cars: h.cars, days: h.days, rate: round2(h.eur_per_day / h.cars),
    total: round2(h.eur_total), per_person: round2(h.eur_total / Math.max(1, seats)),
  };
}

/**
 * The plane way for a party, door to door.
 *   dest   the place
 *   ctx    route    planeRoute's answer (the airport and the minutes into town)
 *          party    partyOf
 *          fare     the return fare a seat with the bag (cheapestFlight's perSeat), or null: no fare
 *          nights, start  the trip's nights and first night (the hire's days and season)
 *   -> { perPerson, fare, lapFee, hireShare, hire, airport, transferMinutes, noFare }
 *      perPerson is null while no fare is known (E1: never a total with the flight left out);
 *      hireShare is a person's share of the hire; ferry: true when the airport is across the water (price/ferry.js).
 */
export function planeWay(dest, { route, party, fare = null, nights = 7, start = null } = {}) {
  if (!route) return null;
  const seats = Math.max(1, party?.seats || 1);
  const babies = party?.babies || 0;
  const lapFee = round2((babies * BABY_LAP_FEE_LEG * 2) / seats);
  // Behind a ferry no car is counted: whether a hired one may cross, or drive there at all (Hydra), is not known.
  const hire = route.ferry ? null : hireFor(dest, nights, seats, start, babies);
  const hireShare = hire ? hire.per_person : 0;
  const noFare = !(fare > 0);
  return {
    perPerson: noFare ? null : round2(fare + lapFee + hireShare),
    fare: noFare ? null : round2(fare),
    lapFee,
    hireShare,
    hire,
    airport: route.airport,
    via: route.via,
    transferMinutes: route.transferMinutes,
    ...(route.ferry ? { ferry: true } : {}),
    noFare,
  };
}

/**
 * The plane way there, door to door, one price for every screen (E4c, ROADMAP
 * D13, owner default 6 of 2026-11-23).
 *
 * Explore and the place page priced the plane as the fare alone, and Places
 * added a hire car where the place needs one, so one flight to one town cost
 * different amounts. `planeWay` is the one price: the return fare a seat and
 * the baby's lap fee. No hire car is in it (2026-12-26): `car_needed` comes
 * from a place's category words, not from its buses and trains, and it called
 * for a car in Palma, Catania and Annecy. A car is the traveller's own choice,
 * as in a planned trip. The
 * way from the airport into town is never in it (K1, owner notes 86 and 87):
 * only its minutes are kept, to weigh the ways on time. It reads the airport the same way Places flies it (`airRoute`:
 * the place's own anchor, else the nearest served airport within 200 km), so the
 * airport named, the airport priced and the airport flown to are one.
 *
 * Pure: no fetching, no React.
 */
import { airRoute } from '../runtime_pricing.js';
import { round2 } from '../math.js';
import { BABY_LAP_FEE_LEG } from '../party.js';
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

/**
 * The plane way for a party, door to door.
 *          route    planeRoute's answer (the airport and the minutes into town)
 *          party    partyOf
 *          fare     the return fare a seat with the bag (cheapestFlight's perSeat), or null: no fare
 *   -> { perPerson, fare, lapFee, airport, transferMinutes, noFare }
 *      perPerson is null while no fare is known (E1: never a total with the flight left out);
 *      ferry: true when the airport is across the water (price/ferry.js).
 */
export function planeWay({ route, party, fare = null } = {}) {
  if (!route) return null;
  const seats = Math.max(1, party?.seats || 1);
  const babies = party?.babies || 0;
  const lapFee = round2((babies * BABY_LAP_FEE_LEG * 2) / seats);
  const noFare = !(fare > 0);
  return {
    perPerson: noFare ? null : round2(fare + lapFee),
    fare: noFare ? null : round2(fare),
    lapFee,
    airport: route.airport,
    via: route.via,
    transferMinutes: route.transferMinutes,
    ...(route.ferry ? { ferry: true } : {}),
    noFare,
  };
}

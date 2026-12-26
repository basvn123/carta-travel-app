/**
 * A composed trip (T702, plan F6): one destination, the traveller's dates
 * and choices, priced the way the Places list and its map show it: the way
 * there (a flight, a drive, a train or a bus) plus the stay. Moved here from
 * runtime_pricing.js composeTrip; the stay is now the engine's day row, so a
 * place costs in Places what it costs on Explore and its page (V1).
 */
import {
  tripDaysBetween, airRoute, driveOrigin, drivingEstimate,
} from '../runtime_pricing.js';
import { roundTripNear } from '../flights/flights.js';
import { tiersAt } from '../stayPrice.js';
import { round2 } from '../math.js';
import { rule } from './config.js';
import { atDates, priceRequest } from './request.js';
import { priceDay } from './priceDay.js';
import { isOn } from '../flags.js';
import { planeWay } from './planeWay.js';
import { carHire, onLandmass } from './car.js';
import { extrasFor, hasExtras } from './extras.js';
import { chooseWay, transferMinutesOf, legDuration, wayKm } from '../wayChoice.js';

/** Hiring a car at a destination that needs one (local_transport.car_needed)
 *  for a composed plane trip: the engine's car (lib/price/car.js) for the
 *  party, or null. Was runtime_pricing.js rentalEstimate, the second hire
 *  table (T702: one hire model). With E4 on no hire is counted: see planeWay. */
function needHire(dest, nights, groupSize, departDate) {
  if (isOn('E4') || !dest?.local_transport?.car_needed) return null;
  const h = carHire(dest.iso2, Math.max(1, nights || 1), departDate, groupSize);
  return h && {
    cars: h.cars, days: h.days, rate: round2(h.eur_per_day / h.cars),
    total: round2(h.eur_total), per_person: round2(h.eur_total / Math.max(1, groupSize)),
  };
}

/** Full trip cost for these dates + choices. Prices the trip two ways and picks
 *  the one in `choices.transport_mode` ('plane' | 'car'):
 *    - plane: the air routes decide whether and where you can fly (this
 *      destination or an airport within PLANE_REACH_KM of it). The total is
 *      the return flight when the home airport's swept file has one near
 *      these dates (T518: `opts.flights`, flights/flights.js roundTripNear,
 *      fare and bags for every seat), a rental at the destination when one is
 *      needed there, and the stay. The way from the airport into town is not
 *      in it (K1, note 86), as it is in no planned trip (trip.js). Without
 *      a flight near the dates the plane total leaves it out, as before (T511), and `flight` is null so the screen can say so.
 *    - car  : fuel + tolls to drive there and back (only if road-reachable and
 *      within max_drive_km); no rental, you brought your own car.
 *  Accommodation + on-the-ground are added the same way for both. Returns null
 *  if the destination cannot be reached either way.
 *
 *  `allDests` (the whole catalogue) is optional but enables the nearby-airport
 *  reach above; without it only destinations with their own air route can be
 *  flown to. `opts.flights` is the home airport's swept flight file
 *  (data.flights); without it no flight is priced.
 */
export function quoteComposed(dest, departDate, returnDate, choices, allDests = null, opts = {}) {
  if (!dest || !departDate || !returnDate || returnDate <= departDate) return null;

  const groupSize = Math.max(1, choices.group_size || 1);
  const nights = Math.max(1, tripDaysBetween(departDate, returnDate));
  const home = onLandmass(driveOrigin(choices), allDests);
  const carModel = choices.car_model || null;

  // The stay is the engine's day at these dates (T702): the bed and the food
  // a person a day that Explore and the destination page show for the same
  // question, times the nights and the seats. `opts.day` is that row when the
  // caller priced the catalogue once (priceDays); a day the engine cannot
  // price leaves the trip unpriced rather than cheaper (rule 8).
  const req = atDates(priceRequest({ choices }), departDate, returnDate);
  const day = opts.day || priceDay(dest, req, allDests);
  if (day?.dayEur == null) return null;
  const bedLine = day.lines.find((l) => l.key === 'bed');
  const accomPerPerson = bedLine.status === 'included' ? round2(day.stayEur * nights) : 0;
  const accomTotal = accomPerPerson * groupSize;
  const foodLine = day.lines.find((l) => l.key === 'food');
  // T714: local transport joins the days once the place has a fare (B11).
  const local = day.lines.find((l) => l.key === 'transport' && l.status === 'included')?.eur || 0;
  const groundPerPerson = round2(((foodLine.status === 'included' ? day.foodEur : 0) + local) * nights);
  const groundTotal = groundPerPerson * groupSize;

  const stayTotal = accomTotal + groundTotal;

  // --- Plane option, and a rental if a car is needed there.
  const { route, via: viaAirport } = airRoute(dest, choices, allDests);
  const rental = needHire(dest, nights, groupSize, departDate); // null if not needed
  const rentalTotal = rental ? rental.total : 0;

  // The return flight (T518): out near the first day, home near the last,
  // into the airport the route lands at, for every seat that pays, with the
  // traveller's bag on both legs. Null when the sweep has no flight near
  // these dates, never a guess.
  const flightRt = route && opts?.flights
    ? roundTripNear(opts.flights, route.anchor_airport || dest.anchor_airport || dest.iata,
      departDate, returnDate, { paying: groupSize, bagKey: choices.baggage_key || rule('request.default_bag') })
    : null;
  const flightTotal = flightRt ? flightRt.total : 0;

  // E4c (D13, B-3, A-16): the plane way is planeWay's price, the same one Explore and the place page show: the fare,
  // and the baby's lap fee. The way into town only weighs the ways on time (K1, note 86).
  const pw = isOn('E4') && route ? planeWay({
    route: { airport: route.anchor_airport, transferMinutes: route.ground_minutes || 0, via: viaAirport },
    party: { seats: groupSize, babies: choices.babies || 0 }, fare: flightRt ? flightRt.perSeat : null,
  }) : null;
  const lapTotal = pw ? round2(pw.lapFee * groupSize) : 0;
  const planeGrand = route ? flightTotal + lapTotal + rentalTotal + stayTotal : null;

  // --- Car option: drive there & back. You have your car, so no rental.
  const driving = drivingEstimate(dest, home, choices, carModel, opts?.tollFrom || null); // null if not drivable
  const drivable = !!driving;
  const carGrand = drivable ? driving.total + stayTotal : null;

  // --- Train and bus (T582): the caller's ground pricer (lib/travelWay.js,
  // handed in as opts.ground so this module stays free of the leg
  // estimator), the party's return journey from the From point, or null.
  const want = choices.transport_mode || 'any';
  const groundOf = (m) => {
    if (typeof opts?.ground !== 'function') return null;
    const r = opts.ground(dest, m);
    return r && Number.isFinite(r.total) ? r : null;
  };
  const trainRide = want === 'train' || want === 'any' ? groundOf('train') : null;
  const busRide = want === 'bus' || want === 'any' ? groundOf('bus') : null;
  const trainWay = trainRide ? trainRide.total : null;
  const busWay = busRide ? busRide.total : null;
  const trainGrand = trainWay != null ? trainWay + stayTotal : null;
  const busGrand = busWay != null ? busWay + stayTotal : null;

  // --- Pick the effective mode. A chosen way prices that way; plane falls
  // back to the car as it always did. Any way (T1100, D13) weighs the ways
  // on door-to-door time and cost and flies above a distance when a fare
  // exists (lib/wayChoice.js); a plane without a fare in the sweep is only
  // the answer when nothing else reaches, never the "cheapest" by leaving
  // the flight out.
  let mode;
  let choice = null;
  if (want === 'train' || want === 'bus') {
    if ((want === 'train' ? trainGrand : busGrand) == null) return null;
    mode = want;
  } else if (want === 'any') {
    const ways = [];
    if (planeGrand != null && flightRt) {
      ways.push({ mode: 'plane', perPerson: (planeGrand - stayTotal) / groupSize, minutes: legDuration(flightRt.out) });
    }
    if (carGrand != null) ways.push({ mode: 'car', perPerson: driving.total / groupSize, hours: driving.drive_hours_one_way });
    if (trainRide) ways.push({ mode: 'train', perPerson: trainWay / groupSize, hours: trainRide.hours });
    if (busRide) ways.push({ mode: 'bus', perPerson: busWay / groupSize, hours: busRide.hours });
    // The way's own costs only: the stay is the same whichever way you come.
    choice = chooseWay(ways, {
      km: driving?.straight_km ?? wayKm(home, dest),
      transferMinutes: pw ? pw.transferMinutes : transferMinutesOf(dest),
    });
    if (choice) mode = choice.pick;
    else if (planeGrand != null) mode = 'plane';   // a route but no fare: as before (T511)
    else return null;
  } else {
    mode = want === 'car' && drivable ? 'car' : 'plane';
    if (mode === 'plane' && planeGrand == null) {
      if (drivable && want !== 'plane') mode = 'car';  // no flight, but we can drive (never when only flying was asked, T597)
      else return null;                  // unreachable for these dates
    }
  }

  // K1 round 4 (lane G, decision-b.md section 3): the travel style's own
  // extras, as trip.js adds them to a planned trip: the souvenirs for every
  // seat, then the margin on every other part. Their own fields, so the
  // parts and the total still agree; none without extras.
  const extrasOf = (g) => (g != null && hasExtras(choices.extras)
    ? extrasFor(choices.extras, g, { people: groupSize })
    : { souvenirsEur: 0, marginEur: 0 });
  const withExtras = (g) => {
    if (g == null) return null;
    const x = extrasOf(g);
    return g + x.souvenirsEur + x.marginEur;
  };
  const baseTotal = { plane: planeGrand, car: carGrand, train: trainGrand, bus: busGrand }[mode];
  const extras = extrasOf(baseTotal);
  const grandTotal = withExtras(baseTotal);
  const grandPerPerson = grandTotal / groupSize;
  const lt = dest.local_transport || null;

  return {
    nights,
    transport_mode:     mode,            // the mode actually priced: plane | car | train | bus
    requested_mode:     want,
    // T1100: why any way picked this mode (lib/wayChoice.js reason), or null.
    way_reason:         choice?.reason || null,
    // T582: the train or bus journey in the total, group return, when priced.
    way_total:          mode === 'train' ? round2(trainWay) : mode === 'bus' ? round2(busWay) : null,
    drivable,

    // Can you actually fly here for these dates? Distinct from transport_mode:
    // in plane mode a flightless destination is quietly priced as a drive, and
    // this is the flag that keeps the UI honest about that.
    plane_reachable:    planeGrand != null,
    // Set only when the flight lands at a *nearby* airport rather than this
    // destination's own: { kind: 'shuttle' | 'rental', city, iata, road_km, ... }
    via_airport:        viaAirport,

    // The air route (present when one exists; no fare, T511)
    origin:             route?.origin || null,
    anchor_airport:     route?.anchor_airport || null,

    // The return flight in the plane total (T518), or null when none was
    // found near these dates: { out, back, total } for the group, the legs
    // as flights/flights.js returns them (airline, date, price a seat, checked).
    flight:             flightRt ? {
      out: flightRt.out, back: flightRt.back, total: round2(flightRt.total),
      perSeat: round2(flightRt.perSeat), bags: round2(flightRt.bags), bagsKnown: flightRt.bagsKnown,
    } : null,
    flight_total:       round2(flightTotal),
    // E4c: the baby's lap fee, both ways, for the party (in plane_grand_total).
    lap_fee_total:      lapTotal,
    // E1 (B-4): a plane total with no fare in it leaves the flight out; callers sort it after complete totals and keep it out of price bounds.
    no_fare:            mode === 'plane' && planeGrand != null && !flightRt,

    // Driving (present when drivable)
    driving:            driving,         // group-total breakdown (fuel + tolls)
    // The point the drive was measured from, so the receipt can name it rather
    // than saying "from your airport" about a road trip. Null when the fallback
    // origin airport supplied the coordinates.
    drive_from:         driving ? (choices.drive_home?.name || null) : null,

    // Local transport / rental at the destination
    local_transport:    lt,
    rental:             rental,          // group-total breakdown (null if not needed)
    rental_total:       round2(rentalTotal),

    // Accommodation (per person + totals)
    // v18 (T534): how the bed was found, measured | nearby | modelled.
    accom_level:        bedLine.quality,
    accom_source:       bedLine.provenance?.from || null,
    accom_per_person:   round2(accomPerPerson),
    accom_total:        round2(accomTotal),
    // Stay tier actually priced ('home' when no tier chosen or none measured)
    // + the honesty flag for a requested-but-unmeasured tier.
    stay_tier:          bedLine.basis?.tier || 'home',
    stay_tier_fallback: !!bedLine.basis?.tierFallback,
    stay_tiers_available: tiersAt(dest),

    // On-the-ground (per person + totals)
    cost_level:         dest.costs?.level || null,
    price_source:       dest.costs?.price_source || null,
    ground_per_person:  round2(groundPerPerson),
    ground_total:       round2(groundTotal),

    // The plane and car totals (for the comparison) + the selected one.
    // The style's own extras for the whole party (0 when not set).
    souvenirs_total:    round2(extras.souvenirsEur),
    margin_total:       round2(extras.marginEur),

    plane_grand_total:  planeGrand != null ? round2(withExtras(planeGrand)) : null,
    car_grand_total:    carGrand != null ? round2(withExtras(carGrand)) : null,
    grand_total:        round2(grandTotal),
    grand_total_pp:     round2(grandPerPerson),
  };
}

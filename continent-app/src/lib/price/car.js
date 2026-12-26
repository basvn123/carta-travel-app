/**
 * The car (T702, plan F6 and section 3): one hire model for every price that
 * holds a car. The model is the price configuration's (config/pricing.json
 * car.model, car.rental_by_country, car.fuel_by_country), the same values
 * car_layer.py bakes as meta.car_model, so the day price, the trip price and
 * the planner's car line read one table.
 *
 * A party pays for as many cars as it fills (car.model car_capacity): seven
 * people are two cars. That step is the one place a larger party pays more a
 * person (V6), and the line's basis names it (`cars`).
 */
import { round2 } from '../math.js';
import { rule } from './config.js';
import { carsOf, hireCarsRate } from '../party.js';
import { haversineKm } from '../nearby.js';
import { islandAt, landmassOf } from '../countryTransport.js';
import { isOn } from '../flags.js';
import { resolveGroundFare } from '../groundFares.js';
import { tollOf, countryAt } from './tolls.js';

const CAR = rule('car.model');

export const ENGINE_CAR_MODEL = Object.freeze({
  ...rule('car.model'),
  rental_eur_per_day_by_iso2: rule('car.rental_by_country'),
  fuel_price_by_iso2: rule('car.fuel_by_country'),
});

/** Rental-car cost for the whole trip (group total), from the car model:
 *  per-country day rate x seasonality x weekly discount. Groups bigger than
 *  one car's capacity pay for as many cars as they fill. Moved here from
 *  lib/transport.js (T712) so the day price does not load the leg engine. */
export function rentalEstimate(carModel, iso2, days, startDate, groupSize = 1) {
  if (!carModel || !days || days <= 0) return null;
  const byIso = carModel.rental_eur_per_day_by_iso2 || {};
  let rate = byIso[iso2] ?? carModel.rental_eur_per_day_default ?? CAR.rental_eur_per_day_default;
  const month = startDate ? Number(startDate.slice(5, 7)) : null;
  const season = month ? (carModel.rental_seasonality?.[String(month)] ?? 1) : 1;
  rate *= season;
  const cars = carsOf(groupSize, carModel.car_capacity);
  let total = rate * days * hireCarsRate(groupSize, cars);
  if (days >= 7 && carModel.rental_weekly_discount_pct) {
    total *= 1 - carModel.rental_weekly_discount_pct / 100;
  }
  return { eur_total: round2(total), eur_per_day: round2(total / days), days, cars };
}

/** The car model a screen prices with: the wire's when it has one (the same
 *  values), else the configuration's. */
export const carModelOf = (data) => data?.meta?.car_model || ENGINE_CAR_MODEL;

/**
 * What a hired car costs at the stops (R4), beyond the hire: a night's
 * parking by the stop's place class (unknown as a town) and a short daily
 * drive (car.local km_per_day) at the car model's consumption and the stop
 * country's fuel price, each per car. The figures are deliberately low (see
 * the rule's source): parking is often free outside cities, and an estimate
 * that adds money should not be the reason a trip looks dear.
 *
 *   stops  [{ nights, dest }] (quoteTrip's stopDetails)
 *   -> { parking_eur, fuel_eur, km, eur_total, cars, stops: [{ id, nights, parking_eur, fuel_eur }] }
 */
export function carLocalCost(stops, cars, model = ENGINE_CAR_MODEL) {
  const { parking_eur_per_night: park, km_per_day: km } = rule('car.local');
  const fuelBy = model?.fuel_price_by_iso2 || ENGINE_CAR_MODEL.fuel_price_by_iso2;
  const litres = (model?.consumption_l_per_100km ?? CAR.consumption_l_per_100km) / 100;
  const n = Math.max(1, cars || 1);
  const rows = [];
  for (const s of stops || []) {
    const nights = Math.max(0, Math.round(s?.nights || 0));
    if (!nights || !s?.dest) continue;
    const perNight = park[s.dest.place?.class] ?? park.town;
    const fuel = fuelBy?.[s.dest.iso2] ?? model?.fuel_price_eur_per_l ?? CAR.fuel_price_eur_per_l;
    rows.push({
      id: s.destinationId ?? s.dest.id ?? null,
      nights,
      parking_eur: round2(perNight * nights * n),
      fuel_eur: round2(km * litres * fuel * nights * n),
    });
  }
  const parking = round2(rows.reduce((t, r) => t + r.parking_eur, 0));
  const fuelEur = round2(rows.reduce((t, r) => t + r.fuel_eur, 0));
  return {
    parking_eur: parking, fuel_eur: fuelEur,
    km: km * rows.reduce((t, r) => t + r.nights, 0) * n,
    eur_total: round2(parking + fuelEur), cars: n, stops: rows,
  };
}

/**
 * Hire for the party: { eur_total, eur_per_day, days, cars } or null.
 * `start` is a 'YYYY-MM-DD' (its month sets the season) or null.
 */
export function carHire(iso2, days, start, seats, model = ENGINE_CAR_MODEL) {
  return rentalEstimate(model, iso2, days, start, seats);
}

/* ---- The one car trip (E4b, ROADMAP D13, decision 2026-11-24) ----------------
 * Three car prices of one drive became one: Explore's was fuel at a flat price and
 * a flat toll, Places' the destination country's fuel and the Brussels corridor,
 * the leg engine's the two countries' average. `carTrip` is the one price; the
 * leg engine's car mode, drivingEstimate, groundReturn and the airport access
 * drive call it, so a drive costs the same on every screen. */

/** The hours of a road leg: slower on short legs (town streets), faster on a long motorway run,
 *  plus a quarter of an hour to get out of town and parked. The one speed curve of every screen. */
export function carHours(roadKm) {
  const kmh = roadKm <= 60 ? 65 : roadKm <= 150 ? 74 : roadKm <= 400 ? 84 : 93;
  return roadKm / kmh + 0.15;
}

const pointOf = (p) => ({
  lat: p?.city_lat ?? p?.lat, lon: p?.city_lon ?? p?.lon,
  iso2: p?.iso2 ?? null, name: p?.name || p?.city || '', local_transport: p?.local_transport || null, landmass: p?.landmass || null,
});
const finite = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon);

const landMemo = new WeakMap();

/**
 * A point with no road flag of its own (a home, a journey's start) with the landmass it stands on (E4a): the island box
 * it falls in (config/islands.json), else the landmass of the nearest catalogue place within `way.choice`
 * home_landmass_km. A place inside a box says nothing about a home outside it: Bacoli lies nearest to Procida, over the water. A home in Manacor is on Mallorca, a home in Belfast on Ireland. A place counts from its town and from its airport, so a home that is only a home airport resolves too. Further
 * off, or with E4 at old, the point comes back as it was and reads by its country (landmassOf).
 */
export function onLandmass(point, destinations) {
  if (!isOn('E4') || !destinations || point?.landmass || !Number.isFinite(point?.lat) || !Number.isFinite(point?.lon)) return point;
  const island = islandAt(point);
  if (island) return { ...point, landmass: island };
  let memo = landMemo.get(destinations);
  if (!memo) { memo = new Map(); landMemo.set(destinations, memo); }
  const key = `${point.lat},${point.lon}`;
  if (!memo.has(key)) {
    let best = null;
    let km = rule('way.choice').home_landmass_km;
    for (const d of Object.values(destinations)) {
      if (islandAt(d)) continue;
      for (const [lat, lon] of [[d?.city_lat, d?.city_lon], [d?.lat, d?.lon]]) {
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        const far = haversineKm(point.lat, point.lon, lat, lon);
        if (far < km) { km = far; best = d; }
      }
    }
    memo.set(key, best ? landmassOf(best) : null);
  }
  const landmass = memo.get(key);
  return landmass ? { ...point, landmass } : point;
}

/**
 * Can the car go from `from` to `to`? One reach rule (E4a, B-2): the same landmass, never the raw
 * `road_connected` flag (it called all of Great Britain and Ireland islands). Britain and the continent, and
 * Britain and Ireland, are crossed by the Channel Tunnel or a ferry deck, priced in the trip;
 * any other pair of landmasses (Mallorca, Sicily, Crete) needs a ferry the app does not price. A home is read by the
 * landmass onLandmass gave it, else by its country.
 *   -> { ok: true, sea: null | 'channel' | 'irishsea' } or { ok: false, why: 'ferry' }
 */
export function carReach(from, to) {
  const a = pointOf(from);
  const b = pointOf(to);
  const home = { iso2: a.iso2 || (finite(a) ? countryAt(a.lat, a.lon) : null) || null, city: a.name, local_transport: a.local_transport, landmass: a.landmass, lat: a.lat, lon: a.lon };
  const lmA = landmassOf(home);
  const lmB = landmassOf(to);
  if (lmA === lmB) return { ok: true, sea: null };
  const pair = [lmA, lmB].sort().join('|');
  if (pair === 'britain|continent') return { ok: true, sea: 'channel' };
  if (pair === 'britain|ireland') return { ok: true, sea: 'irishsea' };
  return { ok: false, why: 'ferry' };
}

/**
 * The price of driving from `from` to `to` for a party (fuel, tolls, vignettes, a sea crossing),
 * one way or there and back.
 *
 *   from, to   points with lat and lon (a place's city centre is used); iso2 on each when known
 *   party      { seats }: every seat a car must hold, babies included (E2 carSeats)
 *   model      the car model (meta.car_model, else the configuration's)
 *   opts       roundTrip: there and back (a vignette is bought once);
 *              roadKm: a road distance the caller already has (the leg engine's);
 *              sea: 'channel' | 'irishsea' to add the crossing, else carReach says
 *   -> { roadKm, straightKm, hours, cars, fuelPrice, fuel, tolls, vignettes, vignetteItems, ferry, eur, notes, countries, sea }
 *      or null: no road (a landmass needing a ferry) or no position.
 *   `tolls` is the distance toll and the crossings, `vignettes` the vignettes, both for every car;
 *   `vignetteItems` the vignettes by country, [{ iso2, eur }], for a trip that buys each once (tolls.js vignetteBook).
 */
export function carTrip(from, to, party = { seats: 1 }, model = ENGINE_CAR_MODEL, { roundTrip = false, roadKm = null, sea = undefined } = {}) {
  const a = pointOf(from);
  const b = pointOf(to);
  const placed = finite(a) && finite(b);
  const m = { ...ENGINE_CAR_MODEL, ...(model || {}) };
  let crossing = sea;
  if (crossing === undefined) {
    if (!placed) crossing = null;
    else {
      const reach = carReach(from, to);
      if (!reach.ok) return null;
      crossing = reach.sea;
    }
  }
  const SEA = crossing ? rule('car.toll').sea[crossing] : null;
  const straightKm = placed ? haversineKm(a.lat, a.lon, b.lat, b.lon) : null;
  const road = roadKm ?? (straightKm == null ? null : straightKm * (SEA ? SEA.road_factor : m.road_detour_factor));
  if (!(road > 0)) return null;
  const cars = carsOf(party.seats, m.car_capacity);
  const legs = roundTrip ? 2 : 1;
  // Fuel: the average of the two countries' prices (B-1), the model's flat price where one is unknown.
  const priceOf = (p) => (p.iso2 || (finite(p) ? countryAt(p.lat, p.lon) : null));
  // DEFAULT_CAR_MODEL carries an empty country table; an empty table is no table.
  const byIso = Object.keys(m.fuel_price_by_iso2 || {}).length ? m.fuel_price_by_iso2 : ENGINE_CAR_MODEL.fuel_price_by_iso2;
  const flat = m.fuel_price_eur_per_l;
  const fuelPrice = ((byIso[priceOf(a)] ?? flat) + (byIso[b.iso2 ?? priceOf(b)] ?? flat)) / 2;
  const fuel = cars * legs * (road / 100) * m.consumption_l_per_100km * fuelPrice;
  // Tolls: the countries the line crosses; with no positions the model's flat allowance.
  let tolls;
  let vignettes = 0;
  let vignetteItems = [];
  let notes = [];
  let countries = null;
  if (placed) {
    const t = tollOf(a, b, b.iso2);
    tolls = cars * legs * (t.distanceOneWay + t.crossingsOneWay);
    vignettes = cars * t.vignettesEur;
    vignetteItems = t.vignettes.map((v) => ({ iso2: v.iso2, eur: round2(cars * v.eur) }));
    notes = t.notes;
    countries = t.countries;
  } else {
    tolls = cars * legs * (road / 100) * (m.toll_eur_per_100km || 0);
  }
  let ferry = 0;
  if (crossing) {
    const fare = resolveGroundFare({ mode: 'ferry', sea: crossing, km: road, straightKm });
    ferry = cars * legs * fare.eur;
  }
  const hours = carHours(road) + (SEA ? SEA.extra_hours : 0);
  return {
    roadKm: Math.round(road), straightKm: straightKm == null ? null : Math.round(straightKm), hours: round2(hours), cars,
    fuelPrice: round2(fuelPrice), fuel: round2(fuel), tolls: round2(tolls), vignettes: round2(vignettes), vignetteItems, ferry: round2(ferry),
    eur: round2(fuel + tolls + vignettes + ferry), notes, countries, sea: crossing,
  };
}

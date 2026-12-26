/**
 * The way there, for the whole catalogue at once (T579, T582).
 *
 * Explore prices the days at a place (costIndex.js) and, beside that, how
 * the traveller gets there: the travel mode on the settings line decides
 * which way. A flight comes from the home airport's sweep (flights.js); a
 * train, a coach or the car is priced here, from the traveller's own From
 * point to the town, through the same leg estimator the trip planner uses
 * (transport.js legTransportOptions: the per-country fares, the landmass
 * rule for islands, fuel and tolls for the car).
 *
 * The party (T579) decides how a figure splits. Seats are adults plus
 * children; babies sit on a lap and take no seat and no bed:
 *   - a plane seat costs a child what it costs an adult (the low-cost rule),
 *     a baby flies on a lap for a small fee a leg
 *   - a train or coach ticket costs a child half, a baby nothing
 *   - the car is shared by every seat in it
 *   - a child eats about 60 percent of an adult day, a baby adds a little
 * Every figure here is an estimate and is shown with the estimate mark.
 *
 * Pure: no fetching, no React.
 */
import { legTransportOptions } from './transport.js';
import { partyOf, flightPerSeat, CHILD_TICKET_SHARE } from './party.js';
import { isOn } from './flags.js';
import { chooseWay, wayKm, transferMinutesOf } from './wayChoice.js';
import { rule } from './price/config.js';
import { onLandmass } from './price/car.js';
import { shoreOf } from './price/ferry.js';
import { landmassOf, trainOverHours } from './countryTransport.js';

export { partyOf, foodShare, ticketShare, flightPerSeat, BABY_LAP_FEE_LEG } from './party.js';

/** The ways the settings line cycles through, in its order. */
export const TRAVEL_MODES = ['any', 'plane', 'train', 'bus', 'car'];
export const GROUND_MODES = ['train', 'bus', 'car'];

export function nextMode(mode) {
  const i = TRAVEL_MODES.indexOf(mode);
  return TRAVEL_MODES[(i + 1) % TRAVEL_MODES.length];
}

/** A mode the app does not know (an old link) reads as any way. */
export function travelMode(choices) {
  const m = choices?.transport_mode;
  return TRAVEL_MODES.includes(m) ? m : 'any';
}

// A ground journey longer than this one way is not a way anyone takes: one cap for every screen
// (config way.choice max_ground_hours; B-11: Places and the planner used to price a 24 hour drive).
export const MAX_GROUND_HOURS = rule('way.choice').max_ground_hours;

const isoCache = new WeakMap();
/** Country name to ISO2, read off the catalogue (origins carry a name only). */
function isoForCountry(destinations, name) {
  if (!destinations || !name) return null;
  let map = isoCache.get(destinations);
  if (!map) {
    map = new Map();
    for (const d of Object.values(destinations)) {
      if (d?.country && d.iso2 && !map.has(d.country)) map.set(d.country, d.iso2);
    }
    isoCache.set(destinations, map);
  }
  return map.get(name) || null;
}

const finite = (p) => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon);

/** Where the traveller starts: the place they named (drive_home), else the
 *  town of their home airport. { lat, lon, iso2, country, name } or null;
 *  with E4 on also the `landmass` it stands on (price/car.js onLandmass). */
export function homePoint(choices, data) {
  const dests = data?.destinations;
  const h = choices?.drive_home;
  if (finite(h)) {
    return onLandmass({
      lat: h.lat, lon: h.lon, name: h.name || '',
      country: h.country || '',
      iso2: h.iso2 || isoForCountry(dests, h.country) || null,
    }, dests);
  }
  const o = data?.meta?.origins?.[choices?.origin];
  if (o && Number.isFinite(o.lat) && Number.isFinite(o.lon)) {
    return onLandmass({ lat: o.lat, lon: o.lon, name: o.city || o.name || '', country: o.country || '', iso2: isoForCountry(dests, o.country) }, dests);
  }
  return null;
}

/**
 * The return journey by train, coach or car from `home` to `dest` for the
 * party: { mode, perPerson, total, hours } or null when that way does not
 * reach the place (a sea crossing, no railway, too long a ride). With the
 * catalogue (`allDests`, E4) a place a short ferry away is priced to the
 * shore town and marked `ferry: true` (price/ferry.js), but not by a way that
 * goes over itself: the train to Sicily rides onto the ferry.
 */
export function groundReturn(dest, home, mode, party, allDests = null) {
  if (!dest || !finite(home) || !GROUND_MODES.includes(mode)) return null;
  const whole = rideTo(dest, home, mode, party);
  const goesOver = mode === 'train' && trainOverHours(landmassOf(home), landmassOf(dest)) != null;
  const shore = whole || goesOver ? null : shoreOf(dest, home, allDests);
  const r = shore && rideTo(shore, home, mode, party);
  return r ? { ...r, ferry: true } : whole;
}

function rideTo(dest, home, mode, party) {
  const p = party || partyOf(null);
  let leg;
  try {
    // E2 (B-9, owner default 2): a baby takes a car seat, so the cars a drive pays are counted over
    // every car seat, the same count the planner and the day card use; a ticket is still per seat.
    leg = legTransportOptions(home, dest, mode === 'car' && isOn('E2') ? p.carSeats : p.seats);
  } catch {
    return null;
  }
  const m = leg?.modes?.[mode];
  if (!m || !(m.hours > 0) || m.hours > MAX_GROUND_HOURS) return null;
  const total = mode === 'car'
    ? m.eur_total * 2 - (m.vignette_eur || 0) // E4b: a vignette is bought once, there and back (the field exists with E4 on)
    : m.eur_pp * 2 * (p.adults + CHILD_TICKET_SHARE * p.children);
  if (!Number.isFinite(total)) return null;
  return { mode, perPerson: total / p.seats, total, hours: m.hours };
}

/** The ways that go all the way; the ones that stop at the shore (`ferry`) only when there is no other. */
export const wholeWays = (ways) => {
  const whole = ways.filter((w) => !w.ferry);
  return whole.length ? whole : ways;
};

/**
 * The way a card shows for one place under the chosen mode.
 *   flight  the cheapest return flight a seat from the sweep ({ perSeat, airline, minutes? }) or null
 * Returns { mode, perPerson, airline? } or null (the mode does not reach it).
 * 'any' weighs every way that reaches the place on door-to-door time and
 * cost, and flies above a distance when a fare exists (T1100, D13,
 * lib/wayChoice.js); it used to be the cheapest, which put a car to Bergen.
 * A way that stops at the shore (`ferry`, E4) stands only where no whole way does.
 */
export function wayFor(dest, mode, { home, party, flight = null, ground = null, allDests = null } = {}) {
  const found = [];
  if ((mode === 'plane' || mode === 'any') && flight?.perSeat > 0) {
    // E4c (D13): `flight.door` is the airport flown to and the minutes into town (never money, owner note 86).
    const door = flight.door || null;
    found.push({
      mode: 'plane', perPerson: flightPerSeat(flight.perSeat, party), airline: flight.airline || null,
      ...(door ? { airport: door.airport, transferMinutes: door.transferMinutes } : {}),
      ...(door?.ferry ? { ferry: true } : {}),
      ...(Number.isFinite(flight.minutes) ? { minutes: flight.minutes } : {}),
      // G12: a route's median fare, not a fare for any date; the price
      // sheet labels it. `from` is the home airport it was priced from.
      ...(flight.typical ? { typical: true } : {}),
      ...(flight.from ? { from: flight.from } : {}),
      ...(flight.dates ? { dates: flight.dates } : {}),
    });
  }
  for (const g of GROUND_MODES) {
    if (mode !== g && mode !== 'any') continue;
    // `ground` (G12): a memo of groundReturn for this start and party, so a
    // date change does not re-run 3,868 leg estimates (lib/settings/ways.js).
    const r = ground ? ground(g) : groundReturn(dest, home, g, party, allDests);
    if (r) found.push({ mode: g, perPerson: r.perPerson, hours: r.hours, ...(r.ferry ? { ferry: true } : {}) });
  }
  const ways = wholeWays(found);
  if (!ways.length) return null;
  const doorMinutes = ways.find((w) => w.mode === 'plane')?.transferMinutes;
  const choice = chooseWay(ways, { km: wayKm(home, dest), transferMinutes: Number.isFinite(doorMinutes) ? doorMinutes : transferMinutesOf(dest) });
  const pick = choice && ways.find((w) => w.mode === choice.pick);
  return pick || ways.reduce((a, b) => (b.perPerson < a.perPerson ? b : a));
}

/**
 * The way a row keeps when its mode has no figure (G12, D10): wayFor gives
 * null for a ride over MAX_GROUND_HOURS, a gap in the leg data, no start
 * point or no flight known, so the row says "not known yet", never "no
 * route", and never leaves the list. perPerson null keeps every reader
 * that checks `perPerson > 0` drawing nothing.
 */
export function notKnownWay(mode) {
  return { mode: TRAVEL_MODES.includes(mode) ? mode : 'any', perPerson: null, notKnown: true };
}

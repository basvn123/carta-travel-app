/*
 * The E4 one way there's harness (G1, ROADMAP G4, logic wave 4). It runs the REAL
 * app code of every screen that prices the way to a place, twice, with flag E4
 * forced to old and to new (lib/flags.js withFlags), and reduces each answer to a
 * few scalars a golden case can state:
 *
 *   explore   the settings line's way for a row   lib/settings/ways.js wayRowsFor
 *   place     the place page's ways               browse/placeWays.js waysThere
 *   places    the Places list's composed trip     lib/price/compose.js quoteComposed
 *   planner   the trip planner's own-car drive    lib/price/trip.js quoteTrip
 *
 * The catalogue is real places cut from the wire (way-places.json); the flight
 * file is a stand-in sweep built here from FARE_EUR (a distance stand-in, NOT a
 * measured price, like scripts/way_choice_pairs.mjs): every golden case states
 * a rule, not a fare. Time is fixed (NOW) so a sweep's ages do not drift.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withFlags } from '../../../src/lib/flags.js';
import { wayRowsFor } from '../../../src/lib/settings/ways.js';
import { waysThere } from '../../../src/browse/placeWays.js';
import { quoteComposed } from '../../../src/lib/price/compose.js';
import { quoteTrip } from '../../../src/lib/tripTotal.js';
import { groundReturn, partyOf } from '../../../src/lib/travelWay.js';
import { withOriginRoutes, destAnchor } from '../../../src/lib/origins.js';
import { drivingEstimate, airRoute, haversineKm } from '../../../src/lib/runtime_pricing.js';
import { atDates, DEFAULT_PRICE_REQUEST } from '../../../src/lib/price/request.js';
import { pickLeg, sweptDay } from '../../../src/lib/flights/flights.js';

const here = dirname(fileURLToPath(import.meta.url));
const FX = JSON.parse(readFileSync(resolve(here, '../../../tests/fixtures/logic-golden/way-places.json'), 'utf8'));
export const HOMES = FX.homes;
export const NOW = Date.parse('2027-01-10T12:00:00Z');
export const DEPART = '2027-02-12';
export const RETURN = '2027-02-16';
const TOLL_FROM = { lat: 50.8466, lon: 4.3528 };   // meta.home of the wire: the pipeline's corridor start

/** One-way fare a seat, a distance stand-in: 20 euro and 4.5 cents a straight km. */
export const FARE_EUR = (km) => Math.round(20 + 0.045 * km);

/** The stand-in sweep file for one home airport: every day of February 2027, both ways, to every airport of the catalogue. */
export function flightFile(homeKey) {
  const home = HOMES[homeKey];
  const checked = Math.floor((NOW - 86400000) / 60000);
  const to = {}; const back = {};
  for (const d of Object.values(FX.destinations)) {
    const code = d.tier === 'airport' ? d.iata : null;
    if (!code || code === home.airport) continue;
    const fare = FARE_EUR(haversineKm(home.lat, home.lon, d.lat, d.lon));
    to[code] = {}; back[code] = {};
    for (let day = 1; day <= 28; day++) {
      const date = `2027-02-${String(day).padStart(2, '0')}`;
      to[code][date] = [fare, 'FR', '09:00', '11:30', 0, checked];
      back[code][date] = [fare, 'FR', '17:00', '19:30', 0, checked];
    }
  }
  return { from: home.airport, to, back };
}

const destinationsFor = (homeKey) => withOriginRoutes({
  destinations: structuredClone(FX.destinations), meta: { origins: FX.origins, home: TOLL_FROM },
}, HOMES[homeKey].airport).destinations;

// The stay is the same whichever way you come (priceDay), so the harness hands every screen one stand-in day
// and only the way is under test.
const STAY_DAY = { dayEur: 100, stayEur: 60, foodEur: 40, lines: [{ key: 'bed', status: 'included', quality: 'measured', basis: { tier: 'home' } }, { key: 'food', status: 'included' }] };
const SEATS = (p) => p.adults + (p.children || 0);
const partyChoices = (p) => ({ group_size: SEATS(p), children: p.children || 0, babies: p.babies || 0 });

/** What the four screens answer for one way (`mode`: any, plane, train, bus, car) from one home to one place. */
export function surfaces({ from, to, mode = 'any', party: p = { adults: 2 } }) {
  const home = HOMES[from];
  const dests = destinationsFor(from);
  const dest = dests[to];
  const file = flightFile(from);
  const party = partyOf(partyChoices(p));
  const request = { ...atDates(DEFAULT_PRICE_REQUEST, DEPART, RETURN), transport: mode };
  const choices = { ...partyChoices(p), transport_mode: mode, drive_home: home, origin: home.airport, origin_pref: 'auto' };
  const realNow = Date.now;
  Date.now = () => NOW;
  try {
    const out = {};
    // explore
    const ex = wayRowsFor({ rows: [{ id: to, cost: {} }], destinations: dests, files: [file], request, mode, home, party, now: NOW }).get(to).cost.way;
    out.explore = ex && ex.perPerson > 0 ? { mode: ex.mode, eur: Math.round(ex.perPerson * party.seats * 100) / 100 } : null;
    // place page
    const w = waysThere({ dest, anchor: destAnchor(dest) || null, allDests: dests, home, party, flights: [file], request });
    const row = w && (mode === 'any' ? w.rows.find((r) => r.mode === w.pick) : w.rows.find((r) => r.mode === mode));
    out.place = row ? { mode: row.mode, eur: Math.round(row.perPerson * party.seats * 100) / 100 } : null;
    // places list
    const q = quoteComposed(dest, DEPART, RETURN, choices, dests, {
      flights: file, tollFrom: TOLL_FROM, ground: (d, m) => groundReturn(d, home, m, party), day: STAY_DAY,
    });
    const wayEur = (r) => (r.transport_mode === 'car' ? r.driving?.total
      : r.transport_mode === 'plane' ? r.flight_total + (r.lap_fee_total || 0) + r.transfer_total + r.rental_total : r.way_total);
    out.places = q && Number.isFinite(wayEur(q)) ? { mode: q.transport_mode, eur: Math.round(wayEur(q) * 100) / 100 } : null;
    // planner: the own-car drive (the one way the planner prices from the traveller's own door)
    if (mode === 'car') {
      const t = quoteTrip({
        stops: [{ destinationId: to, nights: 4, activities: [] }], tripStart: DEPART, tripEnd: RETURN,
        groupSize: SEATS(p), children: p.children || 0, babies: p.babies || 0, transportPref: 'owncar',
        baggage: 'priority_10kg', ownFlight: null, carHome: { lat: home.lat, lon: home.lon, name: home.name }, stayTier: 'home', lifestyle: null,
      }, { data: { destinations: dests, meta: { origins: FX.origins, home: TOLL_FROM, selected_origin: home.airport } } });
      const d = t?.driveLegs;
      out.planner = d?.out && d?.home ? { mode: 'car', eur: Math.round((d.out.ground_total + d.home.ground_total) * 100) / 100 } : null;
    }
    return out;
  } finally { Date.now = realNow; }
}

const eurs = (o) => Object.values(o).filter(Boolean).map((x) => x.eur);

/** One golden case, answered by whatever flag E4 is now. */
function answer(c) {
  const p = c.party || { adults: 2 };
  if (c.kind === 'drivable') {
    // E4a: is the place a drive from this home, and does a drive exist on every screen that prices one
    const s = surfaces({ from: c.from, to: c.to, mode: 'car', party: p });
    return { explore: s.explore?.mode === 'car', place: s.place?.mode === 'car', places: s.places?.mode === 'car', planner: s.planner?.mode === 'car' };
  }
  if (c.kind === 'airport') {
    // E4a and B-14: the airport the plane way flies to, and the airport the page names
    const dests = destinationsFor(c.from);
    const dest = dests[c.to];
    const r = airRoute(dest, { origin_pref: 'auto' }, dests);
    return { flies: r.route?.anchor_airport || null, named: destAnchor(dest) || null };
  }
  if (c.kind === 'agree') {
    // E4b, E4c: every screen prices the way within one euro of the others, on one mode
    const s = surfaces({ from: c.from, to: c.to, mode: c.mode, party: p });
    const list = Object.values(s).filter(Boolean);
    const e = eurs(s);
    return {
      screens: list.length,
      sameMode: new Set(list.map((x) => x.mode)).size === 1,
      withinEur1: e.length > 0 && Math.max(...e) - Math.min(...e) <= 1,
      mode: list[0]?.mode || null,
    };
  }
  if (c.kind === 'cap') {
    // B-11: one cap on the ground ways; which screens still price the ride
    const s = surfaces({ from: c.from, to: c.to, mode: 'car', party: p });
    return { explore: s.explore?.mode === 'car', place: s.place?.mode === 'car', places: s.places?.mode === 'car', planner: s.planner?.mode === 'car' };
  }
  if (c.kind === 'doorToDoor') {
    // B-3, A-16, owner default 6: the plane way carries the transfer, the hire where the place needs one and the baby's lap fee,
    // and every screen that prices it agrees
    const s = surfaces({ from: c.from, to: c.to, mode: 'plane', party: p });
    const list = Object.values(s).filter(Boolean);
    const e = eurs(s);
    const bare = surfaces({ from: c.from, to: c.to, mode: 'plane', party: { adults: p.adults, children: p.children || 0 } });
    return {
      screens: list.length,
      withinEur1: e.length > 0 && Math.max(...e) - Math.min(...e) <= 1,
      lapFeeOnEveryScreen: !p.babies || ['explore', 'place', 'places'].every((k) => (s[k]?.eur ?? 0) > (bare[k]?.eur ?? Infinity)),
    };
  }
  if (c.kind === 'named') {
    // K-2, K-11: the way chosen is the way priced; a way that cannot be priced says so
    const s = surfaces({ from: c.from, to: c.to, mode: c.mode, party: p });
    return { explore: s.explore?.mode ?? null, place: s.place?.mode ?? null, places: s.places?.mode ?? null };
  }
  if (c.kind === 'pick') return pickAnswer(c);
  throw new Error(`way case ${c.id}: unknown kind ${c.kind}`);
}

/** B-7, B-12, B-13: what the planner's leg pick finds in a swept file. */
function pickAnswer(c) {
  const realNow = Date.now;
  Date.now = () => NOW;
  try {
    const checked = Math.floor((NOW - (c.ageDays ?? 1) * 86400000) / 60000);
    const day = (date) => (c.sweep[date] === null
      ? (c.nullChecked === undefined ? null : [null, null, null, null, null, Math.floor((NOW - c.nullChecked * 86400000) / 60000)])
      : [c.sweep[date], 'FR', '09:00', '11:00', 0, checked, ...(c.tier ? [c.tier] : [])]);
    const days = Object.fromEntries(Object.keys(c.sweep).map((d) => [d, day(d)]));
    const file = { from: 'BRU', to: { GVA: days }, back: { GVA: days }, ...(c.v2 ? { version: 2 } : {}) };
    const leg = pickLeg({ file, live: c.live ? { checked: new Date(NOW).toISOString(), flights: c.live } : null, dir: c.dir || 'out', airport: 'GVA', date: c.date, now: NOW, ...(c.after ? { after: c.after } : {}) });
    return { price: leg ? leg.price : leg === null ? 'none' : 'unknown', date: leg?.date ?? null, exact: sweptDay(file, 'out', 'GVA', c.date, NOW) !== undefined };
  } finally { Date.now = realNow; }
}

export const wayPaths = {
  old: (c) => withFlags({ E4: 'old' }, () => answer(c)),
  new: (c) => withFlags({ E4: 'new' }, () => answer(c)),
};

/* ---- the persona view (shadow diff and characterisation snapshot) ---- */

/** A persona's home: Brussels unless the persona starts in London. */
const homeOfPersona = (persona) => (persona.home === 'LON' ? 'LON' : 'BRU');
const PLACES = ['gem:annecy', 'gem:york', 'PMI', 'gem:galway-cliffs', 'gem:bruges', 'LIS'];

/** What one persona sees from the E4 sites: the way and its price (the whole party, return) to six places. */
export function personaWay(persona, which) {
  const [adults, children, babies] = { 'family-toddler': [2, 0, 1], 'beach-family': [2, 2, 0], 'friends-out': [4, 0, 0], skier: [4, 0, 0], backpacker: [1, 0, 0] }[persona.id]
    || ({ couple: [2, 0, 0], friends: [4, 0, 0], solo: [1, 0, 0], family: [2, 2, 0] }[persona.taste?.party] || [2, 0, 0]);
  const from = homeOfPersona(persona);
  return withFlags({ E4: which }, () => PLACES.map((to) => {
    const s = surfaces({ from, to, mode: 'any', party: { adults, children, babies } });
    const say = (x) => (x ? `${x.mode} ${Math.round(x.eur)}` : 'no way');
    return { place: to, line: `explore ${say(s.explore)}, place ${say(s.place)}, places ${say(s.places)}` };
  }));
}

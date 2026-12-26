/**
 * The way there from the traveller's home, by every mode the app prices
 * (T912, T913): the return flight from the home airport's sweep and the
 * train, coach and car from the traveller's own From point, through the same
 * models the Explore card and the price card use (lib/price/flight.js,
 * flights/flights.js, lib/travelWay.js). Nothing is invented: a mode the
 * models cannot price for this place is left out.
 *
 *   waysThere({ dest, anchor, home, party, flights, request, bagKey })
 *     -> { from, rows: [{ mode, perPerson, minutes?, hours?, dep?, arr?,
 *          airline?, iata?, doorHours }], cheapest, fastest, pick, reason }
 *        or null when no mode is priced. A row with `ferry: true` stops at the
 *        shore (price/ferry.js): the ferry is not in its price.
 *
 * T1100 (D13): `pick` is the way the card opens on, by door-to-door time and
 * cost and the flight above a distance (lib/wayChoice.js); `fastest` counts
 * the door-to-door hours, so a flight is not "fastest" on its air time alone.
 *
 * Pure: no fetching, no React.
 */
import { cheapestFlight } from '../lib/price/flight.js';
import { groundReturn, flightPerSeat, wholeWays, GROUND_MODES } from '../lib/travelWay.js';
import { chooseWay, legDuration, wayKm, transferMinutesOf } from '../lib/wayChoice.js';
import { isOn } from '../lib/flags.js';
import { hireFor, planeRoutes, planeWay, pricedRoute } from '../lib/price/planeWay.js';
import { carReach, onLandmass } from '../lib/price/car.js';
import { round2 } from '../lib/math.js';

const hhmm = (s) => {
  const m = typeof s === 'string' ? /^(\d{1,2}):(\d{2})/.exec(s) : null;
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
};

export { legDuration };

/**
 * The hire car in the place card's total (E4c, D13), for the party: what the plane plate already holds, so the total and
 * the plate are one price. `row` is the plane way picked (waysThere), or null when the traveller typed a fare the sweep
 * has no flight for: the hire is then worked out for the stay. 0 by any other way, where no car is needed, behind a ferry
 * (planeWay) and with E4 at old.
 */
export function cardHire({ dest, allDests = null, mode, row = null, party, nights, start = null } = {}) {
  if (!isOn('E4') || mode !== 'plane') return 0;
  if (row) return round2((row.hireShare || 0) * party.seats);
  return planeRoutes(dest, allDests)[0]?.ferry ? 0 : hireFor(dest, nights, party.seats, start, party.babies)?.total || 0;
}

export function waysThere({ dest, anchor: anchorIn, allDests = null, chosen = null, home: homeIn = null, party = null, flights = null, request = null, bagKey } = {}) {
  if (!dest) return null;
  const home = onLandmass(homeIn, allDests);
  const rows = [];
  // E4c (B-14): with the catalogue the airport is the one Places flies to, so a place with no anchor of its own still
  // has a plane way (with the hire where the place needs one), and the airport named is the priced one. l9: without a fare
  // there, the nearest airport that has one.
  // fixes-r1 E3: the card's own source (lib/price/flight.js cheapestFlight):
  // the same checked pair, else the same typical fare, from every home
  // airport file given (`flights`: one file or a list).
  const files = Array.isArray(flights) ? flights : (flights ? [flights] : []);
  const req = bagKey && request && !request.baggage ? { ...request, baggage: bagKey } : request;
  const priced = isOn('E4') && allDests ? pricedRoute(planeRoutes(dest, allDests), (a) => cheapestFlight(files, a, req)) : null;
  const route = priced?.route || null;
  const anchor = isOn('E4') && allDests ? route?.airport || null : anchorIn;
  const f = priced ? priced.fare : anchor ? cheapestFlight(files, anchor, req) : null;
  if (f) {
    const pw = route ? planeWay(dest, { route, party, fare: f.perSeat, nights: request?.nights, start: f.typical ? null : f.out?.date }) : null;
    const pp = pw ? pw.perPerson : flightPerSeat(f.perSeat, party);
    if (pp > 0) {
      rows.push({
        mode: 'plane', perPerson: pp, minutes: legDuration(f.out),
        ...(pw ? { hireShare: pw.hireShare, transferMinutes: pw.transferMinutes } : {}),
        ...(pw?.ferry ? { ferry: true } : {}),
        dep: hhmm(f.out.dep), arr: hhmm(f.out.arr), airline: f.out.airline || null, iata: anchor,
        ...(f.typical ? { typical: true } : {}), from: f.from,
      });
    }
  }
  if (home) {
    for (const mode of GROUND_MODES) {
      const r = groundReturn(dest, home, mode, party, allDests);
      if (r && r.perPerson > 0) rows.push({ mode, perPerson: r.perPerson, hours: r.hours, ...(r.ferry ? { ferry: true } : {}) });
    }
  }
  // A way that stops at the shore stands beside a whole one only when the traveller chose it, as the Explore card prices it.
  const whole = wholeWays(rows);
  const shown = rows.filter((w) => whole.includes(w) || w.mode === chosen);
  const doorMinutes = shown.find((w) => w.mode === 'plane')?.transferMinutes;
  const choice = chooseWay(shown, { km: wayKm(home, dest), transferMinutes: Number.isFinite(doorMinutes) ? doorMinutes : transferMinutesOf(dest) });
  if (!choice) return null;
  // E4c (K-2, K-11): the way the traveller chose is the way the card opens on and prices; when it cannot be priced for this place
  // the card says so (`chosenMissing`) and shows the way it does price, never one swapped in silently.
  // E4a (H-4): the car chosen for a place that needs a ferry says that instead (`needsFerry`): one line, never both.
  const asked = isOn('E4') && chosen && chosen !== 'any' ? chosen : null;
  const chosenRow = asked ? choice.rows.find((r) => r.mode === asked) : null;
  const ferry = asked === 'car' && !chosenRow && home && carReach(home, dest).ok === false;
  return {
    from: home?.name || '', km: wayKm(home, dest), rows: choice.rows,
    cheapest: choice.cheapest, fastest: choice.fastest,
    pick: chosenRow ? asked : choice.pick, reason: chosenRow ? 'chosen' : choice.reason,
    ...(asked && !chosenRow && !ferry ? { chosenMissing: asked } : {}),
    ...(ferry ? { needsFerry: true } : {}),
  };
}

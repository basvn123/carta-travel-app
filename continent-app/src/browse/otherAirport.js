/**
 * "Another airport near you flies there" (E4, ROADMAP D13). A place that no flight from the traveller's own airports
 * reaches and no road, train or coach either (Sicily, Sardinia, Corsica from Brussels alone) used to show no way there at
 * all. When an airport within the usual reach that the traveller did not tick does fly there, the place page names it.
 * It names the airport only: the price stays with the airports the traveller chose.
 *
 *   airportsLeft      the airports to try, nearest drive first
 *   airportThatFlies  the first of them with a fare to one of the place's own airports
 *   useOtherAirport   both, for the page: asked only while `wanted`, one flight file at a time
 */
import { useEffect, useState } from 'react';
import { airportsNear, DEFAULT_REACH } from '../lib/airportReach.js';
import { loadFlightFile, loadSweptOrigins } from '../lib/flights/flightData.js';
import { cheapestFlight } from '../lib/price/flight.js';
import { planeRoutes } from '../lib/price/planeWay.js';
import { flightFiles } from '../lib/settings/ways.js';

const TRIES = 3;

export function airportsLeft(meta, home, covered, held) {
  return airportsNear(meta, home, { covered, maxHours: DEFAULT_REACH })
    .filter((a) => a.covered && a.minutes <= DEFAULT_REACH * 60 && !held.includes(a.iata))
    .slice(0, TRIES);
}

export async function airportThatFlies(airports, routes, request, load) {
  const own = (routes || []).filter((r) => !r.ferry);
  if (!own.length) return null;
  for (const a of airports) {
    const file = await load(a.iata);
    if (file && own.some((r) => cheapestFlight([file], r.airport, request))) return { iata: a.iata, city: a.city };
  }
  return null;
}

export function useOtherAirport({ wanted, dest, data, home, request }) {
  const [found, setFound] = useState({ key: '', airport: null });
  const held = flightFiles(data).map((f) => f.from).filter(Boolean).join('.');
  const key = wanted && held && home && dest?.id
    ? JSON.stringify([dest.id, held, home.lat, home.lon, request?.dateMode, request?.when, request?.nights]) : '';
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    loadSweptOrigins()
      .then((covered) => (covered
        ? airportThatFlies(airportsLeft(data.meta, home, covered, held.split('.')), planeRoutes(dest, data.destinations), request, loadFlightFile)
        : null))
      .then((airport) => { if (live) setFound({ key, airport }); })
      .catch(() => {});
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return found.key === key ? found.airport : null;
}

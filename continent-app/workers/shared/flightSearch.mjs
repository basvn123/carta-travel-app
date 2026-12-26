/**
 * One Google Flights search: every flight of one day on one route (T513).
 *
 * Shared by the sweep Worker (workers/flight-sweep) and the live Pages
 * Function (functions/api/flights.js), so both read Google the same way.
 * The search itself is fli-js (vendored in ./fli, bundled to fli.bundle.mjs),
 * which loads the public Google Flights results page and reads the data
 * embedded in it. One call is one page load.
 *
 * searchDay() never throws. It answers
 *   { ok: true,  flights: [...], link }       flights found
 *   { ok: true,  flights: [], none, link }    no flight that day, and Google
 *                                             itself says so (provenNone)
 *   { ok: false, blocked: true,  reason }     Google refused us: back off
 *   { ok: false, blocked: false, reason }     anything else (timeout, parse,
 *                                             'connections-unread', or an
 *                                             empty page without proof)
 * and on every answer that came from a page `normal`: false when the page had
 * neither Google's session id nor anything to use. pageHealth.mjs says when a
 * run of those is a refusal.
 *
 * An empty page is not an empty day (l9, 2026-12-24). The page we load holds
 * what Google had ready at once: the direct flights, and connections only
 * when it had them ready. The rest comes in a second call that only its own
 * page can sign, and we do not imitate that (I16: no challenge solving). So
 * Brussels to Newcastle on 2027-04-17 is empty here while the site shows 12.
 * A day is a "none" only when both hold:
 *   1. Google's block with other days or airports is there, and
 *   2. its filters name no airport to change at. Berlin to Verona on
 *      2027-06-12 had the block and 24 flights, by way of Munich or Frankfurt.
 * Against 28 days read in a browser: 6 called none, all 6 right; the block
 * alone called 14 none, 5 of them wrong. Anything else is not checked.
 *
 * `partial` on an answer with flights: Google marked its own list as not
 * finished. Santorini to Helsinki read 838 euro that way and 167 when whole,
 * so such a list never sets a price: every search that stores a fare asks with
 * `whole` and gets a failed check ('unfinished'), the app prices from it nowhere (exactDay.js,
 * pickLeg in src/lib/flights/flights.js).
 *
 * `selfTransfer`: the cheapest fare on separate tickets, when that is below
 * every normal one. The traveller carries the risk of a missed change there,
 * so it is never in `flights`; only this mark is passed on.
 *
 * Tried and not used: the address of Google's own Cheapest tab (tfu). It gave
 * lower fares on routes a browser had just opened, and the same fare on 58 of
 * 59 fresh ones.
 *
 * A flight is { price, airline, airlineName, flightNo, dep, arr, stops, min,
 * via } with dep/arr as the airport's local 'HH:MM' and price in EUR for one
 * adult. Flights are sorted cheapest first and capped at `max` (MAX_FLIGHTS
 * for the sweep, which keeps only the cheapest; the live day list asks for
 * every flight of the day, G12 D10).
 */
import {
  Airport, Client, FlightSearchFilters, FlightSegment, MaxStops, SearchFlights, SeatType, SortBy,
} from './fli.bundle.mjs';

export const MAX_FLIGHTS = 12;
const LOCALE = { currency: 'EUR', language: 'en', country: 'BE' };
const IATA = /^[A-Z]{3}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Which refusal a raw Google answer shows, or null for a normal page. */
export function blockReason(status, url, body) {
  if (status === 429) return 'http429';
  if (status >= 400) return `http${status}`;
  if (url.includes('/sorry/')) return 'sorry';
  if (url.includes('consent.google')) return 'consent';
  if (/unusual traffic/i.test(body)) return 'captcha';
  if (!body.includes('ds:1')) return 'empty';
  return null;
}

const DS1 = /AF_initDataCallback\(\{key:\s*'ds:1'[\s\S]*?data:([\s\S]*?),\s*sideChannel:/;
/** The page's own flight data, or null when it cannot be read. */
function pageData(body) {
  const m = DS1.exec(body || '');
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}
/** Google's own id for the visit, on every normal page: with flights, without, and unfinished. */
const hasSession = (data) => typeof data?.[0]?.[4] === 'string' && data[0][4].length > 0;
/** The airports to change at that the page's filters name. */
const changeAirports = (data) => (Array.isArray(data?.[7]?.[2]?.[0]) ? data[7][2][0] : []).map((a) => a?.[0]).filter((a) => IATA.test(a));
/** Google's own mark: 0 the list is finished, 1 only the first part is in. */
const unfinished = (data) => data?.[20] === 1;
/** The rows Google marks as separate tickets, as rowKey strings. */
const rowKey = (price, dep, arr, stops) => `${price}|${dep}|${arr}|${stops}`;
const clock = (t) => `${String(t?.[0] || 0).padStart(2, '0')}:${String(t?.[1] || 0).padStart(2, '0')}`;
const selfTransfers = (data) => new Set([2, 3]
  .flatMap((i) => (Array.isArray(data?.[i]?.[0]) ? data[i][0] : []))
  .filter((r) => r?.[0]?.[26]?.[0] === 1)
  .map((r) => rowKey(Math.round(r[1]?.[0]?.[1]), clock(r[0][5]), clock(r[0][8]), (r[0][2]?.length || 1) - 1)));
const eur = (p) => (Number.isFinite(p?.[0]?.[1]) ? Math.round(p[0][1]) : null);

/**
 * What Google offers instead on a day it has no flight for, or null when the
 * page does not say there is none:
 *   { days: [{ date, price }], airports: [{ iata, side: 'from' | 'to', price }] }
 * It sits in inner[6][0][4]: other days in [0], airports nearby in [1]
 * (second value 1: another airport to leave from, 0: to land at).
 */
export function provenNone(body) {
  const data = pageData(body);
  const offer = data?.[6]?.[0]?.[4];
  // An unfinished page proves nothing, and without the filters nobody knows whether there is an airport to change at.
  if (!Array.isArray(offer) || unfinished(data) || !Array.isArray(data[7]) || changeAirports(data).length) return null;
  const days = (Array.isArray(offer[0]) ? offer[0] : [])
    .filter((d) => DATE.test(d?.[0])).map((d) => ({ date: d[0], price: eur(d[2]) }));
  const airports = (Array.isArray(offer[1]) ? offer[1] : [])
    .filter((a) => IATA.test(a?.[0])).map((a) => ({ iata: a[0], side: a[1] === 1 ? 'from' : 'to', price: eur(a[2]) }));
  return days.length || airports.length ? { days, airports } : null;
}

/** fli's FlightResult to Viantra's compact flight. */
export function toFlight(f) {
  const legs = f.legs || [];
  const first = legs[0];
  const last = legs[legs.length - 1];
  if (!first || typeof f.price !== 'number' || !(f.price > 0)) return null;
  const code = String(f.primary_airline || first.airline || '').replace(/^_/, '');
  return {
    price: Math.round(f.price),
    airline: code,
    airlineName: f.primary_airline_name || first.airline_name || code,
    flightNo: `${String(first.airline).replace(/^_/, '')}${first.flight_number ?? ''}`,
    dep: hhmm(first.departure_datetime),
    arr: hhmm(last.arrival_datetime),
    stops: f.stops ?? Math.max(0, legs.length - 1),
    min: f.duration ?? null,
    via: legs.slice(0, -1).map((l) => String(l.arrival_airport).replace(/^_/, '')),
  };
}

/**
 * @param {{from: string, to: string, date: string, fetchImpl?: typeof fetch,
 *          directOnly?: boolean, whole?: boolean, timeoutMs?: number, max?: number}} q
 */
export async function searchDay(q) {
  const { page, ...answer } = await search(q);
  if (page == null) return answer;
  const useful = !!(answer.none || answer.flights?.length || answer.selfTransfer);
  const data = useful ? null : pageData(page); // reading it costs time, and a price is proof enough
  const normal = !answer.blocked && (useful || hasSession(data));
  return normal ? { ...answer, normal } : { ...answer, normal, odd: oddPage(page, data) };
}

/** What a page that was not normal looked like, so nobody has to guess later: never the page itself. */
const oddPage = (page, data) => ({
  title: (/<title[^>]*>([^<]*)/i.exec(page)?.[1] || '').trim().slice(0, 80),
  length: page.length,
  data: Array.isArray(data),
});

/** The search itself; `page` is the text it was read from, null when none came. */
async function search({ from, to, date, fetchImpl, directOnly = false, whole = false, timeoutMs = 15000, max = MAX_FLIGHTS }) {
  if (!IATA.test(from) || !IATA.test(to) || !DATE.test(date) || from === to) {
    return { ok: false, blocked: false, reason: 'bad-query' };
  }
  if (!Airport[from] || !Airport[to]) return { ok: false, blocked: false, reason: 'unknown-airport' };
  const doFetch = fetchImpl || ((u, i) => fetch(u, i));
  let refused = null;
  let page = null;
  // Workers throw "Illegal invocation" when fetch is called unbound, so fli
  // always gets a wrapper; the wrapper also reads every answer for refusals.
  const watched = async (u, init) => {
    const res = await doFetch(u, init);
    const body = await res.text();
    page = body;
    refused = refused || blockReason(res.status, res.url || String(u), body);
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  };
  try {
    const client = new Client({ fetchImpl: watched, retries: 1, timeoutMs });
    const filters = new FlightSearchFilters({
      passenger_info: { adults: 1, children: 0, infants_in_seat: 0, infants_on_lap: 0 },
      flight_segments: [new FlightSegment({
        departure_airport: [[[Airport[from], 0]]],
        arrival_airport: [[[Airport[to], 0]]],
        travel_date: date,
      })],
      seat_type: SeatType.ECONOMY,
      stops: directOnly ? MaxStops.NON_STOP : MaxStops.ANY,
      sort_by: SortBy.CHEAPEST,
    });
    const search = new SearchFlights(client);
    const rows = (await search.search(filters, LOCALE)) || [];
    if (refused && refused !== 'empty') return { page, ok: false, blocked: true, reason: refused };
    const data = pageData(page);
    const own = selfTransfers(data);
    const all = rows.map(toFlight).filter(Boolean).sort((a, b) => a.price - b.price);
    const normal = all.filter((f) => !own.has(rowKey(f.price, f.dep, f.arr, f.stops)));
    const flights = normal.slice(0, max);
    const selfTransfer = normal.length < all.length && (!normal.length || all[0].price < normal[0].price) ? { selfTransfer: all[0].price } : {};
    const link = googleLink(from, to, date);
    if (flights.length && unfinished(data)) {
      return whole ? { page, ok: false, blocked: false, reason: 'unfinished' } : { page, ok: true, flights, link, partial: true, ...selfTransfer };
    }
    if (flights.length) return { page, ok: true, flights, link, ...selfTransfer };
    if (all.length) return { page, ok: false, blocked: false, reason: 'self-transfer-only', ...selfTransfer };
    const none = provenNone(page);
    // An odd page proves nothing, or it would write "no flight" over a fare we hold.
    if (none && hasSession(data)) return { page, ok: true, flights, none, link };
    // A direct-only search is empty whenever every flight has a stop, so its
    // empty page is an answer ("no direct flight") but never a "no flight".
    // Only a normal page answers: an odd one says nothing about the route.
    if (directOnly && hasSession(data)) return { page, ok: true, flights, none: null, link };
    return { page, ok: false, blocked: false, reason: changeAirports(data).length ? 'connections-unread' : unfinished(data) ? 'unfinished' : 'empty-unproven' };
  } catch (e) {
    if (refused && refused !== 'empty') return { page, ok: false, blocked: true, reason: refused };
    return { page, ok: false, blocked: false, reason: `${e?.name || 'Error'}: ${String(e?.message || e).slice(0, 120)}` };
  }
}

/** The Google Flights page for one route and day, for the traveller to book from. */
export function googleLink(from, to, date) {
  const q = encodeURIComponent(`Flights from ${from} to ${to} on ${date} one way`);
  return `https://www.google.com/travel/flights?q=${q}&curr=EUR&hl=en`;
}

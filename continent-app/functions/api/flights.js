/**
 * /api/flights?o=BRU&d=BCN&date=2026-11-18 : every flight of one day on one
 * route, live from Google Flights (T515). The trip planner asks this for the
 * traveller's exact dates; Explore and the other pages read the sweep's
 * files instead (workers/flight-sweep).
 *
 * Answers { checked, link, flights: [{price, airline, airlineName, flightNo,
 * dep, arr, stops, min, via}] } cheapest first, prices in EUR for one adult.
 * An empty list is a real answer: no flight that day. G12 (D10): every flight
 * of the day, up to LIVE_MAX, so the flights screen's "Show all" is all; the
 * sweep keeps its own cap of 12.
 *
 * Caching: the answer is held at the edge for an hour (Cache API, keyed on
 * the query), so travellers on the same route and day share one search; the
 * browser keeps it ten minutes. Any failure or refusal answers 502 with no
 * body and is never cached; the app then falls back to the swept price.
 *
 * Pages does not apply public/_headers to a Function's response, so the
 * headers are set here. public/_routes.json routes /api/* to Functions.
 * Needs the nodejs_compat flag (wrangler.toml) and Workers Paid for CPU.
 */
import { searchDay } from '../../workers/shared/flightSearch.mjs';
import { keepFound } from '../../workers/shared/keepFare.mjs';
import { fail, methodNotAllowed, createLimiter, overLimit, rateRefusal, parseFlightQuery } from '../_lib/guard.js';
import { withTracking } from '../_lib/track.js';

const EDGE_HOLD = 3600;
const BROWSER_HOLD = 600;
// Google's page holds every flight of the day (about 100 bytes each); 60
// covers the busiest European routes with room to spare.
export const LIVE_MAX = 60;
// A live search is the one call here that spends paid CPU, so a miss in the
// edge cache is limited per address (T1079); a hit is free and never counted.
const limiter = createLimiter({ max: 20 });

export const onRequest = () => methodNotAllowed('GET');

async function handleGet({ request, env, waitUntil }) {
  const parsed = parseFlightQuery(new URL(request.url).searchParams);
  if (!parsed) return fail(400, 'bad_request');
  const { o, d, date } = parsed;

  // v3: an answer cached before an empty page needed Google's own proof could still read as "no flight".
  const key = new Request(`https://flights.carta.internal/v3/${o}/${d}/${date}`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit;

  if (await overLimit(env, request, limiter, 'flights')) return rateRefusal();
  let r;
  try { r = await searchDay({ from: o, to: d, date, max: LIVE_MAX }); } catch { r = { ok: false }; }
  if (!r.ok) return fail(502, 'upstream');
  const res = new Response(JSON.stringify({
    checked: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    link: r.link,
    flights: r.flights,
    // Google had not finished the list: the flights are real, the cheapest may be missing.
    ...(r.partial ? { partial: true } : {}),
    // Below every normal fare, on separate tickets; no screen shows it yet.
    ...(r.selfTransfer ? { selfTransfer: r.selfTransfer } : {}),
  }), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${BROWSER_HOLD}, s-maxage=${EDGE_HOLD}`,
      'x-content-type-options': 'nosniff',
    },
  });
  waitUntil(cache.put(key, res.clone()));
  // The sweep learns from it: a day it held as empty, or had stopped asking, is right from its next
  // publish on (D10). A list Google had not finished may miss the cheapest, so it teaches nothing.
  if (env.SWEEP_DB && r.flights.length && !r.partial) {
    waitUntil(keepFound(env.SWEEP_DB, { o, d, date }, r.flights[0]).catch(() => {}));
  }
  return res;
}

export const onRequestGet = withTracking('api/flights', handleGet);

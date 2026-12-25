/**
 * flight-sweep: Viantra's flight price sweep (T514).
 *
 * Every minute (cron "* * * * *") it runs that minute's share of searches
 * (plan.mjs), one Google Flights page each (workers/shared/flightSearch.mjs),
 * and keeps the cheapest flight per route and day in D1. Every 10 minutes (T739; was hourly at :07)
 * it writes one file per home airport to R2 (publish.mjs), which the app
 * reads from data.carta-europetravel.com/data/flights/{IATA}.json.
 *
 * Inputs: data/flights/_routes.json on R2 (pipeline/flights/build_routes.py,
 * monthly, from Eurostat), plus routes the find tier discovered (table found).
 * Guard (T780): the first refusal from Google stops that minute and pauses
 * the sweep for an hour, longer when refusals keep coming back (nextPause).
 * l9 (2026-12-24): the minutes a pause skips, and the searches a run could
 * not reach, are owed and searched later in the room other minutes leave.
 * An empty page Google does not vouch for (flightSearch.mjs provenNone) is a
 * failed check: it stores nothing, so a fare already held stays.
 * GET /status shows the last hour's counts. POST /ingest (T798) takes the
 * late tier's fares from the Hetzner box (ingest.mjs; secret INGEST_TOKEN).
 * T915: /ingest also takes found routes from the box's gap search, and three
 * reads for the box behind the same token: GET /extra (found and dormant
 * routes), GET /next (value.mjs) and GET /have?from&to (routes with a fare between two dates).
 *
 * SWEEP_PLAN=value (wrangler.toml, D10, 2026-12-24; not set yet) swaps the
 * fixed turns for the most useful question first, with a daily cap, the box on
 * the same list (GET /next) and a daily accuracy number (value.mjs).
 *
 * Needs Workers Paid: a search costs 10 to 25 ms of CPU and the free plan
 * allows 10 ms per invocation.
 */
import { searchDay } from '../../shared/flightSearch.mjs';
import {
  countsAsMiss, denseRoutes, flattenRoutes, jobsForMinute, nextPause, oweMinutes, owedJobs, settleOwed, slotsAt,
  DORMANT_AFTER, FAR_WEEKS, MINUTE_CAP,
} from './plan.mjs';
import { ingestFound, ingestRows, tokenOk } from './ingest.mjs';
import { buildFile, buildIndex, logoSource, nextBatch, routeMoves, NONE_FLIGHT, ROUTE_MOVE } from './publish.mjs';
import { ladderOn } from '../../shared/ladder.mjs';
import { isStopped } from '../../shared/stopRule.mjs';
import { Q } from './queries.mjs';
import { boxAnswers, nextForBox, planIsValue, readState, stillShown, valueMinute, writeHealth } from './value.mjs';

const ROUTES_KEY = 'data/flights/_routes.json';
const FILE_PREFIX = 'data/flights/';
// T739: 3, was 6. Google drops over half of Cloudflare's requests at 6 at once.
// T780: 1, with a short random gap after each search, after blocks at 3.
const PARALLEL = 1;
const GAP_MS = [300, 900];
// T780: no new search after 50 s, so one minute's run never overlaps the next.
const BUDGET_MS = 50000;
// T739: publish every 10 minutes, PUBLISH_BATCH airports a run (publish.mjs).
const PUBLISH_CRON = '*/10 * * * *';
const BLOCKS_TO_PAUSE = 1; // T780: was 3
const ROUTES_TTL_MS = 3600000;
const LOGOS_PER_PUBLISH = 25;
const AIRLINE_KEY = /^[A-Z0-9]{2}$/;
const FOUND_SQL = 'SELECT origin, dest FROM found ORDER BY first_seen, origin, dest';
const DAY_ISO = /^\d{4}-\d{2}-\d{2}$/;

const FARE_SQL = `INSERT INTO fares (origin, dest, date, price, airline, flight_no, dep, arr, stops, checked)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(origin, dest, date) DO UPDATE SET price = excluded.price, airline = excluded.airline,
         flight_no = excluded.flight_no, dep = excluded.dep, arr = excluded.arr,
         stops = excluded.stops, checked = excluded.checked`;

let routesCache = null; // { at, data }, kept while the isolate lives

async function loadRoutes(env) {
  if (routesCache && Date.now() - routesCache.at < ROUTES_TTL_MS) return routesCache.data;
  const obj = await env.DATA.get(ROUTES_KEY);
  if (!obj) throw new Error(`${ROUTES_KEY} is missing on R2`);
  routesCache = { at: Date.now(), data: await obj.json() };
  return routesCache.data;
}

const state = async (env, k) =>
  (await env.DB.prepare('SELECT v FROM state WHERE k = ?').bind(k).first('v')) ?? null;
const setState = (env, k, v) =>
  env.DB.prepare('INSERT INTO state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v')
    .bind(k, String(v));

async function pool(items, size, fn, stop) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (i < items.length && !stop()) {
      const k = i++;
      out[k] = await fn(items[k]);
    }
  }));
  return out;
}

/** What one good answer of the value plan writes: the fare or the found route, a woken route, the airline's name. */
function answerWrites(env, j, r, checked) {
  const direct = r.flights.some((f) => f.stops === 0);
  const wake = env.DB.prepare('DELETE FROM misses WHERE origin = ? AND dest = ?').bind(j.o, j.d);
  if (j.tier === 'find') {
    return direct ? [env.DB.prepare('INSERT OR IGNORE INTO found (origin, dest, first_seen) VALUES (?, ?, ?)')
      .bind(j.o, j.d, checked), wake] : [];
  }
  const best = r.flights[0];
  const names = new Map(r.flights.filter((f) => AIRLINE_KEY.test(f.airline) && f.airlineName).map((f) => [f.airline, f.airlineName]));
  return [
    env.DB.prepare(FARE_SQL).bind(j.o, j.d, j.date, best ? best.price : null, best?.airline ?? null,
      best ? best.flightNo ?? null : NONE_FLIGHT, best?.dep ?? null, best?.arr ?? null, best?.stops ?? null, checked),
    ...(direct ? [wake] : []),
    ...[...names].map(([code, name]) => env.DB.prepare(`INSERT INTO airlines (code, name) VALUES (?, ?)
      ON CONFLICT(code) DO UPDATE SET name = excluded.name WHERE name <> excluded.name`).bind(code, name)),
  ];
}

export async function sweepMinute(env, now = Date.now(), timing = {}) {
  if (ladderOn(env, 'stopGoogleFlights')) return { stopped: true }; // T1213: data access ladder, off by default
  const pausedUntil = Number(await state(env, 'pause_until')) || 0;
  if (!planIsValue(env)) {
    // Also when the value plan ran until a moment ago and Google had refused it.
    const [refused] = await readState(env, ['stop:worker']);
    if (pausedUntil > now || isStopped(refused, now)) return { paused: true };
  }

  const data = await loadRoutes(env);
  // T915: in a fixed order, so the box (GET /extra) builds the same route list.
  const found = (await env.DB.prepare(FOUND_SQL).all()).results.map((r) => [r.origin, r.dest]);
  const dormant = new Set((await env.DB.prepare(Q.dormantKeys)
    .bind(DORMANT_AFTER).all()).results.map((r) => r.k));
  const list = flattenRoutes(data.routes, found);
  if (planIsValue(env)) return valueMinute(env, now, { data, list, dormant }, (j, r, at) => answerWrites(env, j, r, at), timing);
  // D10: every day of the next 90 for the busiest routes (_routes.json rank).
  const dense = denseRoutes(list, data.rank, dormant);
  const jobsOf = (m) => jobsForMinute(list, data.airports, m * 60000, dormant, dense);
  const minute = Math.floor(now / 60000);
  const own = jobsOf(minute);
  const spans = oweMinutes(JSON.parse((await state(env, 'owed')) || '[]'), Number(await state(env, 'swept_to')) || 0, minute);
  // Nothing is made up at night: the plan has no slot there because Google refuses us then (N6).
  const room = slotsAt(minute + 1) > slotsAt(minute) ? MINUTE_CAP - own.length : 0;
  const extra = owedJobs(spans, jobsOf, now, room);
  const jobs = [...own, ...extra.jobs.map((x) => x.job)];

  // T780: counted as results come in, so the first refusal stops the minute
  // (before, the count was taken after the pool and never stopped it).
  let blocked = 0;
  const started = Date.now();
  const results = await pool(jobs, PARALLEL, async (j) => {
    const r = await searchDay({ from: j.o, to: j.d, date: j.date, directOnly: j.tier === 'find', whole: j.tier !== 'find' });
    if (r && r.blocked) blocked++;
    else await new Promise((ok) => setTimeout(ok, GAP_MS[0] + Math.random() * (GAP_MS[1] - GAP_MS[0])));
    return r;
  }, () => blocked >= BLOCKS_TO_PAUSE || Date.now() - started > BUDGET_MS);

  const checked = Math.floor(now / 1000);
  const writes = [];
  const airlineNames = new Map();
  const routeDirect = new Map(); // 'BRUBCN' -> any direct flight this minute
  // Jobs left over when the minute stopped are not counted; they are owed.
  // One search at a time, so everything before the first gap or refusal ran.
  const stop = jobs.findIndex((_, k) => !results[k] || results[k].blocked);
  const ran = stop < 0 ? jobs.length : stop;
  const owed = settleOwed(spans, ran >= jobs.length ? extra.next
    : ran >= own.length ? [extra.jobs[ran - own.length].minute, extra.jobs[ran - own.length].index] : null);
  if (ran < own.length) owed.push([minute, minute, ran]);
  writes.push(setState(env, 'owed', JSON.stringify(owed)), setState(env, 'swept_to', minute));
  const counts = { jobs: results.filter(Boolean).length, ok: 0, empty: 0, failed: 0, blocked };
  jobs.forEach((j, k) => {
    const r = results[k];
    if (!r || !r.ok) { if (r && !r.blocked) counts.failed++; return; }
    const best = r.flights[0];
    const direct = r.flights.some((f) => f.stops === 0);
    if (best) counts.ok++; else counts.empty++;
    for (const f of r.flights) {
      if (AIRLINE_KEY.test(f.airline) && f.airlineName) airlineNames.set(f.airline, f.airlineName);
    }
    if (j.tier === 'find') {
      // A direct flight makes it a route: new, or a dormant one woken up.
      if (direct) {
        writes.push(env.DB.prepare('INSERT OR IGNORE INTO found (origin, dest, first_seen) VALUES (?, ?, ?)')
          .bind(j.o, j.d, checked));
        writes.push(env.DB.prepare('DELETE FROM misses WHERE origin = ? AND dest = ?').bind(j.o, j.d));
      }
      return;
    }
    writes.push(env.DB.prepare(FARE_SQL).bind(j.o, j.d, j.date, best ? best.price : null, best?.airline ?? null, best ? best.flightNo ?? null : NONE_FLIGHT,
      best?.dep ?? null, best?.arr ?? null, best?.stops ?? null, checked));
    // One check per route per minute, however many of its days ran. A near
    // check can wake a route, never put it to sleep (countsAsMiss).
    const key = j.o + j.d;
    if (direct || countsAsMiss(j.tier)) routeDirect.set(key, (routeDirect.get(key) || false) || direct);
  });
  for (const [key, direct] of routeDirect) {
    const o = key.slice(0, 3);
    const d = key.slice(3);
    writes.push(direct
      ? env.DB.prepare('DELETE FROM misses WHERE origin = ? AND dest = ?').bind(o, d)
      : env.DB.prepare(`INSERT INTO misses (origin, dest, n) VALUES (?, ?, 1)
          ON CONFLICT(origin, dest) DO UPDATE SET n = n + 1`).bind(o, d));
  }
  const reasons = {};
  results.forEach((r) => { if (r && !r.ok) reasons[r.reason] = (reasons[r.reason] || 0) + 1; });
  if (Object.keys(reasons).length) console.log('flight-sweep failures', JSON.stringify(reasons));
  for (const [code, name] of airlineNames) {
    writes.push(env.DB.prepare(`INSERT INTO airlines (code, name) VALUES (?, ?)
      ON CONFLICT(code) DO UPDATE SET name = excluded.name`).bind(code, name));
  }
  writes.push(env.DB.prepare(
    'INSERT OR REPLACE INTO runs (minute, jobs, ok, empty, failed, blocked) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(Math.floor(now / 60000), counts.jobs, counts.ok, counts.empty, counts.failed, counts.blocked));
  if (blocked >= BLOCKS_TO_PAUSE) {
    const pause = nextPause(now, pausedUntil, Number(await state(env, 'pause_level')) || 0);
    writes.push(setState(env, 'pause_until', pause.until));
    writes.push(setState(env, 'pause_level', pause.level));
    console.warn(`flight-sweep: ${blocked} refusals, pausing ${Math.round((pause.until - now) / 60000)} minutes`,
      results.filter((r) => r && r.blocked).map((r) => r.reason));
  }
  for (let i = 0; i < writes.length; i += 90) await env.DB.batch(writes.slice(i, i + 90));
  return counts;
}

export async function publish(env, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  const checkedIso = new Date(now).toISOString().replace(/\.\d+Z$/, 'Z');
  const since = Number(await state(env, 'published_at')) || 0;
  await env.DB.prepare(Q.deletePastFares).bind(today).run();
  await env.DB.prepare('DELETE FROM runs WHERE minute < ?').bind(Math.floor(now / 60000) - 10080).run();

  // An airport's file changes when a flight from it or to it was checked.
  // T739: worked through a queue, PUBLISH_BATCH airports per run.
  const pendingRaw = await state(env, 'publish_queue');
  const pending = pendingRaw ? JSON.parse(pendingRaw) : null;
  const changedNow = pending && pending.queue && pending.queue.length ? [] : (await env.DB.prepare(Q.changedAirports).bind(Math.floor(since / 1000)).all()).results.map((r) => r.code);
  const { batch: changed, rest, started } = nextBatch(pending, changedNow, now);
  // T645: the airports' coordinates set each route's price ceiling.
  const routes = await env.DATA.get(ROUTES_KEY);
  const airports = routes ? (await routes.json()).airports || null : null;
  const gate = { rejected: 0, moved: 0 };
  for (const origin of changed) {
    let out = (await env.DB.prepare(Q.faresFrom).bind(origin, today).all()).results;
    let back = (await env.DB.prepare(Q.faresTo).bind(origin, today).all()).results;
    // The value plan's own age limits (config/fare-sweep.json show_days), shorter than the app's.
    if (planIsValue(env)) [out, back] = [out, back].map((rows) => rows.filter((r) => stillShown(r, now)));
    const file = buildFile(origin, out, checkedIso, back, airports, gate);
    const prev = await env.DATA.get(`${FILE_PREFIX}${origin}.json`);
    const moves = prev ? routeMoves(await prev.json(), file) : [];
    if (moves.length) {
      gate.moved += moves.length;
      console.log(`flight-sweep: ${origin} route medians moved over ${ROUTE_MOVE * 100}%`,
        JSON.stringify(moves.slice(0, 10)));
    }
    await env.DATA.put(`${FILE_PREFIX}${origin}.json`, JSON.stringify(file), {
      httpMetadata: { contentType: 'application/json', cacheControl: 'public, max-age=900' },
    });
  }
  if (gate.rejected || gate.moved) {
    console.log(`flight-sweep: publish left out ${gate.rejected} implausible prices; `
      + `${gate.moved} route medians moved over ${ROUTE_MOVE * 100}%`);
  }
  if (rest.length) {
    await setState(env, 'publish_queue', JSON.stringify({ queue: rest, started })).run();
    console.log(`flight-sweep: published ${changed.length} airports, ${rest.length} queued`);
    return { files: changed.length, queued: rest.length, rejected: gate.rejected, moved: gate.moved };
  }
  const counts = Object.fromEntries((await env.DB.prepare(Q.pricedPerOrigin).all()).results.map((r) => [r.origin, r.n]));
  await copyLogos(env);
  const airlines = (await env.DB.prepare('SELECT code, name, logo FROM airlines').all()).results;
  await env.DATA.put(`${FILE_PREFIX}_index.json`, JSON.stringify(buildIndex(counts, airlines, checkedIso)), {
    httpMetadata: { contentType: 'application/json', cacheControl: 'public, max-age=900' },
  });
  if (planIsValue(env)) await writeHealth(env, now);
  await setState(env, 'published_at', started).run();
  await setState(env, 'publish_queue', '').run();
  return { files: changed.length, queued: 0, rejected: gate.rejected, moved: gate.moved };
}

/** Copy Google's logo for airlines not tried yet into R2 data/airlines/{code}.png. */
async function copyLogos(env) {
  const todo = (await env.DB.prepare('SELECT code FROM airlines WHERE logo IS NULL LIMIT ?')
    .bind(LOGOS_PER_PUBLISH).all()).results.map((r) => r.code);
  for (const code of todo) {
    let got = 0;
    try {
      const res = await fetch(logoSource(code));
      const type = res.headers.get('content-type') || '';
      if (res.ok && type.startsWith('image/')) {
        await env.DATA.put(`data/airlines/${code}.png`, await res.arrayBuffer(), {
          httpMetadata: { contentType: 'image/png', cacheControl: 'public, max-age=2592000' },
        });
        got = 1;
      }
    } catch { /* tried again never; logo 0 shows the code badge */ }
    await env.DB.prepare('UPDATE airlines SET logo = ? WHERE code = ?').bind(got, code).run();
  }
}

export default {
  async scheduled(event, env, ctx) {
    if (event.cron === PUBLISH_CRON) ctx.waitUntil(publish(env, event.scheduledTime));
    else ctx.waitUntil(sweepMinute(env, event.scheduledTime));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ingest' && request.method === 'POST') return ingest(request, env);
    if (['/extra', '/have', '/next'].includes(url.pathname)) return boxRead(request, url, env);
    if (url.pathname !== '/status') return new Response(null, { status: 404 });
    const since = Math.floor(Date.now() / 60000) - 60;
    const hour = await env.DB.prepare(
      `SELECT COUNT(*) AS minutes, SUM(jobs) AS jobs, SUM(ok) AS ok, SUM(empty) AS empty,
       SUM(failed) AS failed, SUM(blocked) AS blocked FROM runs WHERE minute >= ?`,
    ).bind(since).first();
    const status = {
      lastHour: hour,
      pausedUntil: Number(await state(env, 'pause_until')) || null,
      pauseLevel: Number(await state(env, 'pause_level')) || 0,
      publishedAt: Number(await state(env, 'published_at')) || null,
      publishQueued: ((JSON.parse((await state(env, 'publish_queue')) || 'null') || {}).queue || []).length,
    };
    const answer = (v) => Response.json(v, { headers: { 'cache-control': 'no-store' } });
    // The counts read whole tables and D1 bills rows read, so they are for the
    // token only. Without it the cheap part is answered.
    if (!(await tokenOk(request.headers.get('authorization'), env.INGEST_TOKEN))) return answer(status);
    return answer({
      ...status,
      fares: await env.DB.prepare(Q.fareCount).first('n'),
      found: await env.DB.prepare('SELECT COUNT(*) AS n FROM found').first('n'),
      dormant: await env.DB.prepare(Q.dormantCount).bind(DORMANT_AFTER).first('n'),
      // T798: the late tier's dates (past the far tier's last week), filled from the box.
      lateFares: await env.DB.prepare(Q.faresFromDay)
        .bind(new Date(Date.now() + (14 + 7 * FAR_WEEKS) * 86400000).toISOString().slice(0, 10)).first('n'),
    });
  },
};

/** POST /ingest (T798): store the box's fares; ingest.mjs says what passes. */
async function ingest(request, env) {
  if (!(await tokenOk(request.headers.get('authorization'), env.INGEST_TOKEN))) {
    return new Response(null, { status: 401 });
  }
  let cleaned;
  let found;
  let body;
  try {
    body = await request.json();
    cleaned = ingestRows(body);
    found = ingestFound(body);
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 400 });
  }
  const checked = Math.floor(Date.now() / 1000);
  const writes = [];
  for (const r of cleaned.rows) {
    writes.push(env.DB.prepare(FARE_SQL).bind(r.o, r.d, r.date, r.price, r.airline, r.flightNo, r.dep, r.arr, r.stops, checked));
    if (r.airline && r.airlineName) {
      writes.push(env.DB.prepare(`INSERT INTO airlines (code, name) VALUES (?, ?)
        ON CONFLICT(code) DO UPDATE SET name = excluded.name`).bind(r.airline, r.airlineName));
    }
  }
  // T915: as the find tier does with a direct flight: a route, new or woken up.
  for (const [o, d] of found) {
    writes.push(env.DB.prepare('INSERT OR IGNORE INTO found (origin, dest, first_seen) VALUES (?, ?, ?)')
      .bind(o, d, checked));
    writes.push(env.DB.prepare('DELETE FROM misses WHERE origin = ? AND dest = ?').bind(o, d));
  }
  if (planIsValue(env)) writes.push(...await boxAnswers(env, body, Date.now()));
  for (let i = 0; i < writes.length; i += 90) await env.DB.batch(writes.slice(i, i + 90));
  return Response.json({ stored: cleaned.rows.length, dropped: cleaned.dropped, found: found.length });
}

/**
 * The box's reads (T915), behind the ingest token. GET /extra: the found
 * routes in the sweep's order and the dormant ones. GET /have?from=&to=: the
 * routes ('BRUBCN') with at least one fare between the two days, inclusive.
 */
async function boxRead(request, url, env) {
  if (!(await tokenOk(request.headers.get('authorization'), env.INGEST_TOKEN))) {
    return new Response(null, { status: 401 });
  }
  const json = (v) => Response.json(v, { headers: { 'cache-control': 'no-store' } });
  // D10: the box's next questions off the same list, or { plan: 'minutes' }: it keeps its own cycle.
  if (url.pathname === '/next') {
    if (ladderOn(env, 'stopGoogleFlights')) return json({ plan: 'value', jobs: [], stopped: true });
    return json(await nextForBox(env, Number(url.searchParams.get('n')) || 20, Date.now()));
  }
  if (url.pathname === '/extra') {
    const found = (await env.DB.prepare(FOUND_SQL).all()).results.map((r) => [r.origin, r.dest]);
    const dormant = (await env.DB.prepare(Q.dormantPairs)
      .bind(DORMANT_AFTER).all()).results.map((r) => [r.origin, r.dest]);
    return json({ found, dormant });
  }
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  if (!DAY_ISO.test(from || '') || !DAY_ISO.test(to || '')) {
    return Response.json({ error: 'from and to must be YYYY-MM-DD' }, { status: 400 });
  }
  const routes = (await env.DB.prepare(Q.routesBetween).bind(from, to).all()).results.map((r) => r.k);
  return json({ routes });
}

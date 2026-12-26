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
 * the sweep for an hour, longer when refusals keep coming back (pauseAfter).
 * l9 (2026-12-24): the minutes a pause skips, and the searches a run could
 * not reach, are owed and searched later in the room other minutes leave.
 * An empty page Google does not vouch for (flightSearch.mjs provenNone) is a
 * failed check: it stores nothing, so a fare already held stays.
 * D10 (2026-12-25): pages that keep coming back without Google's data are a
 * refusal too (shared/pageHealth.mjs); what the Worker and the box got per hour,
 * and an alarm, go to data/flights/_health.json for scripts/monitor/check.py.
 * D10 (2026-12-25): the Worker counts which weekdays of a route keep coming back
 * empty (late.mjs). With SWEEP_LATE "on" it asks those less, and weeks 27 to 45
 * take the room, inside the same searches a day. DAY_STOP ends any day for good.
 * GET /status shows the last hour's counts. POST /ingest (T798) takes the
 * late tier's fares from the Hetzner box (ingest.mjs; secret INGEST_TOKEN).
 * T915: /ingest also takes found routes from the box's gap search, and two
 * reads for the box behind the same token: GET /extra (found and dormant
 * routes) and GET /have?from&to (routes with a fare between two dates).
 *
 * Needs Workers Paid: a search costs 10 to 25 ms of CPU and the free plan
 * allows 10 ms per invocation.
 */
import { searchDay } from '../../shared/flightSearch.mjs';
import {
  countsAsMiss, denseRoutes, flattenRoutes, isoDay, jobsForMinute, oweLater, oweMinutes, owedJobs, pauseAfter, putOff, settleOwed, slotsAt,
  DORMANT_AFTER, FAR_WEEKS, MINUTE_CAP,
} from './plan.mjs';
import { ingestFound, ingestRows, tokenOk } from './ingest.mjs';
import { lateFill, leftOut, teaches, weekdayNo, CREDIT_MAX, DAY_STOP, LATE_ROUTES } from './late.mjs';
import { buildFile, buildIndex, logoSource, nextBatch, routeMoves, NONE_FLIGHT, ROUTE_MOVE } from './publish.mjs';
import { ladderOn } from '../../shared/ladder.mjs';
import { addHour, cleanCounts, cleanPause, count, isDead, noCounts, lowAlarm, refusing, refusingRuns, runsShare, seen, seenRun, sourceReport, unasked, RULE } from '../../shared/pageHealth.mjs';
import { fareRow, lessonRow, wakeRow } from '../../shared/keepFare.mjs';
import { brake, brakeCount, brakeReport, whole } from './brake.mjs';
import { Q } from './queries.mjs';

const RUN_LOG_DAYS = 21; // two weeks at half and whole pace to compare (brake.mjs), and one to spare
const ROUTES_KEY = 'data/flights/_routes.json';
const FILE_PREFIX = 'data/flights/';
export const HEALTH_KEY = `${FILE_PREFIX}_health.json`;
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

const parsed = async (env, k) => JSON.parse((await state(env, k)) || 'null');

/** What the Worker and the box got from Google, and what is wrong with it. The box is only there while it reports. */
async function healthOf(env, now) {
  const one = async (name, off) => sourceReport(name, { hours: await parsed(env, `hours:${name}`), pause: await parsed(env, `pause:${name}`), off, mayEnd: name === 'box' }, now);
  const off = ladderOn(env, 'stopGoogleFlights');
  const sources = { worker: await one('worker', off), box: await one('box', off) };
  const { alarm, ...pace } = brakeReport(await parsed(env, 'brake'), now);
  Object.assign(sources.worker, pace);
  if (!off) sources.worker.alarm.push(...alarm, ...lowAlarm('worker', await parsed(env, 'page_low'), now));
  const day = await parsed(env, 'day');
  if (day?.date === isoDay(now) && day.n >= DAY_STOP) sources.worker.alarm.push(`worker asked ${day.n} searches today and stopped until midnight UTC; no plan asks that many`);
  if (!sources.box.day.asked && !sources.box.paused && !sources.box.alarm.length) delete sources.box;
  return { v: 1, at: new Date(now).toISOString(), alarm: Object.values(sources).flatMap((s) => s.alarm), sources };
}

const LEAVES_OUT = new Set(['on', 'known']); // SWEEP_LATE, late.mjs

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

export async function sweepMinute(env, now = Date.now()) {
  if (ladderOn(env, 'stopGoogleFlights')) return { stopped: true }; // T1213: data access ladder, off by default
  const pausedUntil = Number(await state(env, 'pause_until')) || 0;
  if (pausedUntil > now) return { paused: true };

  const data = await loadRoutes(env);
  // T915: in a fixed order, so the box (GET /extra) builds the same route list.
  const found = (await env.DB.prepare(FOUND_SQL).all()).results.map((r) => [r.origin, r.dest]);
  const dormant = new Set((await env.DB.prepare(Q.dormantKeys)
    .bind(DORMANT_AFTER).all()).results.map((r) => r.k));
  const list = flattenRoutes(data.routes, found);
  // D10: every day of the next 90 for the busiest routes (_routes.json rank).
  const dense = denseRoutes(list, data.rank, dormant);
  const jobsOf = (m) => jobsForMinute(list, data.airports, m * 60000, dormant, dense);
  const minute = Math.floor(now / 60000);
  const today = isoDay(now);
  const day = await parsed(env, 'day');
  const askedToday = day?.date === today ? day.n : 0;
  if (askedToday >= DAY_STOP) return { full: true };
  const byRuns = env.SWEEP_STOP === 'runs'; // the owner's choice, pageHealth.mjs
  let pace = await parsed(env, 'brake');
  const half = byRuns && pace?.until > 0;
  // "known" leaves out what "on" does and adds no late week: the way to ask less.
  const late = LEAVES_OUT.has(env.SWEEP_LATE) ? await knownEmpties(env) : null;
  const leave = late ? (job) => leftOut(job, late, now) : () => null;
  // An owed place is counted in the whole turn, so what is left out or put off never moves it.
  const inTurn = jobsOf(minute);
  const turn = inTurn.map((job, index) => ({ job, index })).filter((x) => !leave(x.job));
  const own = half ? turn.filter((x) => !putOff(x.job, minute)) : turn;
  const sweptTo = Number(await state(env, 'swept_to')) || 0;
  const spans = oweMinutes(JSON.parse((await state(env, 'owed')) || '[]'), sweptTo, minute);
  // Nothing is made up at half pace, nor at night: the plan has no slot there because Google refuses us then (N6).
  const open = !half && slotsAt(minute + 1) > slotsAt(minute);
  const extra = owedJobs(spans, jobsOf, now, open ? MINUTE_CAP - own.length : 0, leave);
  const saved = env.SWEEP_LATE === 'on' && open ? (await parsed(env, 'late')) || {} : null;
  const planned = own.length + extra.jobs.length;
  const fill = saved ? lateFill(list, [...denseRoutes(list, data.rank, dormant, LATE_ROUTES)], saved, now, planned, askedToday + planned, leave) : { jobs: [] };
  const jobs = [...own, ...extra.jobs, ...fill.jobs].map((x) => x.job);

  // T780: counted as results come in, so the first refusal stops the minute
  // (before, the count was taken after the pool and never stopped it).
  let blocked = 0;
  let pages = await parsed(env, 'pages'); // pageHealth.mjs seen()
  const got = noCounts();
  const started = Date.now();
  const results = await pool(jobs, PARALLEL, async (j) => {
    const r = await searchDay({ from: j.o, to: j.d, date: j.date, directOnly: j.tier === 'find', whole: j.tier !== 'find' });
    pages = seen(pages, r.normal);
    count(got, r);
    if (r.blocked) blocked++;
    else await new Promise((ok) => setTimeout(ok, GAP_MS[0] + Math.random() * (GAP_MS[1] - GAP_MS[0])));
    return r;
  }, () => blocked >= BLOCKS_TO_PAUSE || isDead(got) || (!byRuns && refusing(pages)) || Date.now() - started > BUDGET_MS);

  const checked = Math.floor(now / 1000);
  const writes = [];
  const airlineNames = new Map();
  const routeDirect = new Map(); // 'BRUBCN' -> any direct flight this minute
  // Jobs left over when the minute stopped are not counted; they are owed.
  // One search at a time, so everything before the first gap or refusal ran.
  const stop = jobs.findIndex((_, k) => !results[k] || results[k].blocked);
  const dead = isDead(got);
  // A dead run found nothing out, so all of it is owed.
  const ran = dead ? 0 : stop < 0 ? jobs.length : stop;
  let owed = settleOwed(spans, ran >= planned ? extra.next
    : ran >= own.length ? [extra.jobs[ran - own.length].minute, extra.jobs[ran - own.length].index] : null);
  // A place in half a turn says nothing about the put-off searches before it, and a run that found nothing out has none: then all of it is owed.
  if (ran < own.length) owed.push([minute, minute, half || !ran ? 0 : own[ran].index]);
  else if (own.length < turn.length) owed = oweLater(owed, minute);
  writes.push(setState(env, 'owed', JSON.stringify(owed)), setState(env, 'swept_to', minute));
  writes.push(setState(env, 'day', JSON.stringify({ date: today, n: askedToday + got.asked })));
  if (saved) {
    const filled = Math.max(0, Math.min(fill.jobs.length, ran - planned));
    const at = filled < fill.jobs.length ? fill.jobs[filled].at : fill.at;
    // What was left out is free for the late weeks once its place is behind us; what comes after a cut is owed, and counts then.
    const cut = ran < own.length ? (ran && own[ran].index - ran) : inTurn.length - turn.length;
    const freed = cut + (ran >= planned ? extra.left : ran >= own.length ? extra.jobs[ran - own.length].left : 0);
    writes.push(setState(env, 'late', JSON.stringify({ credit: Math.min(CREDIT_MAX, (saved.credit || 0) - filled + freed), at, since: fill.since })));
  }
  const counts = { jobs: results.filter(Boolean).length, ok: 0, empty: 0, failed: 0, blocked };
  const lessons = [];
  const tested = { asked: 0, flew: 0 }; // known empties asked all the same, and how many had a flight
  jobs.forEach((j, k) => {
    const r = results[k];
    const lesson = j.tier === 'find' ? null : teaches(r);
    if (lesson !== null) lessons.push(lessonRow(env.DB, j, lesson));
    if (lesson !== null && late && (late.get(j.o + j.d) || 0) >> weekdayNo(j.date) & 1) {
      tested.asked += 1;
      if (lesson) { tested.flew += 1; lessons.push(wakeRow(env.DB, j)); }
    }
    // A page that was not normal is a refusal here too, said or not.
    if (!r || !r.ok) { if (r && !r.blocked) counts[r.normal === false ? 'blocked' : 'failed']++; return; }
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
    writes.push(fareRow(env.DB, { ...j, ...(best || { flightNo: NONE_FLIGHT }) }, checked));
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
  // Ending a run early may not make the source look better than it was: what was left out counts as odd.
  if (dead) pages = unasked(pages, jobs.length - results.filter(Boolean).length);
  let runs = seenRun(await parsed(env, 'page_runs'), got);
  const quiet = byRuns ? refusingRuns(runs) : refusing(pages);
  const reason = blocked >= BLOCKS_TO_PAUSE ? results.find((r) => r && r.blocked).reason : quiet;
  const share = byRuns && !reason ? runsShare(runs) : null;
  if (share !== null && share <= RULE.warn) writes.push(setState(env, 'page_low', JSON.stringify({ at: now, share })));
  if (reason) {
    const last = await parsed(env, 'pause:worker');
    const pause = pauseAfter(reason, now, { until: pausedUntil, level: Number(await state(env, 'pause_level')) || 0, reason: last?.reason });
    writes.push(setState(env, 'pause_until', pause.until));
    writes.push(setState(env, 'pause_level', pause.level));
    writes.push(setState(env, 'pause:worker', JSON.stringify({ since: now, until: pause.until, reason: pause.reason })));
    pages = null; // after the pause it is judged afresh
    runs = [];
    console.warn(`flight-sweep: refused (${reason}), pausing ${Math.round((pause.until - now) / 60000)} minutes`);
  }
  writes.push(setState(env, 'pages', JSON.stringify(pages)), setState(env, 'page_runs', JSON.stringify(runs)));
  const odd = results.findLast((r) => r?.odd);
  if (odd) writes.push(setState(env, 'odd_page', JSON.stringify({ at: new Date(now).toISOString(), reason: odd.reason, ...odd.odd, ofRun: `${got.refused}/${got.asked}` })));
  pace = brakeCount(pace, now, { asked: got.asked, dead, said: blocked >= BLOCKS_TO_PAUSE });
  writes.push(setState(env, 'brake', JSON.stringify(byRuns ? brake(pace, now) : whole(pace, now))));
  if (tested.asked) {
    const was = (await parsed(env, 'known_tested')) || { asked: 0, flew: 0, since: today };
    writes.push(setState(env, 'known_tested', JSON.stringify({ ...was, asked: was.asked + tested.asked, flew: was.flew + tested.flew })));
  }
  writes.push(setState(env, 'hours:worker', JSON.stringify(addHour(await parsed(env, 'hours:worker'), got, now))));
  for (let i = 0; i < writes.length; i += 90) await env.DB.batch(writes.slice(i, i + 90));
  // Last, and never in the way of the fares above.
  try {
    if (lessons.length) await env.DB.batch(lessons);
    if (day?.date !== today) await env.DB.batch([env.DB.prepare(Q.forgetKnown), env.DB.prepare(Q.learnKnown)]);
  } catch (e) {
    console.error(`flight-sweep: known empties not kept (${e.message})`);
  }
  return counts;
}

/** 'BRUBCN' -> the weekdays that keep coming back empty; none when the table cannot be read. */
async function knownEmpties(env) {
  try {
    return new Map((await env.DB.prepare(Q.known).all()).results.map((r) => [r.k, r.days]));
  } catch (e) {
    console.error(`flight-sweep: known empties not read (${e.message})`);
    return new Map();
  }
}

export async function publish(env, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  const checkedIso = new Date(now).toISOString().replace(/\.\d+Z$/, 'Z');
  const since = Number(await state(env, 'published_at')) || 0;
  await env.DB.prepare(Q.deletePastFares).bind(today).run();
  await env.DB.prepare('DELETE FROM runs WHERE minute < ?').bind(Math.floor(now / 60000) - RUN_LOG_DAYS * 1440).run();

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
    const out = (await env.DB.prepare(Q.faresFrom).bind(origin, today).all()).results;
    const back = (await env.DB.prepare(Q.faresTo).bind(origin, today).all()).results;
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
  await setState(env, 'published_at', started).run();
  await setState(env, 'publish_queue', '').run();
  // Last, and never in the way of the fares above.
  try {
    await env.DATA.put(HEALTH_KEY, JSON.stringify(await healthOf(env, now)), {
      httpMetadata: { contentType: 'application/json', cacheControl: 'public, max-age=900' },
    });
  } catch (e) {
    console.error(`flight-sweep: ${HEALTH_KEY} not written (${e.message})`);
  }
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
    if (url.pathname === '/extra' || url.pathname === '/have') return boxRead(request, url, env);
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
      health: await healthOf(env, Date.now()),
      oddPage: await parsed(env, 'odd_page'),
      today: await parsed(env, 'day'),
      // at / LATE_WEEKS is the number of routes this turn of weeks 27 to 45 has reached.
      late: LEAVES_OUT.has(env.SWEEP_LATE) ? { ...(await parsed(env, 'late')), knownTested: await parsed(env, 'known_tested') } : null,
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
    writes.push(fareRow(env.DB, r, checked));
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
  const got = cleanCounts(body.counts);
  if (got) writes.push(setState(env, 'hours:box', JSON.stringify(addHour(await parsed(env, 'hours:box'), got, Date.now()))));
  const pause = cleanPause(body.pause, Date.now());
  if (pause) writes.push(setState(env, 'pause:box', JSON.stringify(pause)));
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

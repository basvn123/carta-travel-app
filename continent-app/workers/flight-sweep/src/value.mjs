/**
 * One minute of the value plan (queue.mjs), and the same list handed to the
 * box (D10, D13, owner 2026-12-24). On while SWEEP_PLAN=value (wrangler.toml);
 * without it nothing here runs and the box keeps its own cycle.
 *
 * The list is written before the first search and a question asked is put
 * aside (askLater), so the Worker and the box do not ask the same one, but for
 * the moment between this minute's read and write of the list. Each
 * source counts its own day (`spent:*`) and holds its own stop state
 * (`stop:*`): one writer per key, so no count is lost between the two. The
 * box's stop never passes work to the Worker or the other way round: a
 * refused source just asks less that day.
 */
import { searchDay } from '../../shared/flightSearch.mjs';
import { askAll, googleFlights } from '../../shared/fareSource.mjs';
import { isStopped } from '../../shared/stopRule.mjs';
import { addCheck, addDrift, healthReport } from './accuracy.mjs';
import { FIND_AHEAD, slotsAt } from './plan.mjs';
import { NONE_FLIGHT } from './publish.mjs';
import { Q } from './queries.mjs';
import {
  CFG, askLater, isoDay, keyOf, kindOf, mayAsk, mergeQueue, nextFinds, questions, routeSize, routeWeight, settle, spend, takeJobs,
} from './queue.mjs';

export const HEALTH_KEY = 'data/flights/_health.json';
const BUDGET_MS = 50000; // a run never reaches the next minute's

export const planIsValue = (env) => String(env?.SWEEP_PLAN || '') === 'value';

export async function readState(env, keys) {
  const marks = keys.map(() => '?').join(', ');
  const rows = (await env.DB.prepare(`SELECT k, v FROM state WHERE k IN (${marks})`).bind(...keys).all()).results;
  const got = Object.fromEntries(rows.map((r) => [r.k, r.v]));
  return keys.map((k) => { try { return JSON.parse(got[k] || 'null'); } catch { return null; } });
}
const put = (env, k, v) => env.DB.prepare('INSERT INTO state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v')
  .bind(k, JSON.stringify(v));

/** Fares and proven no-flight days held and still young enough to show, for one airport. */
export function freshCounts(rows, now, cfg = CFG) {
  const n = [0, 0];
  for (const r of rows) if (stillShown(r, now, cfg)) n[r.price != null ? 0 : 1] += 1;
  return n;
}

/** May this row still be shown: younger than its kind's show_days. */
export function stillShown(r, now, cfg = CFG) {
  if (r.price == null && r.flight_no !== NONE_FLIGHT) return false;
  const kind = kindOf(Math.max(1, Math.round((Date.parse(`${r.date}T00:00:00Z`) - Math.floor(now / 86400000) * 86400000) / 86400000)), cfg);
  return !!kind && now / 1000 - r.checked <= kind.show_days * 86400;
}

/** Weigh the next airport's questions again. */
async function refresh(env, now, { data, list, dormant }, { tried, counts, cursor }) {
  const origins = [...new Set(list.map(([o]) => o))];
  const origin = origins[(cursor || 0) % origins.length];
  const rankAt = new Map((data.rank || []).map((k, i) => [k, i]));
  const routes = list.filter(([o, d]) => o === origin && !dormant.has(o + d))
    .map(([o, d, mask]) => [d, mask, routeWeight(data, rankAt, o, d), routeSize(rankAt, o, d)]);
  const rows = (await env.DB.prepare(Q.faresFrom).bind(origin, isoDay(now)).all()).results;
  const nextCounts = { ...counts, [origin]: freshCounts(rows, now) };
  // Until every airport has been counted once, the ones that were stand for the rest,
  // or the first day's sample would be many times too big.
  const share = origins.length / Object.keys(nextCounts).length;
  const [held, nones] = Object.values(nextCounts).reduce((a, c) => [a[0] + c[0] * share, a[1] + c[1] * share], [0, 0]);
  return {
    origin,
    fresh: questions(origin, routes, rows, { now, tried: tried || {}, held, nones }),
    counts: nextCounts,
    cursor: ((cursor || 0) + 1) % origins.length,
  };
}

/** This minute's search for a flight nobody listed, up to the day's number of them; `finds` is { at, day, n }. */
function findJobs({ data, list, dormant }, finds, room, now) {
  const { per_day: perDay, per_minute: perMinute } = CFG.budget.finds;
  const left = perDay - (finds?.day === isoDay(now) ? finds.n : 0);
  const known = new Set(list.map(([o, d]) => o + d).filter((k) => !dormant.has(k)));
  return nextFinds(data.airports, known, finds?.at, Math.max(0, Math.min(perMinute, left, room)))
    .map((j) => ({ ...j, date: isoDay(now + FIND_AHEAD * 86400000), tier: 'find' }));
}

/** Searches and failures per source and day, the last three days: { 'YYYY-MM-DD': [asked, failed] }. */
export function addTally(tally, { asked, failed }, now) {
  const day = isoDay(now);
  const out = Object.fromEntries(Object.entries(tally || {}).filter(([d]) => d > isoDay(now - 3 * 86400000)));
  const [a, f] = out[day] || [0, 0];
  out[day] = [a + asked, f + failed];
  return out;
}

/**
 * One minute: refresh one airport, then ask this minute's share, one at a time.
 * `write(job, answer, checked)` gives the database writes of one answer (index.mjs).
 */
export async function valueMinute(env, now, routes, write, { source = googleFlights(searchDay), ...timing } = {}) {
  const minute = Math.floor(now / 60000);
  const [before, counts, cursor, spent, stop, found, tally, paused] = await readState(env, ['tried', 'counts', 'cursor', 'spent:worker', 'stop:worker', 'finds', 'tally:worker', 'pause_until']);
  const next = await refresh(env, now, routes, { tried: before, counts, cursor });
  const { per_minute: perMinute, gap_ms: gap } = CFG.budget.worker;
  // No searches at night: Google refused every night we tried (N6). `pause_until` is the minute plan's
  // own stop: it counts here too, and the list is weighed meanwhile so the box has work.
  const open = slotsAt(minute + 1) > slotsAt(minute) && !isStopped(stop, now) && !(paused > now);
  const room = open ? mayAsk(spent, 'worker', perMinute, now) : 0;
  const finds = findJobs(routes, found, room, now);
  // Weighing took a moment and the box may have taken questions since, so the list is read now.
  const [queue, tried] = await readState(env, ['queue', 'tried']);
  const { jobs: asked, rest } = takeJobs(mergeQueue(queue || [], next.origin, next.fresh), room - finds.length, now, tried || {});
  const jobs = [...finds, ...asked];
  await env.DB.batch([
    put(env, 'queue', rest), put(env, 'counts', next.counts), put(env, 'cursor', next.cursor),
    put(env, 'tried', askLater(tried || {}, asked, now)),
    put(env, 'spent:worker', spend(spent, 'worker', jobs.length, now)),
    // The minute plan makes up for minutes it missed; these were not missed, so going back owes nothing.
    put(env, 'swept_to', minute), put(env, 'owed', []),
  ]);

  const writes = [];
  const done = [];
  const samples = [];
  const { stop: state, counts: counted } = await askAll(jobs, {
    source, stop, rule: CFG.stop, gap, budgetMs: BUDGET_MS, ...timing,
    onAnswer(job, r) {
      if (!r.ok) return;
      if (job.tier !== 'find') done.push(keyOf(job));
      if (job.sample) samples.push({ job, found: r.flights[0]?.price ?? null, past: r.past || [] });
      if (source.measures) writes.push(...write(job, r, Math.floor(now / 1000)));
    },
  });
  // Read again: the box may have asked or answered in the meantime.
  const [triedNow] = await readState(env, ['tried']);
  const ran = new Set(jobs.slice(0, counted.jobs).map(keyOf));
  const never = asked.filter((j) => !ran.has(keyOf(j))).map(keyOf);
  writes.push(
    put(env, 'tried', settle(triedNow || {}, [...done, ...never])),
    put(env, 'spent:worker', spend(spent, 'worker', counted.jobs, now)),
    put(env, 'stop:worker', state || null),
    put(env, 'tally:worker', addTally(tally, { asked: counted.jobs, failed: counted.failed + counted.blocked }, now)),
    // A pair Google refused to answer keeps its turn.
    ...findWrites(env, found, finds.slice(0, counted.jobs - counted.blocked), now),
    ...await sampleWrites(env, samples, now),
    env.DB.prepare('INSERT OR REPLACE INTO runs (minute, jobs, ok, empty, failed, blocked) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(minute, counted.jobs, counted.ok, counted.empty, counted.failed, counted.blocked),
  );
  for (let i = 0; i < writes.length; i += 90) await env.DB.batch(writes.slice(i, i + 90));
  if (isStopped(state, now) && !isStopped(stop, now)) console.warn(`flight-sweep: refused (${state.reason}), stopped until ${new Date(state.until).toISOString()}`);
  return counted;
}

function findWrites(env, finds, ran, now) {
  if (!ran.length) return [];
  const day = isoDay(now);
  return [put(env, 'finds', { at: ran[ran.length - 1].at, day, n: (finds?.day === day ? finds.n : 0) + ran.length })];
}

async function sampleWrites(env, samples, now) {
  if (!samples.length) return [];
  let [checks, drift] = await readState(env, ['checks', 'drift']);
  for (const { job, found, past } of samples) {
    checks = addCheck(checks, { date: job.date, held: job.sample[0], found, at: now });
    const ahead = Math.round((Date.parse(`${job.date}T00:00:00Z`) - Math.floor(now / 86400000) * 86400000) / 86400000);
    drift = addDrift(drift, { ahead, past, price: found });
  }
  return [put(env, 'checks', checks), put(env, 'drift', drift)];
}

/** GET /next?n=20 for the box: its next questions, counted against its own day. `plan` tells it which way to work. */
export async function nextForBox(env, n, now) {
  if (!planIsValue(env)) return { plan: 'minutes' };
  const [queue, tried, spent] = await readState(env, ['queue', 'tried', 'spent:box']);
  const { jobs, rest } = takeJobs(queue || [], mayAsk(spent, 'box', Math.min(40, Math.max(0, n)), now), now, tried || {});
  if (jobs.length) {
    await env.DB.batch([
      put(env, 'queue', rest), put(env, 'tried', askLater(tried || {}, jobs, now)),
      put(env, 'spent:box', spend(spent, 'box', jobs.length, now)),
    ]);
  }
  return { plan: 'value', jobs, gap: CFG.budget.box.gap_ms, stop: CFG.stop };
}

/** What the box's answers add besides the fares: settled questions, samples, its stop state. */
export async function boxAnswers(env, body, now) {
  if (!Array.isArray(body?.answered)) return [];
  const answered = body.answered.filter((a) => /^[A-Z]{6}\d{4}-\d{2}-\d{2}$/.test(a?.key)).slice(0, 200);
  const [tried, tally] = await readState(env, ['tried', 'tally:box']);
  const { jobs: asked, failed, blocked } = body.counts || {};
  const samples = answered.filter((a) => Array.isArray(a.sample)).map((a) => ({
    job: { date: a.key.slice(6), sample: [Number.isInteger(a.sample[0]) ? a.sample[0] : null] },
    found: Number.isInteger(a.price) ? a.price : null, past: Array.isArray(a.past) ? a.past.slice(0, 90) : [],
  }));
  const s = body.stop;
  return [
    put(env, 'tried', settle(tried || {}, answered.map((a) => a.key))),
    ...(asked > 0 && asked <= 200 ? [put(env, 'tally:box', addTally(tally, { asked, failed: Math.min(asked, (failed || 0) + (blocked || 0)) }, now))] : []),
    ...(s && Number.isFinite(s.until) ? [put(env, 'stop:box', { until: s.until, slow: Number(s.slow) || 1, reason: String(s.reason || '').slice(0, 40) || null })] : []),
    ...await sampleWrites(env, samples, now),
  ];
}

/** data/flights/_health.json, written with every finished publish. */
export async function writeHealth(env, now) {
  const [checks, drift, counts, sw, sb, tw, tb, aw, ab] = await readState(env, ['checks', 'drift', 'counts', 'spent:worker', 'spent:box', 'stop:worker', 'stop:box', 'tally:worker', 'tally:box']);
  const day = isoDay(now);
  const of = (s, k) => (s?.day === day ? s[k] || 0 : 0);
  const [fares, noFlight] = Object.values(counts || {}).reduce((a, c) => [a[0] + c[0], a[1] + c[1]], [0, 0]);
  const report = healthReport(checks, {
    now, drift, held: { fares, noFlight }, stops: { worker: tw, box: tb }, tallies: { worker: aw, box: ab },
    spent: { day, worker: of(sw, 'worker'), box: of(sb, 'box') },
  });
  await env.DATA.put(HEALTH_KEY, JSON.stringify(report), { httpMetadata: { contentType: 'application/json', cacheControl: 'public, max-age=900' } });
  return report;
}

/**
 * The fare sweep that asks the most useful question next (D10, D13, owner
 * 2026-12-24), in place of the fixed turns of plan.mjs. Runs while the Worker
 * has SWEEP_PLAN=value.
 *
 * A question is one route on one day. It is worth
 *
 *   how many travellers ask it          passengers, days ahead, weekday
 *   x the chance the held fare is off   its age against how fast that kind moves
 *   x the chance there is a fare        how often this route had one on that weekday
 *
 * Each minute one airport's questions are weighed again (every airport comes
 * round about four times a day) and put in one list, best first; the Worker
 * and the box take from the top of it, each up to its own daily number. All
 * weights, ages and caps: config/fare-sweep.json.
 *
 * The same page carries two more things at no extra request: a random sample
 * of held fares asked again gives the accuracy number, see accuracy.mjs.
 *
 * Pure: no clock, no network, no database.
 */
import CFG from '../../../config/fare-sweep.json' with { type: 'json' };
import { NONE_FLIGHT } from './publish.mjs';

export { CFG };
const DAY = 86400000;
export const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;

/** Which kind of question a day this far ahead is, or null past the horizon. */
export const kindOf = (ahead, cfg = CFG) => cfg.kinds.list.find((k) => ahead >= k.from && ahead <= k.to) || null;

/** The share of fares of this kind still within 10% at `age` days, straight between the measured ages. */
export function holds(kind, age) {
  if (age <= 0) return 1;
  let [x0, y0] = [0, 1];
  for (const [x, y] of kind.holds) {
    if (age <= x) return y0 + ((y - y0) * (age - x0)) / (x - x0);
    [x0, y0] = [x, y];
  }
  return y0;
}

/** Passengers a month at this place in the rank (0-based), straight between the points on a log scale. */
export function passengersAt(rank, cfg = CFG) {
  const pts = cfg.demand.rank_passengers;
  if (rank == null || rank + 1 > pts[pts.length - 1][0]) return cfg.demand.unranked_passengers;
  const r = rank + 1;
  const i = Math.max(1, pts.findIndex(([x]) => x >= r));
  const [[x0, y0], [x1, y1]] = [pts[i - 1], pts[i]];
  return y0 + ((y1 - y0) * (Math.log(r) - Math.log(x0))) / (Math.log(x1) - Math.log(x0));
}

/** What a route weighs: its passengers, with a part every route gets alike. */
export function routeWeight(data, rankAt, o, d, cfg = CFG) {
  const pax = data.pax?.[o]?.[d] ?? passengersAt(rankAt.get(o + d), cfg);
  const { everyone, mean_passengers: mean } = cfg.demand;
  return ((1 - everyone) * pax) / mean + everyone;
}

/** The weight of each day ahead, as one array. */
export function leadWeights(cfg = CFG) {
  const last = cfg.kinds.list[cfg.kinds.list.length - 1].to;
  const w = new Float64Array(last + 1);
  for (const [a, b, share] of cfg.demand.lead) for (let l = a; l <= Math.min(b, last); l++) w[l] = share / (b - a + 1);
  return w;
}

/** 0 to 1 from a text, the same every time: who is in today's sample needs no memory. */
export function draw(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const SAMPLE_VALUE = 1e6; // the day's sample goes before everything else

/**
 * One airport's open questions, best first.
 * @param {string} origin
 * @param {Array<[string, number, number]>} routes  [dest, monthMask, weight]
 * @param {Array<{dest,date,price,flight_no,checked}>} rows  the fares held from this airport
 * @param {object} o
 * @param {number} o.now
 * @param {Record<string,[number,number]>} o.tried  key -> [not before (minute), failures]
 * @param {number} o.held   fares held in all, so the sample is drawn evenly from them
 * @param {number} o.nones  proven no-flight days held in all
 * @returns {Array<[key, value, sample?]>} sample: [held price or null, checked minute]
 */
export function questions(origin, routes, rows, { now, tried = {}, held = 0, nones = 0, cfg = CFG, max = 1500 }) {
  const minute = Math.floor(now / 60000);
  const today = Math.floor(now / DAY);
  const iso = isoDay(now);
  const lead = leadWeights(cfg);
  const { sample } = cfg.budget;
  const byRoute = new Map(routes.map(([d]) => [d, new Map()]));
  for (const r of rows) byRoute.get(r.dest)?.set(dayNo(r.date) - today, r);
  const out = [];
  for (const [d, mask, weight] of routes) {
    const have = byRoute.get(d);
    // How often this route had a fare, per weekday: a day it never flies is asked last.
    const seen = Array.from({ length: 7 }, () => [2, 2.5]);
    for (const [l, r] of have) {
      const known = r.price != null || r.flight_no === NONE_FLIGHT;
      if (!known) continue;
      const w = seen[(today + l + 4) % 7];
      w[1] += 1;
      if (r.price != null) w[0] += 1;
    }
    for (let l = 1; l < lead.length; l++) {
      const kind = kindOf(l, cfg);
      if (!kind || !lead[l]) continue;
      const ms = (today + l) * DAY;
      if (!(mask & (1 << new Date(ms).getUTCMonth()))) continue;
      const date = isoDay(ms);
      const key = origin + d + date;
      const wait = tried[key];
      if (wait && wait[0] > minute) continue;
      const r = have.get(l);
      const known = r && (r.price != null || r.flight_no === NONE_FLIGHT);
      const age = known ? (now / 1000 - r.checked) / 86400 : Infinity;
      if (known && age <= kind.show_days && age * 24 >= 1) {
        const rate = r.price != null ? sample.per_day / Math.max(held, sample.per_day) : sample.none_per_day / Math.max(nones, sample.none_per_day);
        if (isoDay(r.checked * 1000) !== iso && draw(key + iso) < rate) {
          out.push([key, SAMPLE_VALUE, [r.price ?? null, Math.floor(r.checked / 60)]]);
          continue;
        }
      }
      if (known && age < kind.again_days) continue;
      const wd = (today + l + 4) % 7; // 1970-01-01 was a Thursday
      const right = age > kind.show_days ? 0 : holds(kind, age);
      const value = weight * lead[l] * cfg.demand.weekday[wd] * (1 - right) * (seen[wd][0] / seen[wd][1]);
      if (value > 0) out.push([key, value]);
    }
  }
  out.sort((a, b) => b[1] - a[1]);
  return out.slice(0, max);
}

/** The list with one airport's questions replaced, best first, at most queue_max. */
export function mergeQueue(queue, origin, fresh, cfg = CFG) {
  return [...queue.filter(([key]) => !key.startsWith(origin)), ...fresh]
    .sort((a, b) => b[1] - a[1])
    .slice(0, cfg.queue_max)
    .map(([key, v, sample]) => (sample ? [key, v, sample] : [key, Number(v.toPrecision(4))]));
}

/** The next `n` jobs off the top; days already past are dropped. */
export function takeJobs(queue, n, now) {
  const today = isoDay(now);
  const jobs = [];
  let at = 0;
  for (; at < queue.length && jobs.length < n; at++) {
    const [key, , sample] = queue[at];
    const date = key.slice(6);
    if (date <= today) continue;
    jobs.push({ o: key.slice(0, 3), d: key.slice(3, 6), date, tier: 'value', ...(sample ? { sample } : {}) });
  }
  return { jobs, rest: queue.slice(at) };
}

export const keyOf = (j) => j.o + j.d + j.date;

/**
 * What was asked waits: at once for the first retry step, so a question is
 * never asked twice while its answer is under way, and longer after each
 * failure. A question that got an answer is dropped (settle). Waits that ran
 * out are kept for a week, so the count of failures is not lost.
 */
export function askLater(tried, jobs, now, cfg = CFG) {
  const minute = Math.floor(now / 60000);
  const out = {};
  for (const [k, v] of Object.entries(tried)) if (v[0] > minute - 7 * 1440 && dayNo(k.slice(6)) * DAY > now) out[k] = v;
  for (const j of jobs) {
    const n = out[keyOf(j)]?.[1] || 0;
    out[keyOf(j)] = [minute + cfg.retry_days[Math.min(n, cfg.retry_days.length - 1)] * 1440, n + 1];
  }
  return out;
}
export function settle(tried, keys) {
  const out = { ...tried };
  for (const k of keys) delete out[k];
  return out;
}

/**
 * The day's count per source, with the cap in it: how many of `want` it may
 * still ask today. A new UTC day starts at nought.
 */
export function mayAsk(spent, source, want, now, cfg = CFG) {
  const day = isoDay(now);
  const used = spent?.day === day ? spent[source] || 0 : 0;
  return Math.max(0, Math.min(want, cfg.budget[source].per_day - used));
}
export function spend(spent, source, n, now) {
  const day = isoDay(now);
  const base = spent?.day === day ? spent : { day };
  return { ...base, [source]: (base[source] || 0) + n };
}

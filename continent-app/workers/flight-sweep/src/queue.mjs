/**
 * The fare sweep that asks the most useful question next (D10, D13, owner
 * 2026-12-24), in place of the fixed turns of plan.mjs. Runs while the Worker
 * has SWEEP_PLAN=value.
 *
 * A question is one route on one day. It is worth
 *
 *   how many travellers ask it          passengers, days ahead, weekday
 *   x what it makes better              the chance that what the app shows is off by now, on
 *                                       that day and on the days around it (picksOf)
 *   x the chance there is a fare        how often this route had one on that weekday
 *
 * Each minute one airport's questions are weighed again (every airport comes
 * round about four times a day) and put in one list. Every group of questions
 * (route size x days ahead) has a fixed share of the searches, and the best
 * question of a group goes first; the Worker and the box take from it, each up
 * to its own daily number. All weights, shares, ages and caps:
 * config/fare-sweep.json.
 *
 * A random sample of held fares asked again gives the accuracy number, see
 * accuracy.mjs.
 *
 * Pure: no clock, no network, no database.
 */
import CFG from '../../../config/fare-sweep.json' with { type: 'json' };
import { FIND_MIN_KM, km } from './plan.mjs';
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
  const { everyone, mean_passengers: mean } = cfg.demand;
  return ((1 - everyone) * (data.pax?.[o]?.[d] ?? passengersAt(rankAt.get(o + d), cfg))) / mean + everyone;
}

/** The size of a route: 0 for the busiest, then up by the steps of `shares.ranks`. */
export function routeSize(rankAt, o, d, cfg = CFG) {
  const { ranks } = cfg.demand.shares;
  const at = ranks.findIndex((upTo) => rankAt.get(o + d) < upTo);
  return at < 0 ? ranks.length : at;
}

/** The part of the searches each group gets, 1 in all; group = kind's place x sizes + size. */
let parts = { cfg: null, list: [] };
export function groupShares(cfg = CFG) {
  if (parts.cfg === cfg) return parts.list;
  const list = cfg.kinds.list.flatMap(({ id }) => cfg.demand.shares.by_kind[id]);
  const all = list.reduce((a, b) => a + b, 0);
  parts = { cfg, list: list.map((x) => x / all) };
  return parts.list;
}

/** The weight of each day ahead, as one array: who asks it, with a part every day gets alike. */
export function leadWeights(cfg = CFG) {
  const last = cfg.kinds.list[cfg.kinds.list.length - 1].to;
  const w = new Float64Array(last + 1);
  const { lead, every_day: alike } = cfg.demand;
  for (const [a, b, share] of lead) for (let l = a; l <= Math.min(b, last); l++) w[l] = ((1 - alike) * share) / (b - a + 1) + alike / last;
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

/** The days ahead that are asked, with what every route needs to know of them. One table a day, since a big
 *  airport weighs 149 routes on 314 days each minute. */
let table = { today: null, cfg: null, days: [] };
function daysAhead(today, cfg) {
  if (table.today === today && table.cfg === cfg) return table.days;
  const lead = leadWeights(cfg);
  const days = [null];
  for (let l = 1; l < lead.length; l++) {
    const at = new Date((today + l) * DAY);
    days.push({ kind: kindOf(l, cfg), date: isoDay(at), bit: 1 << at.getUTCMonth(), wd: at.getUTCDay(), lead: lead[l] });
  }
  table = { today, cfg, days };
  return days;
}

/**
 * How often this route gave a fare, per weekday, from the answers held and the
 * questions that failed; a little hopeful at the start. A weekday leans on the
 * whole route until it has answers of its own, so a route that never answers
 * sinks to the bottom of the list after a few tries instead of being asked
 * for each of its 314 days. Its failures are forgotten after about two weeks
 * (askLater), so it is tried again now and then.
 */
function flownDays(have, days, failed = []) {
  const seen = Array.from({ length: 7 }, () => [0, 0]);
  for (const [l, r] of have) {
    if (!isKnown(r) || !days[l]) continue;
    const w = seen[days[l].wd];
    w[1] += 1;
    if (r.price != null) w[0] += 1;
  }
  for (const [wd, n] of failed) seen[wd][1] += n;
  const [fares, asked] = seen.reduce((a, w) => [a[0] + w[0], a[1] + w[1]], [0, 0]);
  const route = (fares + 2) / (asked + 2.5);
  return seen.map(([f, n]) => (f + 2.5 * route) / (n + 2.5));
}
const isKnown = (r) => !!r && (r.price != null || r.flight_no === NONE_FLIGHT);

/**
 * One route's questions, best first, as [day ahead, value].
 *
 * The app shows a wanted day the fare of the nearest held day, at most
 * `near.length - 1` days off. So a question is worth what it adds on the days
 * around it too: `near[k]` is the share of fares k days off that are within
 * 10% of the day's own. After each pick the days it serves count as served,
 * so the next pick stands where nothing is near.
 *
 * wants[l]  what a right fare on day l is worth
 * right[l]  the chance that what the app shows there now is right
 * dist[l]   how many days off that fare is (FAR: nothing shown)
 * may[l]    the chance of a fare when day l is asked; 0: not to be asked now
 */
const FAR = 99;
export function picksOf({ wants, right, dist, may, near }, most) {
  const last = wants.length - 1;
  const reach = near[last].length - 1;
  const gain = new Float64Array(last + 1);
  const value = (x) => {
    if (!may[x]) return 0;
    let sum = 0;
    for (let y = Math.max(1, x - reach); y <= Math.min(last, x + reach); y++) {
      const k = Math.abs(x - y);
      if (wants[y] && k <= dist[y]) sum += wants[y] * (near[y][k] - right[y]);
    }
    return sum * may[x];
  };
  for (let x = 1; x <= last; x++) gain[x] = value(x);
  const out = [];
  while (out.length < most) {
    let best = 0;
    for (let x = 1; x <= last; x++) if (gain[x] > gain[best]) best = x;
    if (!best) break;
    out.push([best, gain[best]]);
    may[best] = 0;
    for (let y = Math.max(1, best - reach); y <= Math.min(last, best + reach); y++) {
      const k = Math.abs(best - y);
      if (wants[y] && k <= dist[y]) { dist[y] = k; right[y] = near[y][k]; }
    }
    for (let z = Math.max(1, best - 2 * reach); z <= Math.min(last, best + 2 * reach); z++) gain[z] = value(z);
  }
  return out;
}

export const SAMPLE_VALUE = 1e6; // the day's sample goes before everything else

/**
 * One airport's open questions, best first.
 * @param {string} origin
 * @param {Array<[string, number, number, number]>} routes  [dest, monthMask, weight, size (routeSize)]
 * @param {Array<{dest,date,price,flight_no,checked}>} rows  the fares held from this airport
 * @param {object} o
 * @param {number} o.now
 * @param {Record<string,[number,number]>} o.tried  key -> [not before (minute), failures]
 * @param {number} o.held   fares held in all, so the sample is drawn evenly from them
 * @param {number} o.nones  proven no-flight days held in all
 * @returns {Array<[key, value, group, sample?]>} group: see groupShares, -1 for the sample: [held price or null, checked minute]
 */
export function questions(origin, routes, rows, { now, tried = {}, held = 0, nones = 0, cfg = CFG }) {
  const minute = Math.floor(now / 60000);
  const today = Math.floor(now / DAY);
  const iso = isoDay(now);
  const days = daysAhead(today, cfg);
  const near = days.map((day) => day?.kind?.near || [1]);
  const { sample } = cfg.budget;
  const byRoute = new Map(routes.map(([d]) => [d, new Map()]));
  for (const r of rows) byRoute.get(r.dest)?.set(dayNo(r.date) - today, r);
  const failed = new Map();
  for (const [key, [, n]] of Object.entries(tried)) {
    if (!key.startsWith(origin)) continue;
    const d = key.slice(3, 6);
    if (!failed.has(d)) failed.set(d, []);
    failed.get(d).push([(dayNo(key.slice(6)) + 4) % 7, n]); // 1970-01-01 was a Thursday
  }
  const out = [];
  const sizes = cfg.demand.shares.ranks.length + 1;
  for (const [d, mask, weight, size = 0] of routes) {
    const have = byRoute.get(d);
    const flown = flownDays(have, days, failed.get(d));
    const n = days.length;
    const wants = new Float64Array(n);
    const right = new Float64Array(n);
    const may = new Float64Array(n);
    const dist = new Uint8Array(n).fill(FAR);
    const fresh = new Float64Array(n); // how sure the fare of the day itself still is; 0: none to show
    for (let l = 1; l < n; l++) {
      const { kind, date, bit, wd, lead } = days[l];
      if (!kind || !lead || !(mask & bit)) continue;
      wants[l] = weight * lead * cfg.demand.weekday[wd];
      const key = origin + d + date;
      const r = have.get(l);
      const age = isKnown(r) ? (now / 1000 - r.checked) / 86400 : Infinity;
      if (age <= kind.show_days) {
        if (r.price != null) fresh[l] = holds(kind, age);
        else [dist[l], right[l]] = [0, holds(kind, age)]; // a proven "no flight" is an answer too
      }
      if (tried[key]?.[0] > minute) continue;
      if (age <= kind.show_days && age * 24 >= 1) {
        const rate = r.price != null ? sample.per_day / Math.max(held, sample.per_day) : sample.none_per_day / Math.max(nones, sample.none_per_day);
        if (isoDay(r.checked * 1000) !== iso && draw(key + iso) < rate) {
          out.push([key, SAMPLE_VALUE, -1, [r.price ?? null, Math.floor(r.checked / 60)]]);
          continue;
        }
      }
      if (age >= kind.again_days) may[l] = flown[wd];
    }
    for (let l = 1; l < n; l++) {
      if (!wants[l] || dist[l] === 0) continue;
      for (let k = 0; k < near[l].length && dist[l] === FAR; k++) {
        const best = Math.max(fresh[l - k] || 0, fresh[l + k] || 0);
        if (best) { dist[l] = k; right[l] = best * near[l][k]; }
      }
    }
    for (const [l, value] of picksOf({ wants, right, dist, may, near }, cfg.per_route)) out.push([origin + d + days[l].date, value, cfg.kinds.list.indexOf(days[l].kind) * sizes + size]);
  }
  return out.sort((a, b) => b[1] - a[1]);
}

/** The list with one airport's questions replaced, best first; each group holds its share of queue_max. */
export function mergeQueue(queue, origin, fresh, cfg = CFG) {
  const room = groupShares(cfg).map((x) => Math.ceil(x * cfg.queue_max));
  return [...queue.filter(([key]) => !key.startsWith(origin)), ...fresh]
    .sort((a, b) => b[1] - a[1])
    .filter(([, , g]) => g < 0 || room[g]-- > 0)
    .map(([key, v, ...rest]) => [key, Number(v.toPrecision(4)), ...rest]);
}

/**
 * The next `n` jobs: the day's sample first, then every group by its share. A
 * handful of jobs cannot hold every group, so evenly spaced marks from a drawn
 * start say which ones have their turn now; over a day that comes out at the
 * shares. A group with nothing to ask leaves its turn to the best question of
 * all. Days already past, and what somebody asked since the list was made, are
 * dropped.
 */
export function takeJobs(queue, n, now, tried = {}, cfg = CFG) {
  const today = isoDay(now);
  const minute = Math.floor(now / 60000);
  const open = queue.filter(([key]) => key.slice(6) > today && !(tried[key]?.[0] > minute));
  const taken = new Set(open.filter(([, , g]) => g < 0).slice(0, n));
  const shares = groupShares(cfg);
  const turns = shares.map(() => 0);
  const marks = n - taken.size;
  const start = draw(`${now}/${queue.length}`);
  for (let i = 0, g = 0, upTo = shares[0]; i < marks; i++) {
    while (g < shares.length - 1 && (i + start) / marks >= upTo) upTo += shares[++g];
    turns[g] += 1;
  }
  for (const q of open) if (q[2] >= 0 && turns[q[2]] > 0) { turns[q[2]] -= 1; taken.add(q); }
  for (const q of open) { if (taken.size >= n) break; taken.add(q); }
  const jobs = [...taken].map(([key, , , sample]) => ({
    o: key.slice(0, 3), d: key.slice(3, 6), date: key.slice(6), tier: 'value', ...(sample ? { sample } : {}),
  }));
  return { jobs, rest: open.filter((q) => !taken.has(q)) };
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
 * The next `n` pairs of airports to try for a flight nobody listed, from place
 * `at` in a walk over all pairs, each with the place after it: [{ o, d, at }].
 * The walk goes round the origins, so no airport is asked twice running, and
 * the place moves on only for pairs really asked: a night or a full day costs
 * time, never a pair.
 */
export function nextFinds(airports, known, at, n) {
  const codes = Object.keys(airports || {}).sort();
  const all = codes.length * codes.length;
  const jobs = [];
  for (let i = 0; i < all && jobs.length < n; i++) {
    const p = ((at || 0) + i) % all;
    const o = p % codes.length;
    const d = (o + Math.floor(p / codes.length)) % codes.length;
    if (o === d || known.has(codes[o] + codes[d]) || km(airports[codes[o]], airports[codes[d]]) < FIND_MIN_KM) continue;
    jobs.push({ o: codes[o], d: codes[d], at: (p + 1) % all });
  }
  return jobs;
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

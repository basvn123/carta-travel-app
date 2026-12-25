/**
 * How right the held fares are, measured every day (D10, owner 2026-12-24).
 *
 * Each day a random sample of the fares the app shows is asked again
 * (queue.mjs `questions`) and compared with what we held: right is within 10%
 * of today's cheapest normal ticket. A held "no flight" is sampled too: it is
 * wrong when there turns out to be one. The report goes to R2 as
 * data/flights/_health.json, for the owner's admin page and the monitor
 * (scripts/monitor/check.py), which mails the owner when `alarm` is not empty.
 *
 * log: { 'YYYY-MM-DD': { kind: [asked, right, too cheap] } }. Pure.
 */
import { CFG, isoDay, kindOf } from './queue.mjs';

const DAY = 86400000;
export const NONE_KIND = 'none';

/** One comparison added: `held` the price we showed (null: no flight), `now` what the page says (null: none). */
export function addCheck(log, { date, held, found, at }, cfg = CFG) {
  const day = isoDay(at);
  const kind = held == null ? NONE_KIND : kindOf(Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / DAY), cfg)?.id;
  if (!kind) return log;
  const right = held == null ? found == null : found != null && Math.abs(held / found - 1) <= 0.1;
  const low = held != null && found != null && !right && held < found;
  const oldest = isoDay(at - cfg.accuracy.keep_days * DAY);
  const out = Object.fromEntries(Object.entries(log || {}).filter(([d]) => d >= oldest));
  const c = out[day]?.[kind] || [0, 0, 0];
  out[day] = { ...out[day], [kind]: [c[0] + 1, c[1] + (right ? 1 : 0), c[2] + (low ? 1 : 0)] };
  return out;
}

export const DRIFT_AGES = [1, 3, 7, 14, 28];

/**
 * How fast this kind goes stale, from the history on a sampled page: was the
 * price of `age` days ago within 10% of today's? { kind: { age: [n, held] } },
 * the same numbers config `kinds.holds` was measured from, so they can be
 * renewed without a search of their own.
 */
export function addDrift(drift, { ahead, past, price }, cfg = CFG) {
  const kind = kindOf(ahead, cfg)?.id;
  if (!kind || !(price > 0)) return drift || {};
  const at = new Map(past);
  const row = { ...drift?.[kind] };
  for (const age of DRIFT_AGES) {
    const was = at.get(age);
    if (!was) continue;
    const [n, ok] = row[age] || [0, 0];
    row[age] = [n + 1, ok + (Math.abs(was / price - 1) <= 0.1 ? 1 : 0)];
  }
  return { ...drift, [kind]: row };
}

/** Wilson's 95% interval, as shares. */
export function interval(ok, n) {
  if (!n) return [0, 1];
  const z = 1.96;
  const p = ok / n;
  const mid = p + (z * z) / (2 * n);
  const half = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(mid - half) / (1 + (z * z) / n), (mid + half) / (1 + (z * z) / n)];
}

const r3 = (x) => Math.round(x * 1000) / 1000;
const line = ([n, ok, low]) => ({ n, right: n ? r3(ok / n) : null, low: r3(interval(ok, n)[0]), high: r3(interval(ok, n)[1]), tooCheap: n ? r3(low / n) : null });

/** A sweep that asks and learns nothing is as bad as a wrong price, and no price shows it. */
function silence(log, { now, tallies, held }, cfg) {
  const { enough, failed_above: most } = cfg.accuracy;
  const [today, yesterday] = [isoDay(now), isoDay(now - DAY)];
  const out = [];
  for (const [who, t] of Object.entries(tallies)) {
    for (const d of [today, yesterday]) {
      const [asked, failed] = t?.[d] || [0, 0];
      if (asked >= enough && failed / asked > most) { out.push(`${failed} of ${asked} searches by the ${who} failed on ${d}`); break; }
    }
  }
  const asked = Object.values(tallies).reduce((n, t) => n + (t?.[yesterday]?.[0] || 0), 0);
  if (asked >= enough && held?.fares > 0 && !log?.[yesterday]) out.push(`${asked} searches on ${yesterday} and not one held fare asked again`);
  return out;
}

/**
 * The report of the last window_days.
 * @param {object} o  { now, spent, stops: { worker, box }, tallies: { worker, box }, held, drift }
 */
export function healthReport(log, { now, spent = null, stops = {}, tallies = {}, held = null, drift = null }, cfg = CFG) {
  const from = isoDay(now - (cfg.accuracy.window_days - 1) * DAY);
  const sum = {};
  for (const [d, kinds] of Object.entries(log || {})) {
    if (d < from) continue;
    for (const [k, v] of Object.entries(kinds)) sum[k] = (sum[k] || [0, 0, 0]).map((x, i) => x + v[i]);
  }
  const { [NONE_KIND]: none = [0, 0, 0], ...fares } = sum;
  const all = Object.values(fares).reduce((a, v) => a.map((x, i) => x + v[i]), [0, 0, 0]);
  const alarm = [];
  const total = line(all);
  if (total.n && total.high < cfg.accuracy.alarm_below) alarm.push(`only ${Math.round(100 * total.right)}% of sampled fares are within 10% (n ${total.n})`);
  const wrongNone = none[0] - none[1];
  if (none[0] && interval(wrongNone, none[0])[0] > cfg.accuracy.false_none_above) alarm.push(`${wrongNone} of ${none[0]} "no flight" days have a flight`);
  for (const [who, s] of Object.entries(stops)) {
    if ((s?.until || 0) > now) alarm.push(`${who} is stopped by Google until ${new Date(s.until).toISOString().slice(0, 16)}Z (${s.reason || 'refused'})`);
  }
  alarm.push(...silence(log, { now, tallies, held }, cfg));
  return {
    v: 1, at: new Date(now).toISOString(), days: cfg.accuracy.window_days, right: 'within 10% of the price asked again, random sample of shown fares',
    fares: total, kinds: Object.fromEntries(cfg.kinds.list.filter((k) => fares[k.id]).map((k) => [k.id, line(fares[k.id])])),
    noFlight: line(none), held, drift, asked: spent, cap: Object.fromEntries(['worker', 'box'].map((s) => [s, cfg.budget[s].per_day])),
    stops: Object.fromEntries(Object.entries(stops).map(([w, s]) => [w, { until: (s?.until || 0) > now ? new Date(s.until).toISOString() : null, slower: s?.slow || 1, reason: s?.reason || null }])),
    alarm,
  };
}

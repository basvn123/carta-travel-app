/**
 * fare-coverage.mjs: for how many days travellers ask does the app show a
 * flight price today? (ROADMAP D10.) Counted on the published files with the
 * app's own reader (`sweptNear`), so it can be run before and after the sweep's
 * plan is switched and compared with the replay in docs/owner/flight-sweep.md.
 * It reads our own data host only and searches nothing.
 *
 *   node scripts/eval/fare-coverage.mjs [--n 60] [--seed 1] [--dir <folder with the files>]
 *
 * A sample of airports, the same ones for the same seed. Every day of a month
 * the route flies in counts, except a day that was searched and has no flight.
 * Weights: config/fare-sweep.json (travellers per route, days ahead, weekday),
 * without the part that every route and day gets alike.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { sweptDay, sweptNear } from '../../src/lib/flights/flights.js';
import { CFG, passengersAt } from '../../workers/flight-sweep/src/queue.mjs';

const HOST = 'https://data.carta-europetravel.com/data/flights/';
const DAY = 86400000;
const PLAIN = { ...CFG, demand: { ...CFG.demand } };

const leads = (cfg) => {
  const w = [];
  for (const [a, b, share] of cfg.demand.lead) for (let l = a; l <= b; l++) w[l] = share / (b - a + 1);
  return w;
};

/** One airport's part: { asked, shown, own } in weight, { routes, months, monthsHeld } counted. */
export function coverageOf(origin, file, data, { now, cfg = PLAIN } = {}) {
  const rank = data.rankAt || new Map((data.rank || []).map((k, i) => [k, i]));
  const lead = leads(cfg);
  const today = Math.floor(now / DAY);
  const out = { asked: 0, shown: 0, own: 0, routes: 0, months: 0, monthsHeld: 0 };
  for (const [dest, mask] of Object.entries(data.routes?.[origin] || {})) {
    out.routes += 1;
    const route = passengersAt(rank.get(origin + dest), cfg);
    const months = new Map();
    for (let l = 1; l < lead.length; l++) {
      const at = new Date((today + l) * DAY);
      if (!(mask & (1 << at.getUTCMonth()))) continue;
      const date = at.toISOString().slice(0, 10);
      const own = sweptDay(file, 'out', dest, date, now);
      if (own === null) continue; // searched, no flight: an answer, not a gap
      const near = own || sweptNear(file, 'out', dest, date, { now });
      const w = route * lead[l] * cfg.demand.weekday[at.getUTCDay()];
      out.asked += w;
      if (near) out.shown += w;
      if (own) out.own += w;
      const month = date.slice(0, 7);
      months.set(month, months.get(month) || Boolean(own));
    }
    out.months += months.size;
    out.monthsHeld += [...months.values()].filter(Boolean).length;
  }
  return out;
}

/** `n` airports, drawn evenly by a seeded shuffle. */
export function drawAirports(list, n, seed = 1) {
  let s = seed >>> 0;
  const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const a = [...list].sort();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}

/** Shares with a 95% interval, drawn again by airport: the days of one airport are not independent. */
export function summary(parts, { rounds = 1000, seed = 7 } = {}) {
  const share = (list, top, base) => {
    const [t, b] = list.reduce((x, p) => [x[0] + p[top], x[1] + p[base]], [0, 0]);
    return b ? t / b : null;
  };
  const line = (top, base) => {
    let s = seed;
    const draws = Array.from({ length: rounds }, () => share(parts.map(() => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return parts[Math.floor((s / 4294967296) * parts.length)];
    }), top, base)).filter((x) => x != null).sort((x, y) => x - y);
    return { share: share(parts, top, base), low: draws[Math.floor(rounds * 0.025)], high: draws[Math.floor(rounds * 0.975)] };
  };
  return {
    airports: parts.length, routes: parts.reduce((x, p) => x + p.routes, 0),
    shown: line('shown', 'asked'), own: line('own', 'asked'), months: line('monthsHeld', 'months'),
  };
}

async function main(argv) {
  const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  const dir = arg('--dir', null);
  const read = async (name) => {
    if (dir) return JSON.parse(readFileSync(`${dir}/${name}`, 'utf8'));
    const r = await fetch(HOST + name);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return r.json();
  };
  const now = Number(arg('--now', Date.now()));
  const data = await read('_routes.json');
  data.rankAt = new Map((data.rank || []).map((k, i) => [k, i]));
  const parts = [];
  const missing = [];
  for (const o of drawAirports(Object.keys(data.routes), Number(arg('--n', 60)), Number(arg('--seed', 1)))) {
    // An airport without a file shows no fare at all: it counts, with nothing held.
    let file = null;
    try { file = await read(`${o}.json`); } catch (e) { missing.push(`${o} (${e.message})`); }
    parts.push(coverageOf(o, file, data, { now }));
  }
  const s = summary(parts);
  const p = (x) => `${(100 * x).toFixed(1)}%`;
  const show = (l) => `${p(l.share)} (95% ${p(l.low)} to ${p(l.high)})`;
  console.log(`${new Date(now).toISOString().slice(0, 16)}Z, ${s.airports} airports, ${s.routes} routes`);
  console.log(`asked days with a price on the screen   ${show(s.shown)}`);
  console.log(`of them a price of the day itself       ${show(s.own)}`);
  console.log(`route months with a price               ${show(s.months)}`);
  if (missing.length) console.log(`no file: ${missing.join(', ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));

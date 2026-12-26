/**
 * How much of the flight sweep a traveller can see today (D10): the share of
 * route-weeks with a fare young enough to show, per part of the calendar and
 * per size of route. Reads the published files, asks Google nothing.
 *
 * Used to decide whether weeks 27 to 45 stay (docs/owner/flights-late-weeks-deploy.md).
 * The files keep no history, so a daily run with --log makes it.
 *
 *   node scripts/quality/sweep_coverage.mjs                the live files
 *   node scripts/quality/sweep_coverage.mjs --dir <path>   files on disk, with _routes.json
 *   ... --at 2026-12-25T13:10Z                             another moment (for files kept)
 *   ... --log <file>                                       also add the day as one line, tabs between
 */
import { appendFile, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const HOST = 'https://data.carta-europetravel.com/data/flights';
const DAY = 86400000;
export const BANDS = [[1, 14], [15, 90], [91, 182], [183, 314]];
const SIZES = ['busiest 400', 'next 1,600', 'the rest'];
/** continent-app/config/pricing.json flights.max_age_days: a fare older than this is not shown. */
export const shows = (ahead, ageDays, max) => ageDays <= (ahead > max.late_after_days ? max.late : ahead > max.far_after_days ? max.far : max.near);

/** [weeks, weeks with a fare that shows] per band and size, for one airport's file. */
export function countFile(origin, to, rankAt, max, now, sum = BANDS.map(() => SIZES.map(() => [0, 0]))) {
  const today = Math.floor(now / DAY);
  for (const [dest, days] of Object.entries(to || {})) {
    const at = rankAt.get(origin + dest) ?? Infinity;
    const size = at < 400 ? 0 : at < 2000 ? 1 : 2;
    const held = new Set();
    for (const [date, v] of Object.entries(days)) {
      const day = Date.parse(date) / DAY;
      if (v && shows(day - now / DAY, now / DAY - v[5] / 1440, max)) held.add(day - today);
    }
    BANDS.forEach(([from, end], b) => {
      for (let w = from; w <= end; w += 7) {
        sum[b][size][0] += 1;
        for (let l = w; l < w + 7 && l <= end; l++) if (held.has(l)) { sum[b][size][1] += 1; break; }
      }
    });
  }
  return sum;
}

async function main() {
  const arg = (name) => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1]; };
  const dir = arg('--dir');
  const now = arg('--at') ? Date.parse(arg('--at')) : Date.now();
  const load = async (name) => {
    if (dir) return JSON.parse(await readFile(`${dir}/${name}`, 'utf8').catch(() => 'null'));
    const res = await fetch(`${HOST}/${name}`);
    return res.ok ? res.json() : null;
  };
  const conf = JSON.parse(await readFile(new URL('../../continent-app/config/pricing.json', import.meta.url), 'utf8')).rules['flights.max_age_days'].value;
  const routes = await load('_routes.json');
  if (!routes) throw new Error('no _routes.json');
  const rankAt = new Map((routes.rank || []).map((k, i) => [k, i]));
  let sum;
  let files = 0;
  for (const origin of Object.keys(routes.routes).sort()) {
    const f = await load(`${origin}.json`);
    if (f) { files += 1; sum = countFile(origin, f.to, rankAt, conf, now, sum); }
  }
  if (!files) throw new Error('no airport files');
  const share = ([n, has]) => `${((100 * has) / Math.max(1, n)).toFixed(1)}%`.padStart(12);
  console.log(`${new Date(now).toISOString().slice(0, 16)} UTC, ${files} airports, share of route-weeks with a fare that shows`);
  console.log('days'.padEnd(12) + ['all', ...SIZES].map((x) => x.padStart(12)).join(''));
  const line = [new Date(now).toISOString().slice(0, 16), files];
  BANDS.forEach(([a, b], i) => {
    const all = sum[i].reduce(([n, h], [x, y]) => [n + x, h + y], [0, 0]);
    console.log(`${a} to ${b}`.padEnd(12) + [all, ...sum[i]].map(share).join(''));
    line.push(share(all).trim(), share(sum[i][0]).trim());
  });
  // date, airports read, then per part of the calendar: all routes, the busiest 400
  if (arg('--log')) await appendFile(arg('--log'), `${line.join('\t')}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

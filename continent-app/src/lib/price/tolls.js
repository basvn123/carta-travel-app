/**
 * The toll of a drive, one model for every screen (E4b, ROADMAP D13, decision
 * .work/2026-11-19-fix-logic-w4/decision.md).
 *
 * The pipeline's toll layer (pipeline/toll_layer.py) prices a drive by the
 * countries it crosses, but only from the pipeline's own start, and ships only
 * the total per place. This is the app's copy of that method for any start:
 * the straight line from start to place is sampled every `sample_km`, each
 * sample takes the country of its cell on a 0.25 degree grid
 * (config/country-grid.json, built from country_shapes.json by
 * scripts/build-country-grid.mjs), the km a country holds are scaled to road
 * km and priced at that country's effective rate per 100 km, a vignette
 * country adds its vignette once, and the Brenner, Tauern, Karawanken and
 * Danish bridge crossings add their fixed fee. The road is not the line: a
 * vignette country the line only clips is driven around (`drivenCountries`). Every number is in config/pricing.json
 * `car.toll` with its sources and the date it was read.
 *
 * Pure: no fetching, no React.
 */
import GRID from '../../../config/country-grid.json' with { type: 'json' };
import { rule } from './config.js';
import { haversineKm } from '../nearby.js';
import { round2 } from '../math.js';

const TOLL = rule('car.toll');
const DETOUR = rule('car.model').road_detour_factor;

// The grid decoded once: one string-per-cell row of country codes, '' for sea.
const ROWS = GRID.rows.map((row) => {
  const cells = [];
  for (const run of row.split(',')) {
    const [iso, n] = run.split('*');
    for (let i = 0; i < Number(n); i++) cells.push(iso === '-' ? '' : iso);
  }
  return cells;
});

/** The ISO2 of the country a point is in, '' at sea, null off the grid. */
export function countryAt(lat, lon) {
  const y = Math.floor((lat - GRID.lat0) / GRID.step);
  const x = Math.floor((lon - GRID.lon0) / GRID.step);
  const row = ROWS[y];
  return row && x >= 0 && x < row.length ? row[x] : null;
}

const memo = new Map();

/** km of the straight line per country, in the order crossed: { km: { FR: 596 }, seq: ['BE', 'FR'] } (straight km). */
export function corridorCountries(from, to) {
  const key = `${from.lat.toFixed(2)},${from.lon.toFixed(2)}|${to.lat.toFixed(2)},${to.lon.toFixed(2)}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const total = haversineKm(from.lat, from.lon, to.lat, to.lon);
  const n = Math.max(2, Math.floor(total / TOLL.sample_km) + 1);
  const step = total / (n - 1);
  const km = {};
  const seq = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const iso = countryAt(from.lat + (to.lat - from.lat) * t, from.lon + (to.lon - from.lon) * t);
    if (!iso) continue;
    km[iso] = (km[iso] || 0) + step;
    if (seq[seq.length - 1] !== iso) seq.push(iso);
  }
  const out = { km, seq };
  if (memo.size >= 4000) memo.clear();
  memo.set(key, out);
  return out;
}

let borders = null;
/** Whether two countries share a border on the grid (within a cell). */
function touch(a, b) {
  if (!borders) {
    borders = new Set();
    for (const [y, row] of ROWS.entries()) {
      for (const [x, iso] of row.entries()) {
        for (const next of [row[x + 1], ROWS[y + 1]?.[x]]) if (iso && next && next !== iso) { borders.add(`${iso} ${next}`); borders.add(`${next} ${iso}`); }
      }
    }
  }
  return borders.has(`${a} ${b}`);
}

/**
 * The countries a driver really crosses: the line's, without a vignette country it only clips on the way (under
 * `clip_road_km` of road). Brussels to Nice cuts a corner of Switzerland and nobody buys a year's vignette for that.
 * It is only left out where the countries on both sides touch, and its km go to the one before it. The first and the last country always stay. `by_road` names the few drives where
 * the road takes another country than the line (Austria to Croatia: Slovenia, not Friuli).
 */
function drivenCountries(from, to, toIso2) {
  const line = corridorCountries(from, to);
  const last = toIso2 || line.seq[line.seq.length - 1];
  const ends = new Set([from.iso2 || line.seq[0], last]);
  const other = TOLL.by_road.find((r) => r.to.includes(last) && line.km[r.line] && line.seq.includes(r.through) && !ends.has(r.line));
  const road = (iso) => (iso === other?.line ? other.road : iso);
  const km = {};
  for (const [iso, n] of Object.entries(line.km)) km[road(iso)] = (km[road(iso)] || 0) + n;
  let seq = line.seq.map(road).filter((iso, i, all) => iso !== all[i - 1]);
  // The road over the Alps takes Austria or Switzerland, not a piece of both: the shorter piece goes.
  const alps = (iso) => (iso === 'CH' && km.AT > km.CH) || (iso === 'AT' && km.CH > km.AT);
  const clipped = (iso) => TOLL.vignettes[iso] && !ends.has(iso) && iso !== other?.road && (km[iso] * DETOUR < TOLL.clip_road_km || alps(iso));
  for (const iso of Object.keys(km).filter(clipped).sort((x, y) => km[x] - km[y])) {
    const without = seq.filter((x) => x !== iso).filter((x, i, all) => x !== all[i - 1]);
    // Leaving it out must leave a road: Germany and Italy do not touch, so one of the Alps between them stays.
    if (without.length < 2 || without.some((x, i) => i && !seq.join(' ').includes(`${without[i - 1]} ${x}`) && !touch(without[i - 1], x))) continue;
    const at = seq.indexOf(iso);
    const by = seq[at - 1] || seq[at + 1];
    km[by] = (km[by] || 0) + km[iso];
    delete km[iso];
    seq = without;
  }
  return { km, seq };
}

/**
 * The toll of one car on the drive from `from` to `to` (points with lat and
 * lon; `to.iso2` is the place's own country):
 *   -> { distanceOneWay, vignettes: [{ iso2, eur, label }], vignettesEur, crossings: [{ key, eur }], crossingsOneWay,
 *        countries: { FR: roadKm }, notes: [string] }
 * `distanceOneWay` and `crossingsOneWay` are one direction; a vignette is
 * bought once whichever way and however often the road is driven (vignetteBook).
 */
export function tollOf(from, to, toIso2 = null) {
  const { km, seq } = drivenCountries(from, to, toIso2);
  const rates = TOLL.distance_eur_per_100km;
  let distance = 0;
  const countries = {};
  for (const [iso, straight] of Object.entries(km)) {
    const road = straight * DETOUR;
    countries[iso] = Math.round(road);
    if (rates[iso]) distance += (road * rates[iso]) / 100;
  }
  const vignettes = Object.keys(km).filter((iso) => TOLL.vignettes[iso])
    .map((iso) => ({ iso2: iso, eur: TOLL.vignettes[iso].eur, label: TOLL.vignettes[iso].label }));
  const seen = new Set(seq);
  const cross = [];
  const X = TOLL.crossings_eur_round_trip;
  if (seen.has('AT') && seen.has('IT')) cross.push({ key: 'brenner', label: 'Brenner pass (A13)', eur: X.brenner });
  // Only a drive that comes in from Germany takes the Tauern and the Karawanken tunnel; from Vienna or Graz the road is free.
  else if (seen.has('AT') && seen.has('DE') && ['SI', 'HR', 'BA', 'RS', 'ME', 'MK', 'GR'].some((c) => seen.has(c))) {
    cross.push({ key: 'tauern', label: 'Tauern route (A10)', eur: X.tauern });
    if (seen.has('SI')) cross.push({ key: 'karawanken', label: 'Karawanken tunnel (A11)', eur: X.karawanken });
  }
  const beyondDk = ['SE', 'NO', 'FI'].includes(toIso2) && seen.has('DK');
  const zealand = toIso2 === 'DK' && seen.has('DK') && to.lon >= TOLL.zealand_east_of_lon;
  if (beyondDk || zealand) cross.push({ key: 'storebaelt', label: 'Storebaelt bridge', eur: X.storebaelt });
  if (beyondDk) cross.push({ key: 'oresund', label: 'Oresund bridge', eur: X.oresund });
  return {
    distanceOneWay: round2(distance),
    vignettes,
    vignettesEur: round2(vignettes.reduce((t, v) => t + v.eur, 0)),
    // The pipeline's crossing fees are round trip figures; one way is half.
    crossings: cross,
    crossingsOneWay: round2(cross.reduce((t, c) => t + c.eur, 0) / 2),
    countries,
    notes: [...vignettes.map((v) => v.label), ...cross.map((c) => c.label)],
  };
}

/**
 * The vignettes one trip has bought so far. A vignette is bought once a car a trip, so of a drive's vignettes
 * ([{ iso2, eur }], euros for every car) only what is not yet on the windscreens is due; a later drive with more
 * cars pays for the cars that have none.
 *   due(items)  what these would add, nothing bought
 *   buy(items)  the same, and they are bought
 */
export function vignetteBook() {
  const bought = new Map();
  const due = (items) => round2((items || []).reduce((n, v) => n + Math.max(0, v.eur - (bought.get(v.iso2) || 0)), 0));
  return {
    due,
    buy: (items) => {
      const eur = due(items);
      for (const v of items || []) bought.set(v.iso2, Math.max(v.eur, bought.get(v.iso2) || 0));
      return eur;
    },
  };
}

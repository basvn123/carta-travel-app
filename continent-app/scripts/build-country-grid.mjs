#!/usr/bin/env node
/*
 * Builds config/country-grid.json: which country a point of Europe is in, on a
 * 0.25 degree grid, so the car price can say which countries a drive crosses
 * without loading polygons (logic wave 4, E4b, D13). The pipeline's toll layer
 * does the same with Natural Earth polygons from the traveller's start only
 * (pipeline/toll_layer.py); this is the app's copy of the method for any start.
 *
 *   node scripts/build-country-grid.mjs [path/to/country_shapes.json]
 *
 * Reads public/country_shapes.json (43 countries, 5,960 points) and writes
 * the grid as one run-length string per latitude row: "FR*12,-*3,DE*9" is 12 cells of
 * France, 3 of sea, 9 of Germany. A cell takes the country of its centre.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(process.argv[2] || resolve(here, '../public/country_shapes.json'));
const out = resolve(here, '../config/country-grid.json');
const STEP = 0.25;
const LAT0 = 34; const LAT1 = 72; const LON0 = -25; const LON1 = 45;

const shapes = JSON.parse(readFileSync(src, 'utf8')).features;
const polys = [];
for (const f of shapes) {
  const g = f.geometry;
  const list = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const rings of list) {
    const ring = rings[0];
    let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
    for (const [x, y] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    polys.push({ iso: f.properties.iso2, ring, bbox: [x0, y0, x1, y1] });
  }
}

function inside(ring, x, y) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const countryAt = (lat, lon) => {
  for (const p of polys) {
    const [x0, y0, x1, y1] = p.bbox;
    if (lon >= x0 && lon <= x1 && lat >= y0 && lat <= y1 && inside(p.ring, lon, lat)) return p.iso;
  }
  return '-';
};

const rows = [];
for (let lat = LAT0 + STEP / 2; lat < LAT1; lat += STEP) {
  const cells = [];
  for (let lon = LON0 + STEP / 2; lon < LON1; lon += STEP) cells.push(countryAt(lat, lon));
  const runs = [];
  for (const c of cells) {
    const last = runs[runs.length - 1];
    if (last && last[0] === c) last[1]++; else runs.push([c, 1]);
  }
  rows.push(runs.map(([c, n]) => `${c}*${n}`).join(','));
}
const doc = {
  _about: 'Which country a point of Europe is in, 0.25 degree cells, one run-length row per latitude from the south (scripts/build-country-grid.mjs from public/country_shapes.json). The toll corridor of lib/price/tolls.js reads it (E4b, D13).',
  version: 1, step: STEP, lat0: LAT0, lon0: LON0, rows,
};
writeFileSync(out, `${JSON.stringify(doc)}\n`);
console.log(`${out}: ${rows.length} rows, ${(JSON.stringify(doc).length / 1024).toFixed(1)} KB`);

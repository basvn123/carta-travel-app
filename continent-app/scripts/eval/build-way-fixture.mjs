#!/usr/bin/env node
/*
 * Cuts the way-there golden set's catalogue from the wire (logic wave 4, E4, G1):
 * a dozen real places with the fields the way engines read (position, country,
 * anchor airport, stored transfer, road flag, car need), the airports they are
 * flown to, and the home towns and their airports' coordinates.
 *
 *   node scripts/eval/build-way-fixture.mjs [path/to/app_data.json] [--fresh]
 *
 * Reads public/app_data.json and writes tests/fixtures/logic-golden/way-places.json,
 * so CI needs no public/ folder. A place already in the file is kept as it was cut,
 * so adding a place never moves a frozen case; --fresh cuts every place again.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = resolve(here, '../..');
const FRESH = process.argv.includes('--fresh');
const src = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || resolve(app, 'public/app_data.json'));
const out = resolve(app, 'tests/fixtures/logic-golden/way-places.json');

const IDS = [
  'gem:annecy', 'LYS', 'GVA', 'gem:york', 'MAN', 'LBA', 'PMI', 'gem:soller', 'gem:valldemossa',
  'gem:galway-cliffs', 'SNN', 'DUB', 'KOW', 'gem:bruges', 'LIS', 'gem:bath', 'LHR',
  // One place behind each kind of vignette, so a drive that buys one is under test (judge of E4, 2026-12-23).
  'gem:interlaken', 'SZG', 'LJU',
];
const KEEP = ['id', 'city', 'country', 'iso2', 'tier', 'lat', 'lon', 'city_lat', 'city_lon', 'anchor_airport', 'iata', 'transfer', 'local_transport', 'driving_toll'];

const data = JSON.parse(readFileSync(src, 'utf8'));
const kept = !FRESH && existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')).destinations : {};
const destinations = {};
for (const id of IDS) {
  if (kept[id]) { destinations[id] = kept[id]; continue; }
  const d = data.destinations[id];
  if (!d) { console.error(`no destination ${id}`); continue; }
  const row = {};
  for (const k of KEEP) if (d[k] !== undefined) row[k] = d[k];
  if (row.local_transport) {
    row.local_transport = { road_connected: d.local_transport.road_connected, car_needed: d.local_transport.car_needed, rental_eur_per_day: d.local_transport.rental_eur_per_day };
  }
  if (row.transfer) row.transfer = { transfer_minutes_one_way: d.transfer.transfer_minutes_one_way, transfer_eur_one_way_pp: d.transfer.transfer_eur_one_way_pp, summary: d.transfer.summary };
  destinations[id] = row;
}
const origins = {};
for (const code of ['BRU', 'LHR', 'STN', 'DUB', 'AMS']) if (data.meta.origins[code]) origins[code] = data.meta.origins[code];
const doc = {
  _about: 'The way-there golden set catalogue (E4, G1): real places cut from public/app_data.json (generated 2026-06-07; Interlaken, Salzburg and Ljubljana from the wire of 2026-11-08) by scripts/eval/build-way-fixture.mjs. The homes are towns with the airport their sweep file flies from. Fares are NOT in here: way-engine.mjs builds a stand-in sweep file from FARE_EUR (a distance stand-in, not a measured price).',
  homes: {
    BRU: { name: 'Brussels', lat: 50.8467, lon: 4.3525, iso2: 'BE', country: 'Belgium', airport: 'BRU' },
    LON: { name: 'London', lat: 51.5074, lon: -0.1278, iso2: 'GB', country: 'United Kingdom', airport: 'LHR' },
  },
  origins,
  destinations,
};
writeFileSync(out, `${JSON.stringify(doc, null, 1)}\n`);
console.log(`${out}: ${Object.keys(destinations).length} places`);

#!/usr/bin/env node
/*
 * Cut the places of the month truth (tests/fixtures/logic-golden/month-truth.json)
 * and of the golden month cases (places.json) out of the wire file, so CI scores
 * the month engine (E5, ROADMAP G4) without a public/ folder. Only the fields
 * lib/monthScore.js reads are kept: places.json has no latitude or rain days.
 *
 *   node scripts/eval/build-month-fixture.mjs [path/to/app_data.json]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const APP = resolve(here, '../..');
const GOLDEN = resolve(APP, 'tests/fixtures/logic-golden');

/** The fields of one wire place the month engine reads. */
export function monthFields(d) {
  const c = d.climate || {};
  const likes = {};
  for (const [k, v] of Object.entries(d.taste?.likes || {})) likes[k] = [Array.isArray(v) ? v[0] : v];
  const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));
  return {
    id: d.id, city: d.city, iso2: d.iso2, lat: d.lat, lon: d.lon, categories: d.categories || [],
    place: { class: d.place?.class ?? null }, taste: { likes },
    climate: pick(c, ['m', 'best', 'rd', 'sun_h', 'wind', 'elev', 'water_c', 'heat', 'fire']),
    crowding: d.crowding ? { tier: d.crowding.tier, ...(d.crowding.monthly ? { monthly: d.crowding.monthly } : {}) } : null,
    ...(d.season ? { season: d.season } : {}),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const src = process.argv[2] || resolve(APP, 'public/app_data.json');
  const wire = JSON.parse(readFileSync(src, 'utf8'));
  const truth = JSON.parse(readFileSync(resolve(GOLDEN, 'month-truth.json'), 'utf8'));
  const blind = JSON.parse(readFileSync(resolve(GOLDEN, 'month-blind.json'), 'utf8'));
  const golden = JSON.parse(readFileSync(resolve(GOLDEN, 'places.json'), 'utf8')).places;
  const ids = [...new Set([...truth.cases.map((c) => c.place), ...blind.cases.map((c) => c.place), ...golden.map((p) => p.id)])];
  const missing = ids.filter((id) => !wire.destinations[id]);
  if (missing.length) throw new Error(`not in the wire file: ${missing.join(', ')}`);
  const out = resolve(GOLDEN, 'month-places.json');
  writeFileSync(out, `${JSON.stringify({ _about: 'Real places of month-truth.json and places.json, cut from the wire by scripts/eval/build-month-fixture.mjs. Fields the month engine reads; nothing else.', built: wire.meta?.built ?? null, places: ids.map((id) => monthFields({ id, ...wire.destinations[id] })) })}\n`);
  console.log(`wrote ${ids.length} places`);
}

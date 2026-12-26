/*
 * The bridge between liteapi_trial.py and the golden price scorer, so that a price of
 * LiteAPI is judged by the very rule the app's prices are judged by
 * (continent-app/scripts/eval/golden/adapters/golden-prices.mjs). It reads set.json,
 * the dev rows, and never the held-out file.
 *
 *   node scripts/quality/liteapi_score.mjs            the dev bed rows: [{ id, name, measure, tier, months }]
 *   node scripts/quality/liteapi_score.mjs --score    stdin { "BUD|bed-dorm": 17.5 or null, ... } to
 *                                                     { rows: [...], summary: { all, "bed-double", "bed-dorm" } }
 */
import { readFileSync } from 'node:fs';
import { isBed, keyOf, needOf, scoreOne, summarize } from '../../continent-app/scripts/eval/golden/adapters/golden-prices.mjs';

const set = JSON.parse(readFileSync(new URL('../../evals/golden/prices/set.json', import.meta.url), 'utf8'));
const beds = set.rows.filter((row) => row.split === 'dev' && isBed(row));

let out;
if (process.argv.includes('--score')) {
  const values = JSON.parse(readFileSync(0, 'utf8'));
  const scored = beds.filter((row) => keyOf(row) in values).map((row) => scoreOne(row, { value: values[keyOf(row)] }));
  const of = (measure) => summarize(scored.filter((s) => s.row.input.measure === measure));
  out = {
    rows: scored.map((s) => ({ town: s.row.input.place_id, measure: s.row.input.measure, price: s.app, typical: s.row.expect.typical, ape: s.ape, inRange: s.inRange, missing: s.missing })),
    summary: { all: summarize(scored), 'bed-double': of('bed-double'), 'bed-dorm': of('bed-dorm') },
  };
} else {
  out = beds.map((row) => ({ name: row.input.name, months: null, tier: 'dorm', ...needOf(row) }));
}
process.stdout.write(JSON.stringify(out));

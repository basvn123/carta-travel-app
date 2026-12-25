/*
 * The price truth set (golden-labels program, wave 3): the rows, their held-out pin, the builder,
 * the owner sheet and the golden-prices adapter. No network and no model. The adapter is tested
 * on a tiny stub wire built here (the worktree has no public/); the run on the real wire is a
 * separate step (scripts/eval/golden/prices/report.mjs). Anything that writes uses a temp copy of
 * evals/golden (CARTA_GOLDEN_DIR): the committed files are never changed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateResult } from '../scripts/eval/lib/results.mjs';
import { guidelineSha, loadSurface, readJson, validateSet, writeJson } from '../scripts/eval/golden/lib/rows.mjs';
import { checkPin } from '../scripts/eval/golden/lib/split.mjs';
import { parseCsv } from '../scripts/eval/golden/lib/sheet.mjs';
import { validateGolden, writeGoldenResult } from '../scripts/eval/golden/lib/golden-results.mjs';
import { checkSurface } from '../scripts/eval/golden/cli.mjs';
import { build, buildRow, mergeQuotes } from '../scripts/eval/golden/prices/build.mjs';
import { appValues, foodBasisOf, foodLikeQuote, quoteMonths, tierForKind } from '../scripts/eval/golden/prices/app-values.mjs';
import { categoryOf, needOf, rangeOf, run, scoreOne, seasonSpecific, summarize } from '../scripts/eval/golden/adapters/golden-prices.mjs';
import { GOLDEN_EVALS, EVALS } from '../scripts/eval/run.mjs';
import { UNREAD } from '../scripts/eval/golden/ask/claims-correct.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(here, '..', '..');
const GOLDEN = join(REPO, 'evals', 'golden');
const PRICES = join(GOLDEN, 'prices');

const temps = [];
const tempDir = (name) => { const d = mkdtempSync(join(tmpdir(), name)); temps.push(d); return d; };
function tempGolden() { const d = tempDir('golden-prices-'); cpSync(GOLDEN, d, { recursive: true }); return d; }
test.after(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });

const { set, heldout } = loadSurface('prices', GOLDEN);
const all = [...set.rows, ...heldout.rows];
const towns = readJson(join(PRICES, 'source', 'towns.json'));

/* ---- the set ---- */

test('the prices set validates with zero errors, one row per town and measure', () => {
  const r = checkSurface('prices', GOLDEN);
  assert.deepEqual(r.errors, []);
  assert.equal(r.counts.rows, all.length);
  assert.equal(new Set(all.map((x) => x.id)).size, all.length);
  assert.equal(r.counts.stale, 0, 'every row carries the current guide sha');
  const keys = all.map((x) => `${x.input.place_id}|${x.input.measure}`);
  assert.equal(new Set(keys).size, keys.length, 'one row per town and measure');
  for (const x of all) {
    assert.ok(['bed-double', 'bed-dorm', 'food-day'].includes(x.input.measure));
    assert.equal(x.input.people, x.input.measure === 'bed-double' ? 2 : 1);
    assert.equal(x.expect.unit, x.input.measure === 'food-day' ? 'EUR per person per day' : 'EUR per night');
    assert.ok(x.expect.typical > 0, `${x.id} has a typical figure`);
    for (const k of ['low', 'high']) assert.ok(x.expect[k] === null || x.expect[k] > 0);
    assert.match(x.expect.quote_date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(x.label, 'draft');
    assert.equal(x.provenance, 'real');
  }
});

test('every row has an outside source and evidence, never a project URL; unread evidence is low confidence', () => {
  for (const x of all) {
    const urls = Array.isArray(x.source_url) ? x.source_url : [x.source_url];
    assert.ok(urls.length > 0 && urls.every((u) => /^https?:\/\//.test(u)), `${x.id} source`);
    assert.ok(!urls.some((u) => /viantra|carta|app_data|continent-app\/public|r2\.dev/i.test(u)), `${x.id} names a project URL`);
    assert.ok(x.evidence.trim().length > 20, `${x.id} evidence`);
    if (/budgetyourtrip\./i.test(urls[0]) || UNREAD.test(`${x.evidence} ${x.notes || ''}`)) assert.equal(x.confidence, 'low', `${x.id} rests on a snippet`);
    if (x.confidence === 'low' && UNREAD.test(x.evidence)) assert.ok(x.notes, `${x.id} says why`);
  }
  // A row built from a snippet says in its evidence that the page was not read.
  const snippet = all.find((x) => /budgetyourtrip\./i.test(x.source_url));
  assert.match(snippet.evidence, /Not read from the page/);
  assert.ok(all.some((x) => x.confidence === 'normal'), 'some rows rest on a page that was read');
});

test('59 of the 60 chosen towns are represented, 20 low, 19 mid and 20 high, and Florence is the one without a quote', () => {
  assert.equal(towns.length, 60);
  const have = new Set(all.map((x) => x.input.place_id));
  assert.equal(have.size, 59);
  const missing = towns.filter((t) => !have.has(t.id)).map((t) => t.id);
  assert.deepEqual(missing, ['FLR']);
  const tier = (t) => towns.filter((x) => have.has(x.id) && x.tier === t).length;
  assert.deepEqual([tier('low'), tier('mid'), tier('high')], [20, 19, 20]);
  assert.deepEqual([towns.filter((x) => x.tier === 'low').length, towns.filter((x) => x.tier === 'mid').length, towns.filter((x) => x.tier === 'high').length], [20, 20, 20]);
  for (const x of all) {
    const t = towns.find((y) => y.id === x.input.place_id);
    assert.equal(x.slice.tier, t.tier);
    assert.equal(x.slice.class, t.class);
    assert.equal(x.slice.bed_q, t.bed_q);
    assert.equal(x.slice.measure, x.input.measure);
  }
  assert.ok(all.some((x) => x.slice.bed_q === 'measured') && all.some((x) => x.slice.bed_q === 'modelled'));
});

test('the held-out pin holds, the share is about 20 percent, and every tier and measure has held-out rows', () => {
  assert.equal(checkPin('prices', GOLDEN), null);
  const share = heldout.rows.length / all.length;
  assert.ok(share > 0.15 && share < 0.25, `held-out share ${share}`);
  for (const x of heldout.rows) assert.ok(x.id.length >= 8);
  for (const tier of ['low', 'mid', 'high']) for (const m of ['bed-double', 'bed-dorm', 'food-day']) {
    assert.ok(heldout.rows.some((x) => x.slice.tier === tier && x.slice.measure === m), `held-out ${tier} ${m}`);
  }
});

/* ---- the builder ---- */

test('the builder is re-runnable and never overwrites a row the owner changed', () => {
  const d = tempGolden();
  const before = readFileSync(join(d, 'prices', 'set.json'), 'utf8');
  const a = build({ dir: d });
  assert.equal(a.check.errors.length, 0);
  assert.equal(readFileSync(join(d, 'prices', 'set.json'), 'utf8'), before, 'the same inputs give the same file');
  assert.equal(a.noQuote.join(','), 'FLR');
  assert.ok(a.skipped.length > 0, 'measures with no quote are counted');
  // The owner verified one row: a rebuild keeps it as it is.
  const s = readJson(join(d, 'prices', 'set.json'));
  s.rows[0] = { ...s.rows[0], label: 'verified', verified_by: 'owner', verified_on: '2026-12-07', why: 'kept by the owner' };
  writeJson(join(d, 'prices', 'set.json'), s);
  const b = build({ dir: d });
  assert.equal(b.locked, 1);
  assert.equal(readJson(join(d, 'prices', 'set.json')).rows.find((x) => x.id === s.rows[0].id).why, 'kept by the owner');
});

test('a quote from a snippet, an unchecked rate or a low-confidence town makes a low-confidence row', () => {
  const town = towns[0];
  const part = { low: 10, typical: 12, high: 15, source_url: 'https://example.com/a', evidence: 'Page shows 12 EUR', currency_note: 'EUR', quote_date: '2026-12-06', stay_dates: 'average, year', kind: '3-star hotel double' };
  const mk = (p, meta = {}) => buildRow(town, { ...part, ...p }, 'bed-double', { why: 'w', relevance: 'common', ...meta }, { guideSha: 'abcdef123456', split: 'dev' });
  assert.equal(mk({}).confidence, 'normal');
  assert.equal(mk({ source_url: 'https://www.budgetyourtrip.com/x' }).confidence, 'low');
  assert.equal(mk({ evidence: 'Read from a search snippet' }).confidence, 'low');
  assert.equal(mk({ currency_note: 'at 11 NOK/EUR (assumed)' }).confidence, 'low');
  assert.equal(mk({}, { confidence: 'low' }).confidence, 'low');
  assert.match(mk({ evidence: 'from memory' }).evidence, /^\[Not read from the page/);
  assert.match(mk({ low: null }).notes, /no low or high end/);
});

test('the fill file wins part by part over the main quote files', () => {
  const m = mergeQuotes([
    { quotes: [{ id: 'X', bed: { dorm_eur: { typical: 10 }, double_eur: { typical: 50 } }, food: { per_day_eur: { typical: 30 } }, notes: 'a' }] },
    { quotes: [{ id: 'X', food: { per_day_eur: { typical: 40 } }, bed: { double_eur: null }, notes: 'b' }] },
  ]);
  const x = m.get('X');
  assert.equal(x.parts.food.typical, 40);
  assert.equal(x.parts.double.typical, 50, 'a null part in the fill leaves the main one');
  assert.equal(x.parts.dorm.typical, 10);
});

/* ---- the owner sheet ---- */

test('the verify sheet has 20 rows, at least half low confidence, and its key maps every code to a row', () => {
  const dir = join(PRICES, 'sheets');
  const csv = readFileSync(join(dir, '2026-12-06-verify.csv'), 'utf8').replace(/^﻿/, '');
  const rows = parseCsv(csv).filter((r) => /^Q\d+$/.test(r[0]));
  assert.equal(rows.length, 20);
  const key = readJson(join(dir, '2026-12-06-verify.key.json'));
  assert.equal(key.mode, 'verify');
  const byId = new Map(all.map((x) => [x.id, x]));
  const ids = Object.values(key.codes);
  assert.equal(ids.length, 20);
  assert.ok(ids.every((id) => byId.has(id)));
  assert.ok(ids.filter((id) => byId.get(id).confidence === 'low').length >= 10, 'half or more are low confidence');
  assert.ok(rows.every((r) => /^https?:\/\//.test(r[3]) && r[4].length > 0), 'each row shows its source link and evidence');
});

/* ---- the mapping and the scoring ---- */

test('a quote kind maps to the closest stay tier', () => {
  assert.equal(tierForKind('3-star hotel double'), 'hotel3');
  assert.equal(tierForKind('hotel average (all stars)'), 'hotel3');
  assert.equal(tierForKind('3 to 4 star hotel double'), 'hotel3');
  assert.equal(tierForKind('hostel private room (budget, not a hotel double)'), 'private');
  assert.equal(tierForKind('budget hotel range'), 'hotel2');
  assert.equal(tierForKind('2 to 3 star hotel double'), 'hotel2');
  assert.equal(tierForKind('hotel average (2 to 3 star)'), 'hotel2');
  for (const x of all.filter((r) => r.input.measure === 'bed-double')) assert.ok(['private', 'hotel2', 'hotel3'].includes(needOf(x).tier));
});

test('range and error: a missing end gives typical plus or minus 25 percent, flagged; named seasons are flagged', () => {
  assert.deepEqual(rangeOf({ low: 10, typical: 20, high: 30 }), { low: 10, high: 30, assumed: false, widened: false });
  // A range narrower than the band is widened to it, on the side that is narrower.
  assert.deepEqual(rangeOf({ low: 183, typical: 184.5, high: 186 }), { low: 138.375, high: 230.625, assumed: false, widened: true });
  assert.deepEqual(rangeOf({ low: 10, typical: 20, high: 22 }), { low: 10, high: 25, assumed: false, widened: true });
  assert.deepEqual(rangeOf({ low: null, typical: 100, high: 120 }), { low: 75, high: 125, assumed: true, widened: false });
  assert.deepEqual(rangeOf({ low: 80, typical: 100, high: null }), { low: 75, high: 125, assumed: true, widened: false });
  assert.equal(seasonSpecific({ stay_dates: 'mid-July 2026 test date' }), true);
  assert.equal(seasonSpecific({ stay_dates: 'average, year' }), false);
  assert.equal(seasonSpecific({ stay_dates: 'average, undated' }), false);
  const row = { id: 'r', input: { measure: 'bed-double' }, slice: {}, expect: { low: 70, typical: 80, high: 90 }, evidence: '', confidence: 'normal' };
  const s = scoreOne(row, { value: 104, quality: 'measured' });
  assert.equal(s.ape, 0.3);
  assert.equal(s.inRange, false);
  // 100 is outside 70 to 90 but inside the widened band of 60 to 100.
  assert.equal(scoreOne(row, { value: 100, quality: 'measured' }).inRange, true);
  assert.ok(scoreOne(row, { value: 100, quality: 'measured' }).flags.includes('range widened'));
  assert.equal(categoryOf(s), 'app above quote high, double measured');
  assert.equal(categoryOf(scoreOne(row, { value: 55, quality: 'modelled' })), 'app below quote low, double modelled');
  assert.equal(scoreOne(row, { value: null }).missing, true);
  assert.deepEqual(summarize([scoreOne(row, { value: 80 }), scoreOne(row, { value: null })]), { n: 2, scored: 1, missing: 1, mdape: 0, in_range: 1 });
});

/* ---- the adapter on a stub wire ---- */

// Two towns that price the way the wire does (beds per tier, food costs), plus one the stub quotes know nothing about.
const costs = { meal_mid_eur: 20, meal_cheap_eur: 10, fastfood_eur: 8, drink_out_eur: 3, cocktail_eur: 7, coffee_eur: 3, grocery_day_eur: 9, club_entry_eur: 8, level: 'city' };
const town = (id, iso2, beds) => ({ id, iata: id, city: id, country: iso2 === 'HU' ? 'Hungary' : 'Poland', iso2, lat: 47, lon: 19, costs: { ...costs }, place: { class: 'city' },
  accommodation: { beds, q: 'measured', captured: '2026-10-01', supply: { hostel: true, hotel: true, hotel5: false, bnb: true } } });
const stubWire = () => ({
  AAA: town('AAA', 'HU', { dorm: 20, private: 60, hotel2: 80, hotel3: 100, hotel4: 140, bnb_home: { 2: 90, 4: 110, 6: 150, 8: 190 }, bnb_room: 70 }),
  BBB: town('BBB', 'PL', { dorm: 30, private: 70, hotel2: 90, hotel3: 120, hotel4: 160, bnb_home: { 2: 100, 4: 120, 6: 160, 8: 200 }, bnb_room: 80 }),
});

function stubGolden() {
  const d = tempDir('golden-prices-stub-');
  mkdirSync(join(d, 'prices'), { recursive: true });
  cpSync(join(PRICES, 'GUIDE.md'), join(d, 'prices', 'GUIDE.md'));
  cpSync(join(PRICES, 'fields.json'), join(d, 'prices', 'fields.json'));
  const sha = guidelineSha('prices', d);
  const row = (id, place, measure, expect, slice, extra = {}) => ({
    id, input: { place_id: place, name: place, iso2: 'HU', measure, people: measure === 'bed-double' ? 2 : 1 },
    expect: { unit: 'EUR per night', quote_date: '2026-12-06', stay_dates: 'average, year', basis: measure === 'bed-double' ? '3-star hotel double' : 'x', ...expect },
    source_url: 'https://example.com/q', evidence: 'a quote read on the page', label: 'draft', drafted_by: 'test', verified_by: null, verified_on: null, guideline_sha: sha,
    split: 'dev', provenance: 'real', slice: { tier: 'mid', class: 'hub', bed_q: 'measured', country: 'HU', measure, ...slice }, why: 'test', relevance: 'common', ...extra,
  });
  const dev = [
    // Measured bed: app 100 (hotel3 stayEur 50 x 2) against typical 76: error 31.6%; the range 70 to 90 is widened to 57 to 95, still outside.
    row('stub-aaa-double', 'AAA', 'bed-double', { low: 70, typical: 76, high: 90 }, {}),
    // Measured bed: app dorm 20 = typical: error 0, inside.
    row('stub-aaa-dorm', 'AAA', 'bed-dorm', { low: 15, typical: 20, high: 25 }, {}),
    // Measured bed: app 120 against typical 100 with no high end: assumed 75 to 125, error 20%, inside.
    row('stub-bbb-double', 'BBB', 'bed-double', { low: 90, typical: 100, high: null }, { country: 'PL' }),
    // Modelled bed: app dorm 30 against typical 60: error 50%, outside.
    row('stub-bbb-dorm', 'BBB', 'bed-dorm', { low: 50, typical: 60, high: 70 }, { bed_q: 'modelled', country: 'PL' }),
    // The wire has no such town: missing, not zero.
    row('stub-ccc-dorm', 'CCC', 'bed-dorm', { low: 10, typical: 15, high: 20 }, {}),
  ];
  const held = [{ ...row('stub-heldout-aaa-dorm', 'AAA', 'bed-dorm', { low: 25, typical: 30, high: 40 }, {}), split: 'heldout' }];
  writeJson(join(d, 'prices', 'set.json'), { surface: 'prices', version: 1, about: 'stub', rows: dev });
  writeJson(join(d, 'prices', 'heldout.json'), { surface: 'prices', version: 1, about: 'stub', rows: held });
  return { d, dev, held };
}

test('the app values come from the real price functions: a double is two seats of the tier, a dorm is one bed', async () => {
  const wire = stubWire();
  const v = await appValues(wire, [{ id: 'AAA', measure: 'bed-double', tier: 'hotel3' }, { id: 'BBB', measure: 'bed-double', tier: 'hotel5' }, { id: 'AAA', measure: 'bed-dorm' }, { id: 'AAA', measure: 'food-day' }, { id: 'CCC', measure: 'bed-dorm' }]);
  assert.equal(v.get('AAA|bed-double').value, 100);
  assert.equal(v.get('AAA|bed-double').tier, 'hotel3');
  assert.equal(v.get('AAA|bed-dorm').value, 20);
  assert.ok(v.get('AAA|food-day').value > 0);
  assert.equal(v.get('AAA|bed-double').quality, 'measured');
  assert.equal(v.get('CCC|bed-dorm').value, null);
  // A tier the town has no supply of is missing, not the fallback tier's figure; the default tier's figure is still kept.
  assert.equal(v.get('BBB|bed-double').value, null);
  assert.match(v.get('BBB|bed-double').note, /no hotel5 supply/);
  assert.ok(v.get('BBB|bed-double').default > 0);
});

test('the adapter gives the known MdAPE and in-range numbers on the stub wire and counts the missing row', async () => {
  const { d } = stubGolden();
  assert.deepEqual(validateSet(readJson(join(d, 'prices', 'set.json')), { surface: 'prices', heldout: readJson(join(d, 'prices', 'heldout.json')), dir: d }).errors, []);
  const r = await run({ dir: d, destinations: stubWire(), wire: { asof: '2026-01-01', generated_at: '2026-01-01T00:00:00Z', schema_version: 20 } });
  assert.deepEqual([...validateResult(r), ...validateGolden(r)], []);
  const p = r.golden.prices;
  // Measured beds on dev: double 100 vs 76 (out), dorm 20 vs 20 (in), double 120 vs 100 (in, range assumed), CCC missing.
  assert.deepEqual(p.dev.measured_beds, { n: 4, scored: 3, missing: 1, mdape: 0.2, in_range: 0.6667 });
  assert.equal(r.golden.score.value, 0.6667);
  assert.equal(r.headline.value, 0.6667);
  assert.equal(r.golden.score.key, 'in_range_measured_beds');
  assert.deepEqual(p.dev.modelled_beds, { n: 1, scored: 1, missing: 0, mdape: 0.5, in_range: 0 });
  assert.deepEqual(p.dev.overall, { n: 5, scored: 4, missing: 1, mdape: 0.2579, in_range: 0.5 });
  // Two ranges on dev rows and one held-out range are narrower than typical plus or minus 25%.
  assert.equal(p.widened_ranges, 3);
  assert.deepEqual(p.measured_beds_own_block.scored + p.measured_beds_shared_block.scored, 3, 'every measured bed is on an own or a shared block');
  assert.equal(p.dev.by_measure['bed-dorm'].missing, 1);
  assert.equal(p.dev.by_tier.mid.n, 5);
  assert.deepEqual(p.missing_rows.map((m) => m.id), ['stub-ccc-dorm']);
  assert.equal(p.assumed_ranges, 1);
  // Held-out: dorm 20 vs typical 30 and range 25 to 40: out, error 33%.
  assert.equal(r.golden.heldout_score, 0);
  assert.equal(p.heldout.overall.mdape, 0.3333);
  assert.equal(r.golden.n.scored, 4, 'a missing row is not a scored row');
  assert.equal(r.gated, false);
  assert.equal(r.kind, 'data');
  assert.equal(p.proposed_gate.would_pass, false);
  assert.equal(r.inputs.wire_asof, '2026-01-01');
  assert.equal(r.metrics['measured_beds.in_range'], 0.6667);
  assert.ok(r.golden.worst_slice);
  assert.equal(r.golden.real_share, 1);
  // The failures keep a category column and the missing row is reported after the misses.
  const out = tempDir('golden-prices-out-');
  const w = writeGoldenResult(r, out);
  const md = readFileSync(w.errors, 'utf8');
  assert.match(md, /app above quote high, double measured/);
  assert.match(md, /app has no figure, dorm/);
  assert.ok(r.golden.failures.findIndex((f) => f.id === 'stub-ccc-dorm') > r.golden.failures.findIndex((f) => f.id === 'stub-aaa-double'));
});

test('golden-prices is registered next to the other golden evals, never in EVALS', () => {
  assert.ok(GOLDEN_EVALS.includes('golden-prices'));
  assert.ok(!EVALS.some((e) => e.startsWith('golden-')));
  assert.equal(EVALS.length, 16);
  const src = readFileSync(join(here, '..', 'scripts', 'eval', 'run.mjs'), 'utf8');
  assert.match(src, /'golden-prices': 'data'/);
  assert.ok(existsSync(join(here, '..', 'scripts', 'eval', 'golden', 'adapters', 'golden-prices.mjs')));
});

test('the committed result file, if present, is the one the code writes: valid and with the real share at 100 percent', () => {
  const p = join(REPO, 'data', 'reports', 'evals', 'latest', 'golden-prices.json');
  if (!existsSync(p)) return;
  const r = readJson(p);
  assert.deepEqual([...validateResult(r), ...validateGolden(r)], []);
  assert.equal(r.golden.real_share, 1);
  assert.equal(r.golden.n.rows, all.length);
  assert.equal(r.golden.set_sha256.length, 64);
});

test('the guide names the tier buckets, the mapping, three worked examples and the unverifiable rule', () => {
  const g = readFileSync(join(PRICES, 'GUIDE.md'), 'utf8');
  for (const t of ['Eurostat', 'CH, NO, IS', 'PL, HU, RO', 'hotel3', 'foodBreakdown', 'Mark `unverifiable` when', '## Irrelevant rows', 'within 12 months']) assert.ok(g.includes(t), t);
  assert.equal((g.match(/^\d\. \*\*/gm) || []).length, 3, 'three worked examples');
});

/* ---- the money, food and booking rules ---- */

test('the one food formula reproduces a Numbeo-style row and every food row with meal prices uses it', async () => {
  const { foodFromMeals, recomputeQuote, RATES } = await import('../scripts/eval/golden/prices/convert.mjs');
  // Budapest: 4,500 Ft (3,500-7,379), mid-range for two 20,000 Ft, 369 Ft per EUR: 24 / 30 / 45.
  const bud = foodFromMeals('Meal at an Inexpensive Restaurant 4,500 Ft (range 3,500-7,379); Meal for Two Mid-Range 20,000 Ft (14,000-30,000).', 'HU');
  assert.deepEqual([bud.low, bud.typical, bud.high], [24, 30, 45]);
  // No range and no mid-range price: 2 x, 2.5 x and 3 x the meal.
  const one = foodFromMeals('basic meal with drink at an inexpensive restaurant about 10.00 EUR', 'LT');
  assert.deepEqual([one.low, one.typical, one.high], [20, 25, 30]);
  // A currency with no dated rate is approximate.
  assert.equal(foodFromMeals('Meal, Inexpensive Restaurant: 175.00 kr (130.00-250.00). Meal for 2, Mid-range: 1,000.00 kr', 'SE').approx, true);
  assert.equal(foodFromMeals('Past travelers spent $102 on meals per day', 'BE'), null);
  const food = all.filter((x) => x.input.measure === 'food-day');
  assert.ok(food.length > 40);
  for (const x of food) {
    const f = foodFromMeals(x.evidence, x.input.iso2);
    if (x.derived) { assert.equal(f, null, `${x.id} shows meal prices, so it is not derived`); assert.equal(x.confidence, 'low'); assert.match(x.expect.basis, /^derived, not on the one food formula/); continue; }
    assert.deepEqual([x.expect.low, x.expect.typical, x.expect.high], [f.low, f.typical, f.high], `${x.id} is on the one formula`);
    assert.equal(x.fx_approx === true, f.approx);
  }
  assert.ok(all.filter((x) => x.derived).length >= 1);
  // USD at 1.15 or 0.87 is put on the one USD rate when the amount is in the evidence; an untraceable figure is flagged.
  const rc = recomputeQuote({ low: null, typical: 18, high: 30, evidence: 'average dorm bed USD 21; Savvy Backpacker EUR 30', currency_note: 'USD converted at about 1 EUR = 1.15 USD (approximate)' });
  assert.equal(rc.typical, Math.round(21 / RATES.USD.rate));
  assert.equal(rc.high, 30);
  assert.equal(rc.approx, false);
  assert.equal(recomputeQuote({ typical: 77, evidence: 'about 80 something', currency_note: 'approximate' }).approx, true);
  assert.equal(recomputeQuote({ typical: 18, evidence: 'USD 19', currency_note: 'USD 19 at 1.0801' }).approx, false);
});

test('Booking.com medians label the 13 rows they cover: low = lower median, high = higher, typical = mean', () => {
  const src = readJson(join(PRICES, 'source', 'booking-quotes.json'));
  const ids = Object.keys(src.quotes);
  assert.equal(ids.length, 13);
  const byId = new Map(all.map((x) => [x.id, x]));
  for (const id of ids) {
    const q = src.quotes[id];
    const row = byId.get(id);
    assert.ok(row, id);
    const lo = Math.min(q.may.med, q.aug.med);
    const hi = Math.max(q.may.med, q.aug.med);
    assert.deepEqual([row.expect.low, row.expect.high], [lo, hi]);
    assert.ok(Math.abs(row.expect.typical - (lo + hi) / 2) < 0.01);
    assert.equal(row.source_url, q.url);
    assert.match(row.evidence, new RegExp(`n=${q.may.n}, min ${q.may.min}, median ${q.may.med}`));
    assert.equal(row.confidence, Math.min(q.may.n, q.aug.n) >= 8 ? 'normal' : 'low', id);
    if (row.confidence === 'low') assert.match(row.notes, /thin supply/);
    assert.equal(row.expect.quote_date, '2026-12-07');
  }
  // The Wroclaw private room (a point quote) replaces the implausible 17/17/17 label.
  const w = byId.get('price-wro-bed-double');
  assert.equal(w.expect.typical, 58.5);
  assert.match(w.notes, /17\/17\/17/);
});

test('a point quote (low = typical = high) gets the 25 percent band, like a missing end', () => {
  assert.deepEqual(rangeOf({ low: 30, typical: 30, high: 30 }), { low: 22.5, high: 37.5, assumed: true, widened: false });
  const row = { id: 'p', input: { measure: 'bed-dorm' }, slice: {}, expect: { low: 30, typical: 30, high: 30 }, evidence: '', confidence: 'normal' };
  assert.equal(scoreOne(row, { value: 32, quality: 'measured' }).inRange, true);
  assert.ok(scoreOne(row, { value: 32, quality: 'measured' }).flags.includes('range assumed'));
  assert.equal(scoreOne(row, { value: 40, quality: 'measured' }).inRange, false);
  assert.ok(scoreOne({ ...row, derived: true, fx_approx: true }, { value: 32 }).flags.includes('food derived'));
});

test('the report names the repaired beds and the copied bed blocks from the run, and says the wire has no _asof', async () => {
  const { readmeMarkdown } = await import('../scripts/eval/golden/prices/report.mjs');
  const { d } = stubGolden();
  const wire = stubWire();
  // The stub's dorm of town BBB is above the dorm bound of 150: the engine repairs it from the country's other towns.
  wire.DDD = town('DDD', 'PL', { dorm: 25, private: 61, hotel2: 91, hotel3: 121, hotel4: 161, bnb_home: { 2: 101, 4: 121, 6: 161, 8: 201 }, bnb_room: 81 });
  wire.BBB.accommodation.beds.dorm = 400;
  wire.CCC = town('CCC', 'PL', { ...wire.BBB.accommodation.beds });
  const r = await run({ dir: d, destinations: wire, wire: { asof: null, generated_at: '2026-01-01T00:00:00Z', schema_version: 20 } });
  const rep = r.golden.prices.repaired_beds.find((x) => x.id === 'stub-bbb-dorm');
  assert.ok(rep, 'the repaired dorm is listed');
  assert.deepEqual([rep.raw, rep.bound], [400, [6, 150]]);
  assert.ok(r.golden.prices.twin_blocks.some((t) => t.place_id === 'BBB' && t.twins.includes('CCC')));
  const md = readmeMarkdown({ dev: [], heldout: [] }, r);
  assert.match(md, /Findings for the owner/);
  assert.match(md, /countryStayMediansSteps/);
  assert.match(md, /carries no `_asof`/);
});

test('a quote for named dates is compared with the price of those months, a yearly average is not', () => {
  assert.deepEqual(quoteMonths({ stay_dates: 'May (2027-05-11 to 2027-05-12) and Aug (2027-08-11 to 2027-08-12)' }), [5, 8]);
  assert.equal(quoteMonths({ stay_dates: 'average over the year, dates not stated' }), null);
  assert.equal(quoteMonths({}), null);
});

test('a quote for meals is held against meals, not against drinks and a night out', () => {
  const day = { total: 48, drinks: 5, clubbing: 6 };
  assert.equal(foodBasisOf({ basis: 'one food formula on dated meal prices: 2.5 x' }), 'formula');
  assert.equal(foodBasisOf({ basis: 'derived, not on the one food formula: Budget Your Trip' }), 'meals');
  assert.equal(foodLikeQuote({ meal_cheap_eur: 14 }, day, 'formula'), 35);
  assert.equal(foodLikeQuote({ meal_cheap_eur: 14 }, day, 'meals'), 37);
  assert.equal(foodLikeQuote({}, day, 'formula'), null);
  assert.equal(foodLikeQuote({}, null, 'meals'), null);
});

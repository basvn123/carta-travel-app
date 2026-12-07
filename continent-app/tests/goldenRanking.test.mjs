/*
 * The ranking and ratings sets (golden-labels program, wave 4): rows, held-out pins, builders,
 * owner sheets and the golden-ranking and golden-ratings adapters. No network and no model. The
 * adapters are tested on small stub wires built here (the worktree has no public/); the runs on the
 * real wire are separate steps (ranking/report.mjs, ratings/report.mjs). Anything that writes uses
 * a temp copy of evals/golden (CARTA_GOLDEN_DIR) or a temp results folder.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateResult } from '../scripts/eval/lib/results.mjs';
import { loadSurface, readJson } from '../scripts/eval/golden/lib/rows.mjs';
import { checkPin } from '../scripts/eval/golden/lib/split.mjs';
import { applySheet, makeSheet, parseCsv } from '../scripts/eval/golden/lib/sheet.mjs';
import { validateGolden, writeGoldenResult } from '../scripts/eval/golden/lib/golden-results.mjs';
import { checkSurface } from '../scripts/eval/golden/cli.mjs';
import { UNREAD } from '../scripts/eval/golden/ask/claims-correct.mjs';
import { KINDS, PERSONA_KIND, UNREAD_WIDE, build as buildRanking, heldoutPersonas } from '../scripts/eval/golden/ranking/build.mjs';
import { makeRankingSheet, sheetPersonas } from '../scripts/eval/golden/ranking/sheet.mjs';
import { makeRatingsSheet } from '../scripts/eval/golden/ratings/sheet.mjs';
import { UNREAD_WIDE as UNREAD_WIDE_PAIRS, build as buildRatings } from '../scripts/eval/golden/ratings/build.mjs';
import { BUCKETS, K, categoryOf, dcg, idcg, ndcg, reliability, run as runRanking, scoreAll, scorePersona } from '../scripts/eval/golden/adapters/golden-ranking.mjs';
import { ratedOf, run as runRatings, scorePair, summarize } from '../scripts/eval/golden/adapters/golden-ratings.mjs';
import { errorsMarkdown as ratingsErrors, readmeMarkdown as ratingsReadme } from '../scripts/eval/golden/ratings/report.mjs';
import { errorsMarkdown as rankingErrors, readmeMarkdown as rankingReadme } from '../scripts/eval/golden/ranking/report.mjs';
import { EVALS, GOLDEN_EVALS } from '../scripts/eval/run.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(here, '..', '..');
const GOLDEN = join(REPO, 'evals', 'golden');

const temps = [];
const tempDir = (name) => { const d = mkdtempSync(join(tmpdir(), name)); temps.push(d); return d; };
function tempGolden() { const d = tempDir('golden-ranking-'); cpSync(GOLDEN, d, { recursive: true }); return d; }
test.after(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });

const rk = loadSurface('ranking', GOLDEN);
const rkRows = [...rk.set.rows, ...rk.heldout.rows];
const rt = loadSurface('ratings', GOLDEN);
const rtRows = [...rt.set.rows, ...rt.heldout.rows];
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

/* ---- the ranking set ---- */

test('the ranking set validates with zero errors, 12 personas, about 30 graded places each', () => {
  const r = checkSurface('ranking', GOLDEN);
  assert.deepEqual(r.errors, []);
  assert.equal(r.counts.rows, rkRows.length);
  assert.equal(r.counts.stale, 0, 'every row carries the current guide sha');
  const by = new Map();
  for (const x of rkRows) by.set(x.input.persona, (by.get(x.input.persona) || 0) + 1);
  assert.equal(by.size, 12);
  for (const n of by.values()) assert.ok(n >= 28 && n <= 33, `${n} graded places`);
  assert.equal(new Set(rkRows.map((x) => x.id)).size, rkRows.length);
  for (const x of rkRows) {
    assert.ok([0, 1, 2, 3].includes(x.expect.grade));
    assert.equal(x.provenance, 'drafted');
    assert.equal(x.label, 'draft');
    assert.ok(['pool', 'outside'].includes(x.slice.from));
  }
  assert.ok(rkRows.some((x) => x.slice.from === 'outside') && rkRows.some((x) => x.slice.from === 'pool'));
  const personasJson = readJson(join(here, 'personas_v5.json')).personas;
  assert.deepEqual([...by.keys()].sort(), personasJson.map((p) => p.id).sort(), 'the 12 personas of personas_v5.json');
});

test('3 whole personas are held out, one per kind, by the frame hash; the pin holds', () => {
  const held = [...new Set(rk.heldout.rows.map((x) => x.input.persona))];
  assert.equal(held.length, 3);
  assert.deepEqual(new Set(held.map((p) => PERSONA_KIND[p])), new Set(KINDS), 'one beach, one outdoor, one city');
  assert.ok(rk.set.rows.every((x) => !held.includes(x.input.persona)), 'no held-out persona is half in the dev set');
  for (const p of held) assert.equal(rkRows.filter((x) => x.input.persona === p).length, rk.heldout.rows.filter((x) => x.input.persona === p).length, 'a held-out persona is held out whole');
  assert.deepEqual(held.sort(), heldoutPersonas(Object.keys(PERSONA_KIND)).sort());
  assert.equal(checkPin('ranking', GOLDEN), null);
  assert.equal(checkPin('ratings', GOLDEN), null);
});

test('unread evidence is never normal confidence; unverified and unfound grades are low; FCO is noted', () => {
  for (const x of rkRows) {
    if (UNREAD_WIDE.test(`${x.evidence} ${x.notes || ''}`)) assert.equal(x.confidence, 'low', x.id);
    if (UNREAD_WIDE.test(x.evidence)) assert.match(x.evidence, /^\[Not read from the page/, x.id);
    assert.doesNotMatch(x.source_url, /viantra|carta/i);
  }
  const low = rkRows.filter((x) => x.confidence === 'low').length;
  assert.ok(low > rkRows.length / 2, 'most grades are unverified drafts and say so');
  // blocked or summarised pages the shared UNREAD misses (plural, 'returned 403', 'not verified')
  for (const id of ['rank-cyclist-pmi', 'rank-cyclist-gem-loire-valley', 'rank-island-hopper-gem-hvar']) assert.equal(rkRows.find((x) => x.id === id).confidence, 'low', id);
  assert.ok(!UNREAD.test('Search summaries: x') && UNREAD_WIDE.test('Search summaries: x'), 'the shared UNREAD is not widened');
  const fco = rkRows.filter((x) => x.input.place_id === 'FCO');
  assert.ok(fco.length > 0);
  for (const x of fco) assert.match(x.notes, /FCO.*graded as the city of Rome/);
});

test('the ranking builder is re-runnable, keeps the pin and never overwrites a row the owner verified', () => {
  const d = tempGolden();
  const first = buildRanking({ dir: d });
  assert.equal(first.pin.bumped, false, 'the same rows give the same held-out set: no version bump');
  assert.deepEqual(first.check.errors, []);
  const s = loadSurface('ranking', d);
  const row = s.set.rows[0];
  row.label = 'verified'; row.verified_by = 'owner'; row.verified_on = '2026-12-07'; row.expect.grade = 3 - row.expect.grade;
  writeFileSync(s.setPath, `${JSON.stringify(s.set, null, 2)}\n`);
  const again = buildRanking({ dir: d });
  assert.equal(again.locked, 1);
  assert.equal(loadSurface('ranking', d).set.rows.find((x) => x.id === row.id).expect.grade, row.expect.grade);
  assert.equal(checkPin('ranking', d), null);
});

/* ---- nDCG ---- */

test('nDCG: a perfect order is 1, a reversed order is lower, the ideal uses every graded place', () => {
  const grades = new Map([['a', 3], ['b', 2], ['c', 1], ['d', 0]]);
  const perfect = scorePersona(['a', 'b', 'c', 'd'], grades);
  near(perfect.ndcg, 1);
  near(perfect.ndcg_condensed, 1);
  const rev = scorePersona(['d', 'c', 'b', 'a'], grades);
  assert.ok(rev.ndcg < 0.7 && rev.ndcg > 0);
  // by hand: gains 7, 3, 1, 0 over log2(2), log2(3), log2(4), log2(5)
  near(idcg([3, 2, 1, 0]), 7 + 3 / Math.log2(3) + 1 / 2);
  near(dcg([0, 1, 2, 3]), 0 + 1 / Math.log2(3) + 3 / 2 + 7 / Math.log2(5));
  // a place the app never lists lowers the ceiling it is measured against
  const missing = scorePersona(['b', 'c', 'd'], grades);
  assert.ok(missing.ndcg < 1);
  assert.equal(ndcg([3, 3], [0, 0]), null, 'nothing above grade 0 to find: no nDCG');
});

test('nDCG: unjudged places are 0 in the strict number and skipped in the condensed one', () => {
  const grades = new Map([['a', 3], ['b', 2]]);
  const s = scorePersona(['x', 'a', 'y', 'b'], grades);
  assert.deepEqual(s.unjudged, ['x', 'y']);
  near(s.ndcg, (7 / Math.log2(3) + 3 / Math.log2(5)) / (7 + 3 / Math.log2(3)));
  near(s.ndcg_condensed, 1, 1e-9);
  assert.ok(s.ndcg_condensed > s.ndcg);
  near(s.p_at_k, 2 / K);
  assert.equal(scorePersona(['a', 'b'], grades).unjudged.length, 0);
});

test('scoreAll reads the order from the destinations: gateways and unrated places are left out like the app does', () => {
  const rows = [
    { input: { persona: 'p', month: 5, taste: {}, place_id: 'A', city: 'A' }, expect: { grade: 3 }, slice: { kind: 'city', from: 'pool' }, split: 'dev', confidence: 'normal' },
    { input: { persona: 'p', month: 5, taste: {}, place_id: 'B', city: 'B' }, expect: { grade: 2 }, slice: { kind: 'city', from: 'pool' }, split: 'dev', confidence: 'normal' },
    { input: { persona: 'p', month: 5, taste: {}, place_id: 'C', city: 'C' }, expect: { grade: 0 }, slice: { kind: 'city', from: 'outside' }, split: 'dev', confidence: 'low' },
  ];
  const dest = { A: { city: 'A', rating: { score: 9 } }, B: { city: 'B', rating: { score: 8 } }, C: { city: 'C', rating: { score: 7 } }, G: { city: 'G', gateway_of: 'A', rating: { score: 10 } }, U: { city: 'U' } };
  const [r] = scoreAll(rows, dest);
  assert.deepEqual(r.top.map((t) => t.id), ['A', 'B', 'C']);
  near(r.ndcg, 1);
  const worse = scoreAll(rows, { ...dest, C: { city: 'C', rating: { score: 9.5 } } })[0];
  assert.deepEqual(worse.top.map((t) => t.id), ['C', 'A', 'B']);
  assert.ok(worse.ndcg < 1);
  assert.equal(categoryOf({ kind: 'weak', grade: 0, cls: 'metro' }), 'grade 0 place in the top 10, metro or airport entry');
});

/* ---- calibration ---- */

test('ECE on a toy table: the n-weighted mean gap, and the buckets are the audit\'s four', () => {
  assert.deepEqual(BUCKETS.map((b) => b.key), ['0-49', '50-69', '70-84', '85-100']);
  const pts = [
    ...Array.from({ length: 4 }, (_, i) => ({ pct: 90, grade: i < 2 ? 3 : 0 })), // 4 places, mean 90, observed 0.5, gap -0.4
    ...Array.from({ length: 4 }, () => ({ pct: 40, grade: 2 })),                  // 4 places, mean 40, observed 1.0, gap +0.6
    { pct: 60, grade: 1 }, { pct: 80, grade: 2 },
  ];
  const t = reliability(pts);
  assert.equal(t.n, 10);
  const row = (k) => t.rows.find((r) => r.bucket === k);
  assert.equal(row('85-100').n, 4); near(row('85-100').gap, -0.4);
  assert.equal(row('0-49').n, 4); near(row('0-49').gap, 0.6);
  near(row('50-69').gap, -0.6);
  near(row('70-84').gap, 0.2);
  near(t.ece, (4 * 0.4 + 4 * 0.6 + 0.6 + 0.2) / 10, 1e-4);
  assert.equal(reliability([{ pct: 100, grade: 3 }, { pct: 0, grade: 0 }]).ece, 0, 'a perfectly calibrated toy table has ECE 0');
  assert.equal(reliability([]).ece, null);
});

/* ---- the ranking adapter on a stub wire ---- */

function stubWire(rows, scoreOf) {
  const dest = {};
  for (const x of rows) dest[x.input.place_id] ??= { city: x.input.city, rating: { score: scoreOf(x) } };
  return dest;
}

test('the ranking adapter result is valid, never gated, and counts unjudged places', async () => {
  // every place scored by its first grade, so the order is a known one
  const first = new Map();
  for (const x of rkRows) if (!first.has(x.input.place_id)) first.set(x.input.place_id, x.expect.grade);
  const dest = stubWire(rkRows, (x) => 5 + first.get(x.input.place_id));
  // a place nobody graded, scored above all of them, is unjudged in every top 10
  dest.UNGRADED = { city: 'Nowhere', rating: { score: 9.9 } };
  const r = await runRanking({ destinations: dest, wire: { asof: 'stub', generated_at: 'stub', schema_version: 20 } });
  assert.deepEqual([...validateResult(r), ...validateGolden(r)], []);
  assert.equal(r.gated, false);
  assert.equal(r.kind, 'retrieval');
  assert.equal(r.golden.n.scored, 9, 'one score per dev persona');
  const k = r.golden.ranking;
  // the stub holds the union of every persona's places, so a persona also sees other personas' places as unjudged
  assert.ok(k.dev.unjudged >= 9 && k.heldout.unjudged >= 3);
  for (const t of k.top10) assert.deepEqual([t.top[0].id, t.top[0].grade], ['UNGRADED', null], t.persona);
  assert.ok(k.dev.ndcg_condensed > k.dev.ndcg, 'the condensed number skips the unjudged place');
  assert.equal(k.personas.length, 12);
  assert.equal(k.gated, false);
  assert.equal(k.proposed_gate.mean_ndcg_min, 0.6);
  assert.ok(r.metrics['unjudged_by_persona.cyclist'] >= 1);
  assert.equal(k.calibration.pool_places.rows.length, 4);
  assert.equal(k.calibration.without_percent.length, rkRows.length, 'no taste on the stub: no percent, never a made-up one');
  assert.ok(r.golden.failures.some((f) => f.category === 'unjudged top-10 place'));
  const out = tempDir('golden-ranking-out-');
  const w = writeGoldenResult(r, out);
  assert.ok(existsSync(w.file) && existsSync(w.errors));
  const copy = JSON.parse(readFileSync(w.file, 'utf8'));
  assert.deepEqual([...validateResult(copy), ...validateGolden(copy)], []);
  assert.match(rankingErrors(r), /grade-3 place not in the top 10|place in the top 10|unjudged/);
  const md = rankingReadme(r);
  assert.match(md, /Findings for the owner/);
  assert.match(md, /no number is typed by hand/);
});

test('golden-ranking and golden-ratings are registered next to the other golden evals, never in EVALS', () => {
  for (const n of ['golden-ranking', 'golden-ratings']) { assert.ok(GOLDEN_EVALS.includes(n)); assert.ok(!EVALS.includes(n)); }
  const src = readFileSync(join(here, '..', 'scripts', 'eval', 'run.mjs'), 'utf8');
  assert.match(src, /'golden-ranking': 'retrieval'/);
  assert.match(src, /'golden-ratings': 'classification'/);
});

/* ---- the ratings set ---- */

test('the ratings set validates; every pair is new, sourced, and none repeats or reverses another', () => {
  const r = checkSurface('ratings', GOLDEN);
  assert.deepEqual(r.errors, []);
  assert.equal(rtRows.length, 87, '48 confirmed and 39 weak pairs kept');
  const old = new Set(readJson(join(REPO, 'tests', 'golden_ratings.json')).pairs.map((p) => `${p.winner}>${p.loser}`));
  const seen = new Set();
  for (const x of rtRows) {
    const { winner, loser } = x.input;
    assert.ok(!old.has(`${winner}>${loser}`) && !old.has(`${loser}>${winner}`), `${x.id} is in the old set`);
    assert.ok(!seen.has(`${loser}>${winner}`), `${x.id} reverses another pair`);
    seen.add(`${winner}>${loser}`);
    assert.notEqual(winner, loser);
    assert.deepEqual(x.expect, { order: 'winner>loser' });
    assert.ok(x.source_url && x.evidence);
    assert.equal(x.provenance, 'drafted');
    if (UNREAD_WIDE_PAIRS.test(x.evidence)) assert.equal(x.confidence, 'low');
  }
  const weak = rtRows.filter((x) => /^weak:/.test(x.notes || ''));
  assert.equal(weak.length, 39);
  for (const x of weak) { assert.equal(x.confidence, 'low'); assert.equal(x.relevance, 'hard'); }
  const dropped = readJson(join(GOLDEN, 'ratings', 'source', 'dropped.json'));
  assert.equal(dropped.length, 6);
  for (const d of dropped) assert.ok(!rtRows.some((x) => x.input.winner === d.winner && x.input.loser === d.loser));
});

test('the ratings held-out split is about 20 percent, stratified by kind, and the pin holds; the builder keeps it', () => {
  const share = rt.heldout.rows.length / rtRows.length;
  assert.ok(share > 0.17 && share < 0.25, `${share}`);
  for (const k of new Set(rtRows.map((x) => x.slice.kind))) assert.ok(rt.heldout.rows.some((x) => x.slice.kind === k), `${k} has held-out pairs`);
  const d = tempGolden();
  const b = buildRatings({ dir: d });
  assert.equal(b.pin.bumped, false);
  assert.equal(b.rows, 87);
  assert.equal(checkPin('ratings', d), null);
});

/* ---- the ratings adapter on a stub wire ---- */

test('a pair is right only when the winner is strictly above the loser: ties fail, a gateway is rated as its city', () => {
  const dest = { W: { rating: { score: 8 } }, L: { rating: { score: 7 } }, T1: { rating: { score: 6 } }, T2: { rating: { score: 6 } }, GW: { gateway_of: 'W' }, N: {} };
  assert.equal(scorePair(dest, 'W', 'L').ok, true);
  assert.equal(scorePair(dest, 'L', 'W').outcome, 'reversed');
  assert.equal(scorePair(dest, 'T1', 'T2').outcome, 'tie');
  assert.equal(scorePair(dest, 'T1', 'T2').ok, false);
  assert.equal(scorePair(dest, 'GW', 'L').ok, true, 'the gateway W is rated as W');
  assert.equal(scorePair(dest, 'N', 'L').outcome, 'missing');
  assert.equal(scorePair(dest, 'ZZ', 'L').outcome, 'missing');
  assert.equal(ratedOf(dest, 'GW'), dest.W);
  const s = summarize([scorePair(dest, 'W', 'L'), scorePair(dest, 'T1', 'T2'), scorePair(dest, 'N', 'L')]);
  assert.deepEqual([s.n, s.scored, s.missing, s.right, s.ties, s.accuracy], [3, 2, 1, 1, 1, 0.5]);
});

test('the ratings adapter gives the known accuracy on a stub wire, reports the old set apart and validates', async () => {
  const dest = {};
  for (const x of rtRows) { dest[x.input.winner] ??= { rating: { score: 8 } }; dest[x.input.loser] ??= { rating: { score: 6 } }; }
  // make one dev pair a tie and one held-out pair reversed
  const devPair = rt.set.rows[0].input;
  const heldPair = rt.heldout.rows[0].input;
  dest[devPair.winner] = { rating: { score: 5 } }; dest[devPair.loser] = { rating: { score: 5 } };
  dest[heldPair.winner] = { rating: { score: 1 } };
  const oldPath = join(tempDir('golden-old-'), 'old.json');
  writeFileSync(oldPath, JSON.stringify({ pairs: [{ winner: 'W', loser: 'L' }, { winner: 'L', loser: 'W' }] }));
  const r = await runRatings({ destinations: { ...dest, W: { rating: { score: 2 } }, L: { rating: { score: 1 } } }, oldPairs: oldPath, wire: { asof: 'stub', generated_at: 'stub', schema_version: 20 } });
  assert.deepEqual([...validateResult(r), ...validateGolden(r)], []);
  assert.equal(r.kind, 'classification');
  assert.equal(r.gated, false);
  const k = r.golden.ratings;
  assert.ok(k.dev.overall.ties >= 1);
  assert.ok(k.dev.overall.accuracy < 1 && k.dev.overall.accuracy > 0.5);
  assert.equal(k.old_unsourced.n, 2);
  assert.equal(k.old_unsourced.accuracy, 0.5);
  assert.match(k.old_unsourced.label, /old unsourced/);
  assert.ok(Object.keys(k.dev.by_kind).length >= 2 && k.dev.by_confidence.low && k.dev.by_confidence.normal);
  assert.equal(k.proposed_gate.accuracy_min, 0.95);
  assert.ok(k.failing.some((f) => f.outcome === 'tie'));
  assert.ok(k.failing.some((f) => f.outcome === 'reversed'));
  const out = tempDir('golden-ratings-out-');
  const w = writeGoldenResult(r, out);
  assert.ok(existsSync(w.file));
  assert.match(ratingsErrors(r), /old unsourced set/);
  const md = ratingsReadme(r, [{ winner: 'A', loser: 'B', winner_name: 'A', loser_name: 'B', reason: 'no source' }]);
  assert.match(md, /Dropped pairs/);
  assert.match(md, /Old unsourced set/);
});

/* ---- the owner sheets ---- */

test('the ranking sheet is blind: 4 dev personas of different kinds, about 40 rows, no grade and no held-out persona', () => {
  const made = makeRankingSheet({ dir: GOLDEN, date: '2026-12-06' });
  assert.equal(made.rows.length, 40);
  assert.equal(made.personas.length, 4);
  const held = new Set(rk.heldout.rows.map((x) => x.input.persona));
  for (const p of made.personas) assert.ok(!held.has(p));
  assert.ok(new Set(made.personas.map((p) => PERSONA_KIND[p])).size >= 3, 'different kinds');
  assert.deepEqual(sheetPersonas(['cyclist', 'foodie', 'beach-family', 'friends-out', 'skier']), sheetPersonas(['cyclist', 'foodie', 'beach-family', 'friends-out', 'skier']));
  const table = parseCsv(made.csv);
  assert.deepEqual(table[0], ['code', 'question_or_input', 'source_url', 'owner_label', 'verdict', 'note']);
  assert.equal(table.length, 42, 'header, note line and 40 rows');
  for (const row of table.slice(2)) {
    assert.equal(row[3], '');
    assert.doesNotMatch(row[1], /\bgrade\b|expect/i);
    assert.doesNotMatch(row[1], /place_id/);
  }
  assert.ok(Object.values(made.key.codes).every((id) => rk.set.rows.some((x) => x.id === id)));
  assert.equal(made.key.mode, 'blind');
  assert.ok(made.csv.split('\r\n')[0].includes(';'), 'semicolon separated');
});

test('the committed ranking and ratings sheets exist next to their keys, the ratings sheet has 30 pairs', () => {
  const rkCsv = join(GOLDEN, 'ranking', 'sheets', '2026-12-06-blind.csv');
  const rtCsv = join(GOLDEN, 'ratings', 'sheets', '2026-12-06-verify.csv');
  for (const p of [rkCsv, rtCsv, rkCsv.replace(/\.csv$/, '.key.json'), rtCsv.replace(/\.csv$/, '.key.json')]) assert.ok(existsSync(p), p);
  assert.equal(parseCsv(readFileSync(rkCsv, 'utf8')).length, 42);
  const t = parseCsv(readFileSync(rtCsv, 'utf8'));
  assert.equal(t.length, 32);
  const key = readJson(rtCsv.replace(/\.csv$/, '.key.json'));
  const low = Object.values(key.codes).filter((id) => rt.set.rows.find((x) => x.id === id).confidence === 'low').length;
  assert.ok(low >= 15, `at least half of the 30 pairs are weak or low confidence (${low})`);
  const ratingsMade = makeRatingsSheet({ dir: GOLDEN, date: '2026-12-06' });
  assert.equal(ratingsMade.rows.filter((x) => /^weak:/.test(x.notes || '')).length, 15, 'half of the 30 pairs are weak');
  assert.ok(Object.values(key.codes).includes('pair-gem-lucerne-brn'), 'the pair whose own evidence favours Bern is on the sheet');
  assert.match(t.map((r) => r[4]).join(' '), /own evidence favours Bern/);
  assert.ok(!parseCsv(readFileSync(rkCsv, 'utf8')).slice(2).some((r) => r[2]), 'the blind ranking sheet shows no guide url');
  assert.ok(Object.values(readJson(rkCsv.replace(/\.csv$/, '.key.json')).codes).every((id) => rkRows.some((x) => x.id === id)));
});

test('a filled ranking sheet applies: the owner grade agrees or disagrees with the draft, held-out is untouched', () => {
  const d = tempGolden();
  const made = makeRankingSheet({ dir: d, date: '2026-12-06' });
  const rows = parseCsv(made.csv);
  const gradeOf = new Map(rkRows.map((x) => [x.id, x.expect.grade]));
  const filled = rows.map((r, i) => {
    if (i < 2) return r;
    const g = gradeOf.get(made.key.codes[r[0]]);
    const copy = r.slice();
    copy[3] = String(i % 5 === 0 ? (g + 1) % 4 : g);
    copy[4] = 'Right';
    return copy;
  });
  const csv = filled.map((r) => r.map((c) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(';')).join('\r\n');
  const before = readFileSync(join(d, 'ranking', 'heldout.json'), 'utf8');
  const s = applySheet('ranking', { csvText: csv, key: made.key, dir: d, date: '2026-12-07' });
  assert.equal(s.right + s.wrong, 40);
  assert.ok(s.right > 0 && s.wrong > 0);
  assert.equal(readFileSync(join(d, 'ranking', 'heldout.json'), 'utf8'), before, 'no held-out row was on the sheet');
  assert.equal(s.agreement.status, 'ok');
});

test('the ratings verify sheet of 30 pairs applies: Right verifies, a correction is stored', () => {
  const d = tempGolden();
  const made = makeSheet('ratings', { n: 30, mode: 'verify', date: '2026-12-06', dir: d });
  assert.equal(made.rows.length, 30);
  assert.ok(made.rows.filter((x) => x.confidence === 'low').length >= 15);
  const table = parseCsv(made.csv);
  const filled = table.map((r, i) => (i < 2 ? r : Object.assign(r.slice(), { 5: 'Right' })));
  filled[2][5] = 'Wrong'; filled[2][6] = 'tie';
  const csv = filled.map((r) => r.map((c) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(';')).join('\r\n');
  const s = applySheet('ratings', { csvText: csv, key: made.key, dir: d, date: '2026-12-07' });
  assert.equal(s.right, 29);
  assert.equal(s.wrong, 1);
  const wrongId = made.key.codes[table[2][0]];
  const all = [...loadSurface('ratings', d).set.rows, ...loadSurface('ratings', d).heldout.rows];
  assert.equal(all.find((x) => x.id === wrongId).owner.values['expect.order'], 'tie');
  assert.equal(all.filter((x) => x.label === 'verified').length, 29);
});

/* ---- the committed results and docs ---- */

test('the committed result files, if present, are the ones the code writes', () => {
  for (const name of ['golden-ranking', 'golden-ratings']) {
    const f = join(REPO, 'data', 'reports', 'evals', 'latest', `${name}.json`);
    if (!existsSync(f)) continue;
    const r = JSON.parse(readFileSync(f, 'utf8'));
    assert.deepEqual([...validateResult(r), ...validateGolden(r)], [], name);
    assert.equal(r.gated, false);
    assert.equal(r.golden.real_share, 0, 'every row is a drafted label, none is real');
  }
});

test('the READMEs are generated: they carry the run\'s numbers, a findings section, and the dropped pairs', () => {
  const rank = readFileSync(join(GOLDEN, 'ranking', 'README.md'), 'utf8');
  assert.match(rank, /no number is typed by hand/);
  assert.match(rank, /## Findings for the owner/);
  assert.match(rank, /## Match percent: reliability/);
  assert.match(rank, /\| 85-100 \|/);
  assert.match(rank, /ECE/);
  const rate = readFileSync(join(GOLDEN, 'ratings', 'README.md'), 'utf8');
  assert.match(rate, /## Dropped pairs/);
  assert.match(rate, /Old unsourced set/);
  const f = join(REPO, 'data', 'reports', 'evals', 'latest', 'golden-ratings.json');
  if (existsSync(f)) {
    const r = JSON.parse(readFileSync(f, 'utf8'));
    assert.ok(rate.includes(`${(r.golden.ratings.dev.overall.accuracy * 100).toFixed(1)}%`), 'the README shows the run\'s dev accuracy');
  }
});

test('the guides carry the grade scale, the FCO note, the pair rule and the unverifiable rule', () => {
  const g1 = readFileSync(join(GOLDEN, 'ranking', 'GUIDE.md'), 'utf8');
  for (const needle of ['## The grade scale', '## The FCO note', 'Worked examples', '## Mark unverifiable when', 'nDCG@10', 'ECE']) assert.ok(g1.includes(needle), needle);
  const g2 = readFileSync(join(GOLDEN, 'ratings', 'GUIDE.md'), 'utf8');
  for (const needle of ['## The pair rule', 'strictly greater', 'A tie fails', 'Worked examples', '## Mark unverifiable when', 'weak']) assert.ok(g2.includes(needle), needle);
  const owner = readFileSync(join(REPO, 'docs', 'owner', 'golden-labels.md'), 'utf8');
  assert.match(owner, /\| 7 \| ranking \| `ranking` \| 40 \| 20 \|[^\n]*\| ready \|/);
  assert.match(owner, /\| 8 \| ratings \| `ratings` \| 30 \| 25 \|[^\n]*\| ready \|/);
});

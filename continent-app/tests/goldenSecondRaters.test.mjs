/*
 * Wave 7: the second raters from the browser lane. Gemini web's Ask second draft and its ranking
 * grades are a comparison only: they feed a report, a sheet order and a stand-in kappa, and never
 * a set row. No network, no model; nothing here writes to the committed folders (the report runs
 * on a temp copy of evals/golden).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cohenKappa } from '../scripts/eval/lib/kappa.mjs';
import { loadSurface, readJson } from '../scripts/eval/golden/lib/rows.mjs';
import { checkPin } from '../scripts/eval/golden/lib/split.mjs';
import { makeSheet, parseCsv } from '../scripts/eval/golden/lib/sheet.mjs';
import { NOT_COMPARABLE, SEED, SHEET_DATE, classify, main as secondPass, markdown, preferIds, sheetIds } from '../scripts/eval/golden/ask/second-pass.mjs';
import { agreementOf, resolvePairs, thirdRater } from '../scripts/eval/golden/ranking/third-rater.mjs';
import { readmeMarkdown as rankingReadme } from '../scripts/eval/golden/ranking/report.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const GOLDEN = join(resolve(here, '..', '..'), 'evals', 'golden');
const ask = loadSurface('ask', GOLDEN);
const rowsById = new Map([...ask.set.rows, ...ask.heldout.rows].map((r) => [r.id, r]));
const gemini = readJson(join(GOLDEN, 'ask', 'source', 'gemini-ask.json'));
const second = readJson(join(GOLDEN, 'ask', 'source', 'second-pass.json'));
const classified = classify(second, rowsById);
const grades = readJson(join(GOLDEN, 'ranking', 'source', 'gemini-grades.json'));

const temps = [];
test.after(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });

test('the copied sources say comparison only and keep their meta', () => {
  assert.equal(gemini.meta.use, 'comparison only');
  assert.equal(second.meta.use, 'comparison only');
  assert.equal(gemini.meta.date, '2026-12-06');
  assert.equal(Object.keys(gemini.answers).length, 80);
  assert.equal(second.rows.length, 80);
  assert.match(grades.meta.use, /never a label/);
  assert.equal(Object.keys(grades.grades).length, 40);
});

test('Gemini text never appears in a set row', () => {
  const texts = [
    ...Object.values(gemini.answers).flatMap((a) => [a.answer, ...(a.sources || []).map((s) => (typeof s === 'string' ? s : s?.url))]),
    ...Object.values(grades.grades).map((g) => g.reason),
  ].filter((t) => typeof t === 'string' && t.length >= 25);
  assert.ok(texts.length >= 100);
  const files = ['ask/set.json', 'ask/heldout.json', 'ranking/set.json', 'ranking/heldout.json'].map((f) => readFileSync(join(GOLDEN, f), 'utf8'));
  for (const t of texts) {
    const probe = JSON.stringify(t).slice(1, -1);
    for (const f of files) assert.ok(!f.includes(probe), `Gemini text found in a set file: ${t.slice(0, 60)}`);
  }
  // The set and its pin are the ones committed before this wave: no row was touched.
  assert.equal(checkPin('ask', GOLDEN), null);
  assert.equal(checkPin('ranking', GOLDEN), null);
});

test('the five follow-up artefacts are not comparable, never disagree', () => {
  for (const n of ['019', '020', '021', '023', '024']) {
    const c = classified.find((x) => x.id === `aq-follow-up-${n}`);
    assert.equal(c.received, 'disagree');
    assert.equal(c.verdict, NOT_COMPARABLE);
  }
  const count = (v) => classified.filter((c) => c.verdict === v).length;
  assert.equal(count(NOT_COMPARABLE), 5);
  assert.equal(count('disagree'), 1, 'the one real disagreement stays');
  assert.equal(count('agree') + count('partial') + count('disagree') + count(NOT_COMPARABLE), 80);
  assert.ok(!preferIds(classified).has('aq-follow-up-019'), 'a not-comparable row is not put first on the sheet');
});

test('the AI-11 sheet: 50 dev rows, no leak, partial or disagree rows first', () => {
  const { csv, ids } = sheetIds(GOLDEN);
  assert.ok(csv.endsWith('2026-12-06-ai11-blind.csv'), 'same file name');
  assert.equal(ids.length, 50);
  assert.equal(new Set(ids).size, 50);
  const dev = new Set(ask.set.rows.map((r) => r.id));
  assert.ok(ids.every((id) => dev.has(id)), 'every sheet row is a dev row');
  const prefer = preferIds(classified);
  const available = [...prefer].filter((id) => dev.has(id)).length;
  const onSheet = ids.filter((id) => prefer.has(id)).length;
  assert.ok(onSheet >= Math.min(25, available), `${onSheet} partial or disagree rows on the sheet`);
  const text = readFileSync(csv, 'utf8');
  const table = parseCsv(text);
  assert.deepEqual(table[0], ['code', 'question_or_input', 'source_url', 'owner_label', 'verdict', 'note']);
  for (const a of Object.values(gemini.answers)) assert.ok(!text.includes(a.answer.slice(0, 60)), 'Gemini answer on the sheet');
  for (const id of ids) {
    const r = rowsById.get(id);
    assert.ok(!text.includes(r.expect.answer), `${id}: drafted answer shown`);
  }
  assert.ok(!/second pass|gemini|agree|partial/i.test(text), 'the sheet does not say which rows disagree');
});

test('the sheet draw: prefer only orders the unsure half; without it the draw is the old one', () => {
  const opts = { n: 50, mode: 'blind', seed: SEED, date: SHEET_DATE, dir: GOLDEN };
  const withPrefer = makeSheet('ask', { ...opts, prefer: preferIds(classified) });
  assert.deepEqual(Object.values(withPrefer.key.codes), sheetIds(GOLDEN).ids, 'the committed sheet is what the script draws');
  const plain = makeSheet('ask', opts);
  const low = (r) => r.confidence === 'low' || r.disagrees_with_app === true;
  assert.equal(plain.rows.length, 50);
  assert.equal(withPrefer.rows.length, 50);
  assert.ok(withPrefer.rows.filter((r) => preferIds(classified).has(r.id)).length >= plain.rows.filter((r) => preferIds(classified).has(r.id)).length);
  assert.ok(withPrefer.rows.filter(low).length >= 25);
});

test('second-pass.md is generated from the sources and matches the committed file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'golden-w7-'));
  temps.push(dir);
  cpSync(GOLDEN, dir, { recursive: true });
  const out = secondPass(['--no-sheet'], dir);
  assert.equal(out.classified.length, 80);
  const committed = readFileSync(join(GOLDEN, 'ask', 'second-pass.md'), 'utf8');
  assert.equal(readFileSync(join(dir, 'ask', 'second-pass.md'), 'utf8'), committed);
  assert.equal(markdown(classified, gemini, second, sheetIds(GOLDEN)), committed);
  assert.match(committed, /\| not comparable \| 5 \|/);
  assert.match(committed, /Gemini was not given the follow-up's previous place/);
});

test('third rater: kappa equals cohenKappa on the resolved pairs, and it changes no grade', () => {
  const rk = loadSurface('ranking', GOLDEN);
  const byId = new Map(rk.set.rows.map((r) => [r.id, r]));
  const key = readJson(join(GOLDEN, 'ranking', 'sheets', '2026-12-06-blind.key.json'));
  const pairs = resolvePairs(grades, key, byId);
  assert.equal(pairs.length, 40);
  const expected = cohenKappa(pairs.map((p) => [byId.get(p.id).expect.grade, grades.grades[p.code].grade]));
  const got = thirdRater(GOLDEN);
  assert.equal(got.n, 40);
  assert.equal(got.kappa, expected.kappa);
  assert.deepEqual(got.ci95, expected.ci95);
  const a = agreementOf(pairs);
  assert.equal(a.within1, pairs.filter((p) => Math.abs(p.draft - p.gemini) <= 1).length);
  assert.ok(a.exact <= a.within1 && a.within1 <= 40);
  // Every draft grade is still a draft: the third rater verified nothing.
  assert.ok(rk.set.rows.every((r) => r.label === 'draft' && r.verified_by === null));
});

test('the ranking README carries the stand-in line, generated from the run', () => {
  const readme = readFileSync(join(GOLDEN, 'ranking', 'README.md'), 'utf8');
  const got = thirdRater(GOLDEN);
  assert.match(readme, /Draft vs Gemini web, a stand-in until the owner's labels/);
  assert.ok(readme.includes(`kappa between the draft grade and Gemini's grade is ${got.kappa.toFixed(3)}`));
  assert.equal(typeof rankingReadme, 'function');
});

test('the owner doc lists every sheet in the first-sprint order with a total', () => {
  const doc = readFileSync(join(resolve(here, '..', '..'), 'docs', 'owner', 'golden-labels.md'), 'utf8');
  const rows = doc.split('\n').filter((l) => /^\| [1-8] \|/.test(l));
  assert.equal(rows.length, 8);
  const cells = rows.map((l) => l.split('|').map((c) => c.trim()));
  assert.deepEqual(cells.map((c) => c[2]), ['plan-day labels', 'any-question (AI-11)', 'parse-booking', 'Ask claims', 'text judge', 'prices', 'ranking', 'ratings']);
  assert.deepEqual(cells.map((c) => Number(c[5].match(/^\d+/)[0])), [40, 60, 60, 60, 50, 30, 20, 25]);
  // The total row has the same 7 columns as the header, so its minutes sit under Minutes.
  const total = doc.split('\n').find((l) => /^\| \| total/.test(l)).split('|').map((c) => c.trim());
  assert.equal(total.length, cells[0].length);
  assert.match(total[5], /^345 /);
  assert.match(cells[1][6], /second draft differs/);
  assert.match(cells[6][6], /stand-in/);
});

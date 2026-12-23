/*
 * The AI-12 replay (ROADMAP E1, A3): scripts/eval/planted/keep.mjs --answers runs
 * recorded written answers through the old and the new verifier, paired. The fixture
 * is hand-written in the shape ask-eval-live.mjs writes; no model is called.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MIN_ANSWERS, replayAnswers } from '../scripts/eval/planted/keep.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/askLiveAnswers.json', import.meta.url));
const KEEP = fileURLToPath(new URL('../scripts/eval/planted/keep.mjs', import.meta.url));
const live = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
/** n answers made from one recorded result, each its own question. */
const many = (row, n, lang = row.lang) => Array.from({ length: n }, (_, i) => ({ ...row, lang, q: `${row.q} ${lang} ${i}` }));

test('each recorded answer is scored once by both verifiers; failed calls, empty texts and repeats are not', () => {
  const r = replayAnswers([live()]);
  assert.deepEqual(r.rows.map((x) => [x.lang, x.before, x.after]), [['en', 1, 1], ['en', 1, 0], ['nl', 1, 1], ['en', 0, 0]]);
  assert.deepEqual(r.skipped, { failed: 1, empty: 1, repeat: 1 });
  assert.deepEqual(r.rows[1].lost, [{ text: 'Lisbon has 22° by day in June.', why: ['figure-uncited:22'] }]);
  assert.deepEqual(r.reasons, { 'figure-uncited': 1 });
  assert.equal(r.answers.ni.discordant, 0.25);
});

test('too few answers never pass, however clean they are', () => {
  const f = live();
  const r = replayAnswers([{ ...f, results: many(f.results[0], MIN_ANSWERS - 1) }]);
  assert.equal(r.answers.ni.pass, true);
  assert.equal(r.pass, false);
  assert.match(r.problems.join(), /199 answers, at least 200 needed/);
  assert.equal(replayAnswers([{ ...f, results: [] }]).pass, false);
});

test('enough clean answers pass; a loss past the margin fails; one language that only loses fails', () => {
  const f = live();
  const [clean, lossy] = f.results;
  const go = (results) => replayAnswers([{ ...f, results }]);
  assert.equal(go(many(clean, 300)).pass, true);
  assert.match(go([...many(clean, 270), ...many(lossy, 30)]).problems.join(), /lower bound/);
  const oneLang = go([...many(clean, 600), ...many(lossy, 10, 'nl')]);
  assert.equal(oneLang.answers.ni.pass, true);
  assert.deepEqual(oneLang.problems, ['nl is wholly below 0']);
});

test('two recorded files add up, and a file without packs says what to do', () => {
  const f = live();
  const [clean] = f.results;
  assert.equal(replayAnswers([{ ...f, results: many(clean, 3) }, { ...f, results: many(clean, 5) }]).rows.length, 5);
  assert.throws(() => replayAnswers([{ ...f, results: [{ ...clean, pack: undefined }] }]), /has no pack: record it again/);
  assert.throws(() => replayAnswers([{ ...f, knownPlaces: undefined }]), /knownPlaces/);
});

test('the command of docs/owner/ai.md runs and exits 1 on a run that does not pass', () => {
  const r = spawnSync(process.execPath, [KEEP, '--answers', FIXTURE], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /answers kept: before 75\.0% \(3\/4/);
  assert.match(r.stdout, /AI-12 keep share: FAIL \(4 answers, at least 200 needed/);
  assert.equal(spawnSync(process.execPath, [KEEP, '--answers'], { encoding: 'utf8' }).status, 2);
});

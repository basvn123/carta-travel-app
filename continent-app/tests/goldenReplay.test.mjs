/*
 * Gemini recordings, record and replay (golden-labels program, wave 6, audit row t1): the recorder's
 * dry run for each feature, a recording made against a fake function, the replay of the fixture
 * recording end to end, a stale recording failing, no recording being skipped, a planted fault
 * failing its gate, the plan-day rows for the check sheet. No network, no model, no key. Anything
 * that writes uses a temp folder.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateResult } from '../scripts/eval/lib/results.mjs';
import { validateGolden } from '../scripts/eval/golden/lib/golden-results.mjs';
import { checkSurface } from '../scripts/eval/golden/cli.mjs';
import { DEPENDS, FEATURES, currentPrompt, findRecording, recordingDir, registryFor } from '../scripts/eval/golden/lib/recordings.mjs';
import { buildMeta, estimateFeature, recordFeature, requestOf, selectItems } from '../scripts/eval/golden/record.mjs';
import { run } from '../scripts/eval/golden/adapters/golden-replay.mjs';
import { summaryLines, writeReplay } from '../scripts/eval/golden/replay.mjs';
import { buildFixture } from '../scripts/eval/golden/recordings-fixture.mjs';
import { addRows, planDayRows } from '../scripts/eval/golden/recording-rows.mjs';
import { readme } from '../scripts/eval/golden/recordings-readme.mjs';
import { loadCases, referencePlan } from '../scripts/eval/plan-day/plan-day-lib.mjs';
import { EVALS, GOLDEN_EVALS, runOne } from '../scripts/eval/run.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(here, '..', '..');
const GOLDEN = join(REPO, 'evals', 'golden');
const FIXTURE = join(GOLDEN, 'recordings', '_fixture');
const RECORD = join(here, '..', 'scripts', 'eval', 'golden', 'record.mjs');

const temps = [];
const tempDir = (name) => { const d = mkdtempSync(join(tmpdir(), name)); temps.push(d); return d; };
test.after(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const tempFixture = () => { const d = tempDir('golden-replay-'); cpSync(FIXTURE, d, { recursive: true }); return d; };
const readJ = (p) => JSON.parse(readFileSync(p, 'utf8'));
const first = (dir, f) => { const base = join(dir, f); const sub = join(base, readdirOne(base)); return join(sub, readdirOne(sub)); };
const readdirOne = (d) => readdirSync(d)[0];
const valid = (r) => assert.deepEqual([...validateResult(r), ...validateGolden(r)], []);

/* ---- the recorder ---- */

test('the recorder dry run builds the requests of each feature, sends nothing, writes nothing and needs no key', () => {
  for (const f of FEATURES) {
    const env = { ...process.env, CARTA_JWT: '', SUPABASE_ANON_KEY: '' };
    const r = spawnSync(process.execPath, [RECORD, f, '--dry-run', '--limit', '2'], { encoding: 'utf8', env });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
    assert.match(r.stdout, /dry run: 2 requests/);
    assert.match(r.stdout, /Nothing sent, nothing written/);
    assert.match(r.stdout, /estimate for /);
  }
});

test('the recorder refuses a hosted Supabase url without --allow-remote and a missing token', () => {
  const a = spawnSync(process.execPath, [RECORD, 'plan-day', '--url', 'https://abc.supabase.co/functions/v1/plan-day'], { encoding: 'utf8' });
  assert.equal(a.status, 2);
  assert.match(a.stderr, /refusing a hosted Supabase URL/);
  const b = spawnSync(process.execPath, [RECORD, 'plan-day'], { encoding: 'utf8', env: { ...process.env, CARTA_JWT: '' } });
  assert.equal(b.status, 2);
  const c = spawnSync(process.execPath, [RECORD, 'nope'], { encoding: 'utf8' });
  assert.equal(c.status, 2);
});

test('call counts: plan-day 20, parse-booking the golden set (all, dev, heldout), suggest-city 6; requests carry what the function reads', () => {
  assert.equal(selectItems('plan-day').length, 20);
  assert.equal(selectItems('suggest-city').length, 6);
  const all = selectItems('parse-booking', { set: 'all' }).length;
  const dev = selectItems('parse-booking', { set: 'dev' }).length;
  const held = selectItems('parse-booking', { set: 'heldout' }).length;
  assert.equal(dev + held, all);
  assert.ok(all >= 190 && all <= 220);
  assert.equal(selectItems('parse-booking', { limit: 4 }).length, 4);
  assert.throws(() => selectItems('parse-booking', { set: 'x' }));
  const b = requestOf('parse-booking', selectItems('parse-booking', { limit: 1 })[0]);
  assert.ok(b.text && b.context && b.lang);
  const s = requestOf('suggest-city', selectItems('suggest-city', { limit: 1 })[0]);
  assert.ok(s.candidates.length >= 3 && s.stay && s.lang);
  const e = estimateFeature('suggest-city', selectItems('suggest-city'));
  assert.equal(e.calls, 6);
  assert.equal(e.build_errors, 0);
  assert.ok(e.in_tokens > 500 && e.out_tokens > 50);
});

/** A fake function: answers each feature's request the way the real one answers, from the gold. */
function fakeFetch(feature, items) {
  const byKey = new Map(items.map((it) => [JSON.stringify(requestOf(feature, it)), it]));
  return async (_url, init) => {
    const it = byKey.get(init.body);
    let body;
    if (feature === 'plan-day') body = { ...referencePlan(it.c), meta: { model: 'gemini-test', cached: false } };
    else if (feature === 'parse-booking') body = { summary: 'x', bookings: it.row.expect.bookings, activities: it.row.expect.activities, meta: { model: 'gemini-test', cached: false } };
    else body = { suggestions: it.c.gold.good.slice(0, 3).map((id) => ({ id, name: '', country: '', why: 'A fit for the wish.', inCatalog: true })), meta: { model: 'gemini-test', cached: false, grounded: false } };
    return { ok: true, status: 200, json: async () => body };
  };
}

test('a recording made against a fake function replays as current and scores; the file lands where replay looks', async () => {
  const root = tempDir('golden-rec-');
  for (const f of FEATURES) {
    const items = selectItems(f, { limit: 3 });
    const recorded = await recordFeature({ feature: f, items, url: 'http://127.0.0.1:1/x', fetchImpl: fakeFetch(f, items) });
    assert.equal(Object.keys(recorded.answers).length, 3, f);
    const prompt = currentPrompt(f);
    const meta = buildMeta({ feature: f, prompt, set: 'all', limit: 3, url: 'http://127.0.0.1:1/x', provider: 'gemini', items, recorded, date: '2026-12-08' });
    assert.equal(meta.prompt_sha256, prompt.sha256);
    assert.deepEqual(meta.cases, { asked: 3, answered: 3 });
    assert.equal(meta.cost_usd, null);
    const dir = recordingDir(root, f, prompt);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, '2026-12-08.json'), JSON.stringify({ _meta: meta, answers: recorded.answers }));
  }
  const r = await run({ recordingsDir: root, allowFixture: false });
  valid(r);
  for (const f of FEATURES) { assert.equal(r.golden.replay.features[f].prompt_match, 'current', f); assert.equal(r.golden.replay.features[f].score, 1, f); }
  assert.equal(r.status, 'pass');
  assert.equal(r.gated, false, 'the score gates are not gating yet');
});

test('a failed case is recorded as failed, not as an answer', async () => {
  const items = selectItems('suggest-city', { limit: 2 });
  const f = async () => ({ ok: false, status: 503, json: async () => ({ code: 'ai_timeout' }) });
  const r = await recordFeature({ feature: 'suggest-city', items, url: 'http://x', fetchImpl: f });
  assert.deepEqual(r.answers, {});
  assert.equal(Object.keys(r.meta.failed).length, 2);
});

/* ---- replay ---- */

test('replay finds and scores the fixture recording end to end through run.mjs and the result validates', async () => {
  const r = await runOne('golden-replay', { recordingsDir: FIXTURE });
  valid(r);
  assert.equal(r.eval, 'golden-replay');
  assert.equal(r.status, 'pass');
  assert.equal(r.headline.value, 1);
  for (const f of FEATURES) {
    const x = r.golden.replay.features[f];
    assert.equal(x.recording, 'recorded');
    assert.equal(x.prompt_match, 'current');
    assert.equal(x.provider, 'fixture');
    assert.equal(x.n, 3);
    assert.equal(x.score, 1);
  }
  assert.ok(r.notes.some((n) => /FIXTURE/.test(n)));
  assert.ok(summaryLines(r).every((l) => /current/.test(l)));
});

test('the committed fixture is what the builder makes, and a fixture never counts in the real folder', async () => {
  const files = buildFixture(GOLDEN);
  for (const [rel, obj] of Object.entries(files)) assert.deepEqual(readJ(join(FIXTURE, rel)), obj, rel);
  const cur = currentPrompt('plan-day');
  assert.equal(findRecording(FIXTURE, 'plan-day', cur).status, 'missing', 'a fixture file is skipped by default');
  const r = await run();
  valid(r);
  assert.equal(r.status, 'skipped', 'no real recording exists yet');
});

test('no recording gives skipped with a note per feature, ungated', async () => {
  const empty = tempDir('golden-empty-');
  const r = await run({ recordingsDir: empty, allowFixture: false });
  valid(r);
  assert.equal(r.status, 'skipped');
  assert.equal(r.gated, false);
  assert.equal(r.headline.value, null);
  for (const f of FEATURES) { assert.equal(r.golden.replay.features[f].recording, 'missing'); assert.ok(r.notes.some((n) => n.startsWith(`${f}: no recording`))); }
});

test('a fixture with a wrong prompt sha is stale and fails, gated', async () => {
  const dir = tempFixture();
  const reg = readJ(join(dir, 'registry.json'));
  reg.prompts['plan-day'].sha256 = 'a'.repeat(64);
  writeFileSync(join(dir, 'registry.json'), JSON.stringify(reg));
  const r = await runOne('golden-replay', { recordingsDir: dir });
  valid(r);
  assert.equal(r.status, 'fail');
  assert.equal(r.gated, true);
  assert.equal(r.golden.replay.features['plan-day'].prompt_match, 'stale');
  assert.equal(r.golden.replay.features['parse-booking'].prompt_match, 'current');
  assert.ok(r.gate.failures.some((x) => x.key === 'stale.plan-day' && /record again/.test(x.why)));
  assert.equal(r.gate.ok, false);
  assert.ok(r.golden.failures.some((x) => x.category === 'stale recording'));
});

test('a version bump alone is also stale', async () => {
  const dir = tempFixture();
  const reg = readJ(join(dir, 'registry.json'));
  reg.prompts['suggest-city'].version += 1;
  writeFileSync(join(dir, 'registry.json'), JSON.stringify(reg));
  const r = await run({ recordingsDir: dir });
  assert.equal(r.golden.replay.features['suggest-city'].prompt_match, 'stale');
});

test('planted faults fail their feature gates (proposed, not gating) and are named', async () => {
  const dir = tempFixture();
  const pd = first(dir, 'plan-day');
  const a = readJ(pd);
  a.answers.pd01.stops = [{ id: 'not-in-deck', name: 'x', dwellMin: 30, inCatalog: true, why: 'An invented place stop here.' }];
  writeFileSync(pd, JSON.stringify(a));
  const sc = first(dir, 'suggest-city');
  const s = readJ(sc);
  const set = readJ(join(REPO, 'continent-app', 'scripts', 'eval', 'suggest-city', 'set.json')).cases.find((c) => c.id === 'sc01');
  s.answers.sc01 = JSON.stringify({ suggestions: set.gold.avoid.slice(0, 1).concat(set.gold.good.slice(0, 2)).map((id) => ({ id, name: '', country: '', why: 'A fit for the wish.', inCatalog: true })) });
  writeFileSync(sc, JSON.stringify(s));
  const pb = first(dir, 'parse-booking');
  const b = readJ(pb);
  const id = Object.keys(b.answers)[0];
  b.answers[id] = JSON.stringify({ summary: 'x', bookings: [], activities: [] });
  writeFileSync(pb, JSON.stringify(b));
  const r = await run({ recordingsDir: dir });
  valid(r);
  const f = r.golden.replay.features;
  assert.ok(f['plan-day'].score < 1 && !f['plan-day'].gate.ok);
  assert.ok(f['suggest-city'].metrics.avoid_in_top3 >= 1 && !f['suggest-city'].gate.ok);
  assert.ok(f['parse-booking'].score < 1 && !f['parse-booking'].gate.ok);
  assert.equal(r.status, 'fail');
  assert.equal(r.gated, false, 'score gates stay off until the owner reads the first recording');
  assert.ok(r.golden.failures.length >= 3);
});

test('writeReplay writes latest/golden-replay.json and golden-errors/replay.md only', async () => {
  const out = tempDir('golden-out-');
  const r = await run({ recordingsDir: FIXTURE });
  const w = writeReplay(r, out);
  assert.ok(existsSync(join(out, 'latest', 'golden-replay.json')));
  assert.ok(existsSync(join(out, 'golden-errors', 'replay.md')));
  assert.ok(!existsSync(join(out, 'golden-errors', 'recordings.md')));
  assert.equal(readJ(w.file).golden.errors_file, 'golden-errors/replay.md');
  assert.ok(!existsSync(join(out, 'history.jsonl')));
});

/* ---- the check sheet rows ---- */

test('plan-day recording rows are valid golden rows; a fixture recording is refused', async () => {
  const cases = loadCases().cases.slice(0, 4);
  const rec = {
    _meta: { feature: 'plan-day', provider: 'gemini', models: { 'gemini-test': 4 }, prompt_version: 2, prompt_sha256: 'b'.repeat(64) },
    answers: { ...Object.fromEntries(cases.map((c) => [c.id, referencePlan(c)])), [cases[0].id]: { summary: 'bad', stops: [] } },
  };
  const golden = tempDir('golden-rows-');
  cpSync(GOLDEN, golden, { recursive: true });
  const rows = planDayRows(rec, { dir: golden, date: '2026-12-08' });
  assert.equal(rows.length, 4);
  assert.equal(rows.find((r) => r.id.endsWith(cases[0].id)).expect.pass, 'fail');
  assert.ok(rows.find((r) => r.id.endsWith(cases[0].id)).expect.reasons.includes('invalid_id'));
  addRows(rows, golden);
  const check = checkSurface('recordings', golden);
  assert.deepEqual(check.errors, []);
  assert.equal(check.counts.rows, 4);
  assert.throws(() => planDayRows({ _meta: { feature: 'plan-day', provider: 'fixture' }, answers: {} }), /fixture/);
  assert.throws(() => planDayRows({ _meta: { feature: 'parse-booking', provider: 'gemini' }, answers: {} }), /plan-day/);
});

/* ---- wiring and docs ---- */

test('golden-replay is registered next to the golden evals and EVALS is unchanged', async () => {
  assert.ok(GOLDEN_EVALS.includes('golden-replay'));
  assert.ok(!EVALS.includes('golden-replay'));
  assert.equal(EVALS.length, 13);
  const r = await runOne('golden-replay');
  assert.equal(r.kind, 'llm-plan');
  assert.equal(r.status, 'skipped');
  assert.deepEqual(validateResult(r), []);
});

test('the README carries the generated call counts and the CI job', () => {
  const text = readFileSync(join(GOLDEN, 'recordings', 'README.md'), 'utf8');
  const fresh = readme();
  for (const f of FEATURES) {
    const line = fresh.split('\n').find((l) => l.startsWith(`| ${f} |`) && /^\| \S+ \| v\d/.test(l));
    const calls = line.split('|')[3].trim();
    assert.ok(text.split('\n').some((l) => l.startsWith(`| ${f} |`) && l.split('|')[3]?.trim() === calls), `${f} calls ${calls}`);
  }
  assert.match(text, /node scripts\/eval\/run\.mjs golden-replay --check/);
  assert.match(text, /prompts\/\*\*/);
  assert.match(text, /price not verified/);
});

test('the golden recordings set still validates with the new GUIDE', () => {
  const r = checkSurface('recordings', GOLDEN);
  assert.deepEqual(r.errors, []);
});

/* ---- the shared prompts a recording depends on ---- */

const bump = (dir, id) => {
  const reg = readJ(join(dir, 'registry.json'));
  reg.prompts[id].sha256 = 'd'.repeat(64);
  writeFileSync(join(dir, 'registry.json'), JSON.stringify(reg));
};

test('the dependency map names registry prompts and what each function really sends', () => {
  const reg = readJ(join(REPO, 'prompts', 'registry.json')).prompts;
  assert.deepEqual(DEPENDS, { 'plan-day': ['security-rules', 'travel-style'], 'parse-booking': ['security-rules'], 'suggest-city': ['security-rules'] });
  for (const d of Object.values(DEPENDS).flat()) assert.ok(reg[d], `${d} is in the registry`);
  const src = (f) => readFileSync(join(REPO, 'supabase', 'functions', f), 'utf8');
  for (const f of FEATURES) assert.match(src(`${f}/index.ts`), /systemRules\(/, `${f} sends the security rules`);
  assert.match(src('plan-day/prompt.mjs'), /aiStyleLines/);
  assert.deepEqual(Object.keys(currentPrompt('plan-day').deps), ['security-rules', 'travel-style']);
});

test('a security-rules bump makes all three features stale (through run.mjs), a travel-style bump only plan-day', async () => {
  const a = tempFixture();
  bump(a, 'security-rules');
  const r = await runOne('golden-replay', { recordingsDir: a });
  valid(r);
  assert.equal(r.status, 'fail');
  assert.equal(r.gated, true);
  for (const f of FEATURES) {
    assert.equal(r.golden.replay.features[f].prompt_match, 'stale', f);
    assert.ok(r.gate.failures.some((g) => g.key === `stale.${f}` && /security-rules/.test(g.why)));
  }
  const b = tempFixture();
  bump(b, 'travel-style');
  const r2 = await runOne('golden-replay', { recordingsDir: b });
  assert.equal(r2.golden.replay.features['plan-day'].prompt_match, 'stale');
  assert.equal(r2.golden.replay.features['parse-booking'].prompt_match, 'current');
  assert.equal(r2.golden.replay.features['suggest-city'].prompt_match, 'current');
});

test('a recording without prompt_deps is stale, and the recorder writes prompt_deps', async () => {
  const dir = tempFixture();
  const f = first(dir, 'suggest-city');
  const rec = readJ(f);
  delete rec._meta.prompt_deps;
  writeFileSync(f, JSON.stringify(rec));
  const r = await run({ recordingsDir: dir });
  assert.equal(r.golden.replay.features['suggest-city'].prompt_match, 'stale');
  assert.ok(r.gate.failures.some((g) => /no prompt_deps/.test(g.why)));
  const items = selectItems('plan-day', { limit: 1 });
  const recorded = await recordFeature({ feature: 'plan-day', items, url: 'http://x', fetchImpl: fakeFetch('plan-day', items) });
  const meta = buildMeta({ feature: 'plan-day', prompt: currentPrompt('plan-day'), set: 'all', limit: 1, url: 'http://x', provider: 'gemini', items, recorded });
  assert.deepEqual(Object.keys(meta.prompt_deps), ['security-rules', 'travel-style']);
  assert.match(meta.prompt_deps['security-rules'].sha256, /^[0-9a-f]{64}$/);
});

test('the committed recordings folder never reads its own registry.json; only a fixture folder does', () => {
  const golden = tempDir('golden-reg-');
  cpSync(GOLDEN, golden, { recursive: true });
  const real = join(golden, 'recordings');
  writeFileSync(join(real, 'registry.json'), readFileSync(join(FIXTURE, 'registry.json')));
  const old = process.env.CARTA_GOLDEN_DIR;
  const oldRec = process.env.CARTA_GOLDEN_RECORDINGS;
  try {
    process.env.CARTA_GOLDEN_DIR = golden;
    delete process.env.CARTA_GOLDEN_RECORDINGS;
    assert.ok(registryFor(real).replace(/\\/g, '/').endsWith('prompts/registry.json'), 'a stray registry in the real folder is ignored');
    assert.equal(registryFor(FIXTURE), join(FIXTURE, 'registry.json'));
  } finally {
    if (old === undefined) delete process.env.CARTA_GOLDEN_DIR; else process.env.CARTA_GOLDEN_DIR = old;
    if (oldRec !== undefined) process.env.CARTA_GOLDEN_RECORDINGS = oldRec;
  }
});

test('the owner runbook names the quota caps, the tier table, the keys and the single serve command', () => {
  const doc = readFileSync(join(REPO, 'docs', 'owner', 'golden-labels.md'), 'utf8');
  const sec = doc.slice(doc.indexOf('## Paid recording run (t1)'));
  for (const needle of ['AI_GLOBAL_DAILY_CAP=1000', 'plan_tiers', 'ai_plans', 'supabase status', 'auth/v1/signup', 'access_token', 'CARTA_JWT', 'SUPABASE_ANON_KEY', 'user_cap', 'global_cap', 'supabase functions serve --env-file supabase/.env.local', 'LOCAL database only']) assert.ok(sec.includes(needle), `the runbook names ${needle}`);
  assert.doesNotMatch(sec, /one terminal each/);
  const migration = readFileSync(join(REPO, 'supabase', 'migrations', '007_passes.sql'), 'utf8');
  assert.match(migration, /create table if not exists public\.plan_tiers[\s\S]*ai_plans/);
  const header = readFileSync(RECORD, 'utf8');
  assert.match(header, /AI_GLOBAL_DAILY_CAP=1000/);
  assert.match(header, /plan_tiers/);
});

test('the recorder stops at the first quota refusal', async () => {
  const items = selectItems('suggest-city', { limit: 4 });
  let calls = 0;
  const f = async () => { calls += 1; return { ok: false, status: 429, json: async () => ({ code: 'user_cap' }) }; };
  const r = await recordFeature({ feature: 'suggest-city', items, url: 'http://x', fetchImpl: f });
  assert.equal(calls, 1);
  assert.match(r.meta.stopped, /user_cap/);
});

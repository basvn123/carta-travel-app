#!/usr/bin/env node
/**
 * Builds evals/golden/recordings/_fixture/: a tiny fake recording per feature so the replay path, the
 * stale rule and the scoring run end to end without a model (wave 6).
 *
 *   node scripts/eval/golden/recordings-fixture.mjs [--write] [--out <dir>]
 *
 * Every file says provider "fixture". The answers come from the eval's own reference planner and the
 * booking gold, never from Gemini; the fixture has its own registry.json (made-up prompt versions
 * and hashes) so it matches itself whatever the real prompts are. The replay adapter ignores the
 * folder unless CARTA_GOLDEN_RECORDINGS points at it, and ignores a "fixture" file in any real folder.
 * Without --write it prints what it would write; the test checks the committed folder equals this.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCases, referencePlan } from '../plan-day/plan-day-lib.mjs';
import { selfAnswers } from './adapters/golden-booking.mjs';
import { REPO } from '../lib/results.mjs';
import { DEPENDS, FEATURES, FIXTURE_PROVIDER, FORMAT, folderName } from './lib/recordings.mjs';
import { goldenDir, loadSurface } from './lib/rows.mjs';

export const FIXTURE_DATE = '2026-12-07';
export const FIXTURE_VERSION = 1;
const N = 3;

const sha = (feature) => createHash('sha256').update(`fixture:${feature}`).digest('hex');
const prompt = (feature) => ({
  id: feature, version: FIXTURE_VERSION, sha256: sha(feature), sha12: sha(feature).slice(0, 12), file: `prompts/${feature}/fixture.md`,
  deps: Object.fromEntries(DEPENDS[feature].map((d) => [d, { version: FIXTURE_VERSION, sha256: sha(d) }])),
}); 

/** The fixture files as { relative path: object }. */
export function buildFixture(dir = goldenDir()) {
  const files = {};
  const registry = { schema: 'carta-prompts/1', about: 'Fixture registry: made-up versions and hashes so the fixture recordings match themselves. Never the real registry.', prompts: Object.fromEntries([...new Set([...FEATURES, ...Object.values(DEPENDS).flat()])].map((f) => [f, { version: FIXTURE_VERSION, file: `prompts/${f}/fixture.md`, sha256: sha(f) }])) };
  files['registry.json'] = registry;

  const answers = {};
  answers['plan-day'] = Object.fromEntries(loadCases().cases.slice(0, N).map((c) => [c.id, referencePlan(c)]));
  const rows = loadSurface('booking', dir).set.rows.slice(0, N);
  answers['parse-booking'] = selfAnswers(rows).answers;
  const cities = JSON.parse(readFileSync(join(REPO, 'continent-app', 'scripts', 'eval', 'suggest-city', 'set.json'), 'utf8')).cases.slice(0, N);
  answers['suggest-city'] = Object.fromEntries(cities.map((c) => {
    const byId = new Map(c.candidates.map((x) => [x.id, x]));
    const suggestions = c.gold.good.slice(0, 3).map((id) => ({ id, name: byId.get(id).name, country: byId.get(id).country, why: `A good fit for the wish, ${byId.get(id).km} km from the stay.`, inCatalog: true }));
    return [c.id, JSON.stringify({ suggestions })];
  }));

  for (const f of FEATURES) {
    const p = prompt(f);
    const ids = Object.keys(answers[f]);
    files[`${f}/${folderName(p)}/${FIXTURE_DATE}.json`] = {
      _meta: {
        format: FORMAT, feature: f, prompt_id: p.id, prompt_version: p.version, prompt_sha256: p.sha256, prompt_sha12: p.sha12, prompt_file: p.file, prompt_deps: p.deps,
        provider: FIXTURE_PROVIDER, models: { fixture: ids.length }, date: FIXTURE_DATE, at: `${FIXTURE_DATE}T00:00:00.000Z`, url: null, set: 'fixture', limit: N,
        cases: { asked: ids.length, answered: ids.length }, failed: {}, cached: [], grounded: 0, tokens: null, cost_usd: null,
        cost_note: 'fixture: not a model run, no cost',
      },
      answers: answers[f],
    };
  }
  return files;
}

export function writeFixture(out, dir = goldenDir()) {
  const files = buildFixture(dir);
  for (const [rel, obj] of Object.entries(files)) {
    const p = join(out, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, `${JSON.stringify(obj, null, 2)}\n`);
  }
  return Object.keys(files);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const out = argv.includes('--out') ? resolve(argv[argv.indexOf('--out') + 1]) : join(goldenDir(), 'recordings', '_fixture');
  if (argv.includes('--write')) console.log(`wrote ${writeFixture(out).length} files under ${out}`);
  else console.log(`would write ${Object.keys(buildFixture()).join(', ')} under ${out} (pass --write)`);
}

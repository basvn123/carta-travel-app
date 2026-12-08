#!/usr/bin/env node
/**
 * Turn the plan-day answers of a recording into rows of the `recordings` golden set, so the frame's
 * check sheet can be made over them (golden-labels program, wave 6, check sheet row 1).
 *
 *   node scripts/eval/golden/recording-rows.mjs <recording.json> [--write]
 *   node scripts/eval/golden/cli.mjs sheet recordings --n 20 --mode blind
 *
 * One row per recorded plan: input { feature, request, answer, model }, expect { pass, reasons }.
 * The draft verdict is the rule checks (checkPlan) read as a draft: pass when every rule holds,
 * else fail with the matching GUIDE tags. The owner reads the plan and gives their own pass or
 * fail on the blind sheet; agreement between the two is what the frame measures. The rows are
 * `synthetic` (the request is built by this project, the answer is the model's) and `draft`.
 * Without --write it prints the rows it would add. Only dev rows are written: held-out stays
 * empty, so the pin does not move. A recording of another feature, or a fixture, is refused.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPlan, loadCases } from '../plan-day/plan-day-lib.mjs';
import { requestFor } from '../plan-day/record.mjs';
import { FIXTURE_PROVIDER } from './lib/recordings.mjs';
import { goldenDir, guidelineSha, loadSurface, today, writeJson } from './lib/rows.mjs';

/** The GUIDE's fail tags a rule check maps to (recordings/GUIDE.md). */
export const REASONS = { valid: 'invalid_id', named: 'ignores_constraint', pace: 'ignores_constraint', vibe: 'ignores_constraint', walk: 'too_much_walking', hours: 'too_much_walking' };

/** Rows for the plan-day answers of one recording object. Pure given the case file. */
export function planDayRows(rec, { dir = goldenDir(), date = today() } = {}) {
  const m = rec._meta || {};
  if (m.feature !== 'plan-day') throw new Error(`recording-rows takes a plan-day recording, this one is ${m.feature ?? 'unknown'}`);
  if (m.provider === FIXTURE_PROVIDER) throw new Error('a fixture recording is not model output and never becomes rows');
  const sha = guidelineSha('recordings', dir);
  const cases = new Map(loadCases().cases.map((c) => [c.id, c]));
  const model = Object.keys(m.models || {}).join(', ') || 'unknown';
  return Object.entries(rec.answers || {}).filter(([id]) => cases.has(id)).map(([id, plan]) => {
    const c = cases.get(id);
    const v = checkPlan(c, plan);
    const reasons = [...new Set(v.checks.filter((x) => !x[1]).map((x) => REASONS[x[0]]).filter(Boolean))];
    return {
      id: `rec-plan-day-${String(m.prompt_sha256).slice(0, 8)}-${id}`,
      input: { feature: 'plan-day', request: requestFor(c), answer: plan, model },
      expect: { pass: v.verdict, reasons },
      source_url: [], evidence: '', label: 'draft', drafted_by: `rules ${date}`, verified_by: null, verified_on: null,
      guideline_sha: sha, split: 'dev', provenance: 'synthetic',
      slice: { country: c.country, class: 'plan-day', persona: c.answers.pace, tier: c.answers.named.length ? 'must-include' : 'standard' },
      why: `recorded plan-day answer for ${c.city}, prompt v${m.prompt_version} ${String(m.prompt_sha256).slice(0, 12)}; draft verdict is the rule checks`,
      relevance: c.answers.named.length ? 'hard' : 'common',
    };
  });
}

/** Add rows to evals/golden/recordings/set.json (dev), replacing a row with the same id. Returns the new row count. */
export function addRows(rows, dir = goldenDir()) {
  const s = loadSurface('recordings', dir);
  const byId = new Map(s.set.rows.map((r) => [r.id, r]));
  for (const r of rows) byId.set(r.id, r);
  s.set.rows = [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  writeJson(s.setPath, s.set);
  return s.set.rows.length;
}

export function main(argv) {
  const file = argv.find((a) => !a.startsWith('--'));
  if (!file) { console.error('usage: recording-rows.mjs <recording.json> [--write]'); return 2; }
  let rows;
  try { rows = planDayRows(JSON.parse(readFileSync(resolve(file), 'utf8'))); } catch (e) { console.error(e.message); return 2; }
  for (const r of rows) console.log(`${r.id}: draft ${r.expect.pass}${r.expect.reasons.length ? ` (${r.expect.reasons.join(', ')})` : ''}`);
  if (argv.includes('--write')) console.log(`set.json now holds ${addRows(rows)} rows`);
  else console.log(`${rows.length} rows, nothing written (pass --write)`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));

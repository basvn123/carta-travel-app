/*
 * The golden frame's self-test (golden-labels program, wave 1).
 *
 * It scores a tiny committed fixture, evals/golden/_selftest (12 synthetic
 * rows), with a toy "model" that doubles a number and is wrong, on purpose,
 * for every row in the region ES. So the whole path is checked end to end
 * (validate, split, score, slices, worst slice, held-out score, write) against
 * a known answer: dev score 6/9, worst slice country=ES at 0.
 * Real surfaces get their own adapters, golden-<surface>.mjs, in later waves.
 */
import { goldenDir, loadSurface, validateSet } from '../lib/rows.mjs';
import { buildGoldenResult } from '../lib/golden-results.mjs';

export const title = 'Golden frame self-test';
export const SURFACE = '_selftest';

/** The toy model under test: right except in the region ES. */
export function toyModel(input) {
  return input.region === 'ES' ? input.x * 2 + 1 : input.x * 2;
}

function scoreRow(row) {
  const got = toyModel(row.input);
  const ok = got === row.expect.double;
  return { row, score: ok ? 1 : 0, failure: ok ? null : { category: `wrong in region ${row.input.region}`, got: { double: got }, why: 'the toy model adds 1 in region ES' } };
}

export async function run(opts = {}) {
  const dir = opts.dir ?? goldenDir();
  const s = loadSurface(SURFACE, dir);
  const check = validateSet(s.set, { surface: SURFACE, heldout: s.heldout, dir });
  if (check.errors.length) throw new Error(`the self-test set is not valid: ${check.errors.slice(0, 3).join('; ')}`);
  return buildGoldenResult({
    surface: SURFACE, dir, eval: 'golden-frame', title, kind: 'data',
    score: { key: 'selftest_exact', label: 'Self-test: toy model exact answers on dev rows', higher_is_better: true },
    devScored: s.set.rows.map(scoreRow),
    heldoutScored: s.heldout.rows.map(scoreRow),
    notes: ['A fixture, not a product number: it only proves the golden frame works end to end.'],
  });
}

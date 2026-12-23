/*
 * Adapter: the planted-error eval, E-plant (ROADMAP E1, E7; north-star decision
 * 7.3). A structural gate: the cited-note verifier (src/lib/ask/verify.js) must
 * drop every planted error it can tell from a true sentence.
 *
 * What it scores: the frozen plants of tests/fixtures/plantedGolden.json (made
 * once over the Ask, ask-golden and any-question packs by planted/freeze.mjs)
 * and the 100 hand plants. Six generated kinds, three hand kinds. No catalogue
 * and no model, so CI runs it.
 *
 * Gate, per kind: every plant dropped, except two stated limits, each reported
 * with its bound: the residual (the same name, or the same number with its unit, is
 * in a cited note or the question) and the unit-blind misses (only the bare number
 * is: a wrong fact that shows). The headline is the true drop share, which counts
 * both against the verifier; the bar share sets them apart. The unit-blind count may
 * not grow past what the frozen plants hold today, so it cannot hide a regression.
 * All 100 hand plants dropped. `--seed-drop` scores the frozen OLD verifier instead:
 * the gate must fail (the seeded self-test).
 */
import { scoreGolden } from '../planted/golden.mjs';
import { makeResult } from '../lib/results.mjs';
import * as verifyNow from '../../../src/lib/ask/verify.js';
import * as verifyBefore from '../../../tests/fixtures/verifyBefore.mjs';

export const id = 'plant';
export const title = 'Planted errors: the cited-note verifier drops them';

/** The unit-blind misses in the frozen plants (judged by hand, 2026-11-24). Lower it when the figure rule reads units; never raise it. */
export const UNIT_BLIND_MAX = 7;

const pc = (x, d = 2) => `${(x * 100).toFixed(d)}%`;
const r4 = (x) => (x == null ? null : Math.round(x * 10000) / 10000);

export async function run({ seedDrop = false, packLimit = null } = {}) {
  const r = scoreGolden(seedDrop ? verifyBefore : verifyNow, undefined, { packLimit });
  const failures = [];
  const metrics = {};
  for (const [kind, v] of Object.entries(r.generated.byKind)) {
    metrics[`drop.${kind}`] = r4(v.dropShare);
    metrics[`bar.${kind}`] = r4(v.barShare);
    metrics[`n.${kind}`] = v.planted;
    metrics[`explained.${kind}`] = v.explained;
    metrics[`unit_blind.${kind}`] = v.unitBlind;
    const missed = v.planted - v.explained - v.unitBlind - v.dropped;
    if (missed > 0) failures.push({ key: `generated.${kind}`, was: 1, now: r4(v.barShare), why: `${missed} of ${v.planted} planted ${kind} errors survive the verifier` });
  }
  for (const [kind, v] of Object.entries(r.hand.byKind)) {
    metrics[`hand.${kind}`] = r4(v.dropShare);
    if (v.dropped < v.planted) failures.push({ key: `hand.${kind}`, was: 1, now: r4(v.dropShare), why: `${v.planted - v.dropped} of ${v.planted} hand plants survive` });
  }
  const g = r.generated;
  const ub = g.unitBlind;
  if (ub.count > UNIT_BLIND_MAX) failures.push({ key: 'generated.unit-blind', was: UNIT_BLIND_MAX, now: ub.count, why: `${ub.count} unit-blind misses, ${UNIT_BLIND_MAX} is the stated limit` });
  metrics['drop.all'] = r4(g.dropShare);
  metrics['bar.all'] = r4(g.barShare);
  metrics['unit_blind.count'] = ub.count;
  metrics['unit_blind.share'] = r4(ub.p);
  metrics['unit_blind.hi95'] = r4(ub.hi);
  metrics['plants.total'] = g.total;
  metrics['plants.malformed'] = g.malformed;
  metrics['residual.coincident'] = g.residual.coincident;
  metrics['residual.share'] = r4(g.residual.share);
  metrics['residual.hi95'] = r4(g.residual.hi);
  metrics['residual.survivors_same_value'] = g.explained;
  metrics['unexplained'] = g.unexplained;
  metrics['miss_bound95'] = r4(g.missBound);
  metrics['reversed.dropped'] = r.reversed.filter((x) => x.dropped).length;
  const status = failures.length ? 'fail' : 'pass';
  return makeResult({
    eval: id, title, kind: 'text-check', status, gated: true,
    headline: { key: 'drop.all', value: r4(g.dropShare), label: 'planted errors dropped, true share (bar below)', higher_is_better: true },
    metrics,
    gate: {
      ok: !failures.length,
      rule: `every planted kind dropped 100% except the two stated limits: the same name or the same number with its unit in a cited note or the question, and at most ${UNIT_BLIND_MAX} unit-blind misses (the bare number is there, in another unit); all 100 hand plants dropped`,
      tolerance: 0,
      baseline: 'tests/fixtures/plantedGolden.json (frozen plants), scripts/eval/planted/hand.mjs',
      failures: failures.slice(0, 30),
    },
    cases: { n: g.planted + r.hand.planted, passed: g.dropped + r.hand.dropped },
    inputs: { plants: r.plants, packs: r.packs, hand: r.hand.planted, seed: r.seed, verifier: seedDrop ? 'seeded: the old verifier' : 'src/lib/ask/verify.js', seed_drop: !!seedDrop },
    notes: [
      `true drop share: ${g.dropped} of ${g.planted} generated plants (${pc(g.dropShare, 1)}); hand plants ${r.hand.dropped} of ${r.hand.planted}`,
      `bar share: ${pc(g.barShare, 1)} of the ${g.planted - g.explained - ub.count} plants left once ${g.explained} residual and ${ub.count} unit-blind survivors are set apart; ${g.unexplained} unexplained`,
      `unit-blind misses: ${ub.count} of ${g.planted} (${pc(ub.p)}, 95% ${pc(ub.lo)} to ${pc(ub.hi)}): wrong facts that would show, because the verifier reads 35° and 35 mm as the same 35`,
      `residual: ${g.residual.coincident} of ${g.total} generated plants carry a value that is also in a cited note (${(g.residual.share * 100).toFixed(2)}%, 95% upper bound ${(g.residual.hi * 100).toFixed(2)}%); ${g.explained} more survived for the same reason (${Object.entries(g.explainedBy).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'})`,
      `reversed comparison ("Porto is cheaper than Lisbon" under the right note): ${r.reversed.filter((x) => x.dropped).length} of ${r.reversed.length} dropped: out of reach of a text rule, the stated residual of the comparison rule`,
    ],
  });
}

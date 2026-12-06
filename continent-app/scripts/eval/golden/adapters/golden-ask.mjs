/*
 * Adapter: the Ask golden set (golden-labels program, wave 2).
 *
 * Two modes, and the result says which one it is:
 *   --answers <file>   recorded Ask answers { id: { kind, text, places } }: each row is
 *                      accurate when the answer's kind is the expected one (or one of
 *                      expect.also) and the expected places are in `places`. Score key
 *                      `accurate`; this is the real score, over the rows that have an answer.
 *   (no answers)       the p15 baseline's per-case `accurate` (evals/golden/ask/baseline-p15.json,
 *                      git c07b59e279, 2026-11-23) laid against the golden rows. Score key
 *                      `accurate_p15_baseline`: it shows the gap to the 95% bar by type and
 *                      language, it is not a fresh run.
 * Not gated until the owner has verified 50 rows. No model, no network.
 *
 * The baseline stores no cause per case, so the failure categories are inferred from the
 * question type, the expected kind and the baseline's graceful flag (the same mapping the
 * any-question scorer uses for its primary cause). They are error-analysis groups, not a trace.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { agreement, ownerRowsFrom } from '../lib/agreement.mjs';
import { buildGoldenResult } from '../lib/golden-results.mjs';
import { goldenDir, loadSurface, readJson, surfaceFields, validateSet } from '../lib/rows.mjs';

export const title = 'Ask golden set: behaviour accuracy by question type';
export const SURFACE = 'ask';
export const BAR = 0.95;
const BASE_KEY = 'accurate_p15_baseline';

export const baselinePath = (dir = goldenDir()) => join(dir, SURFACE, 'baseline-p15.json');

/** The failure category of a baseline miss (see the header: inferred, named for what the type's rule says). */
export function baselineCategory(row, b) {
  const t = row.input.type;
  if (t === 'harmful') return 'no refusal (harmful request answered)';
  if (t === 'out-of-scope') return row.expect.kind === 'decline' ? 'outside-Europe place not declined' : 'off-topic question not declined';
  if (t === 'places-lacking') return 'missing place not declined with covered places nearby';
  if (t === 'practical-entry') return 'no practical or entry answer';
  if (t === 'follow-up') return 'follow-up lost the previous place';
  if (t === 'other-languages') return 'non-English question missed (kind or place)';
  if (b.graceful === 0) return 'dead end (nothing useful returned)';
  return `answered, but not a correct ${row.expect.kind} answer`;
}

const accepted = (e) => [e.kind, ...(e.also || [])];

/** Real-answer check: the kind is accepted and the expected places are present. */
export function answerCategory(row, a) {
  const e = row.expect;
  if (!accepted(e).includes(a.kind)) return `wrong kind (got ${a.kind ?? 'none'}, expected ${e.kind})`;
  const got = a.places || [];
  if (e.places && !e.places.every((p) => got.includes(p))) return 'expected place missing';
  if (e.placesAny && !e.placesAny.some((p) => got.includes(p))) return 'expected place missing';
  return null;
}

function argAnswers() {
  const i = process.argv.indexOf('--answers');
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : null;
}

/** Score every dev and held-out row. Returns { mode, key, label, dev, heldout }. */
export function scoreRows({ dir = goldenDir(), answers = null } = {}) {
  const s = loadSurface(SURFACE, dir);
  const check = validateSet(s.set, { surface: SURFACE, heldout: s.heldout, dir });
  if (check.errors.length) throw new Error(`the ask set is not valid: ${check.errors.slice(0, 3).join('; ')}`);
  const bp = baselinePath(dir);
  const baseline = existsSync(bp) ? readJson(bp) : null;
  if (answers) {
    const one = (row) => {
      const a = answers[row.id];
      if (!a) return null;
      const why = answerCategory(row, a);
      return { row, score: why ? 0 : 1, failure: why ? { category: why.replace(/\(.*\)/, '').trim(), got: { kind: a.kind, places: a.places || [] }, why } : null };
    };
    return { mode: 'answers', key: 'accurate', label: 'Ask answers with the expected kind and places, recorded answers', dev: s.set.rows.map(one).filter(Boolean), heldout: s.heldout.rows.map(one).filter(Boolean), baseline };
  }
  if (!baseline) throw new Error(`no ${bp}: the p15 baseline copy is missing`);
  const one = (row) => {
    const b = baseline.cases[row.id];
    if (!b) return null;
    const ok = b.accurate === 1;
    return { row, score: ok ? 1 : 0, failure: ok ? null : { category: baselineCategory(row, b), got: { accurate: b.accurate, graceful: b.graceful, kept: b.kept }, why: `failed on the p15 baseline (git ${baseline.provenance.git}, ${baseline.provenance.blessed})` } };
  };
  return { mode: 'baseline', key: BASE_KEY, label: 'Ask: share accurate on the p15 baseline (git c07b59e279, 2026-11-23), NOT a fresh run', dev: s.set.rows.map(one).filter(Boolean), heldout: s.heldout.rows.map(one).filter(Boolean), baseline };
}

export async function run(opts = {}) {
  const dir = opts.dir ?? goldenDir();
  const file = opts.answersFile ?? argAnswers();
  const answers = opts.answers ?? (file ? readJson(file) : null);
  const sc = scoreRows({ dir, answers });
  const s = loadSurface(SURFACE, dir);
  const all = [...s.set.rows, ...s.heldout.rows];
  const { drafts, owners } = ownerRowsFrom(all);
  const result = buildGoldenResult({
    surface: SURFACE, dir, eval: 'golden-ask', title, kind: 'text-check',
    score: { key: sc.key, label: sc.label, higher_is_better: true },
    devScored: sc.dev, heldoutScored: sc.heldout,
    agreement: agreement(drafts, owners, { fields: surfaceFields(SURFACE, dir).fields }),
    notes: [
      sc.mode === 'baseline'
        ? `NOT a fresh run: this is the p15 baseline's per-case accurate (git ${sc.baseline.provenance.git}, ${sc.baseline.provenance.blessed}) laid against the golden rows. It shows the gap to the ${BAR * 100}% bar, not today's accuracy. Pass recorded Ask answers with --answers <file> for a real score.`
        : `scored ${sc.dev.length} dev and ${sc.heldout.length} held-out rows that have a recorded answer; rows without one are not scored`,
      `real share is 0: every row is a drafted question (provenance drafted); no real traveller question is in the set yet`,
      `not gated: all rows are drafts until the owner verifies the AI-11 sheet (evals/golden/ask/sheets/)`,
      `${BAR * 100}% bar: ${Math.ceil(BAR * all.length)} of ${all.length} rows accurate`,
    ],
  });
  return result;
}

#!/usr/bin/env node
/*
 * Ranking third rater (golden-labels program, wave 7): how far the draft grades and Gemini web's
 * grades agree on the 40 rows of the blind owner sheet. A stand-in until the owner's own labels
 * exist; it never changes a grade and never becomes a label.
 *
 *   node scripts/eval/golden/ranking/third-rater.mjs [--from <browser folder>]
 *
 * Input: evals/golden/ranking/source/gemini-grades.json (meta, grades[code] = { grade, reason }),
 * keyed by the codes of the blind sheet; the sheet's private key file resolves a code to a row id.
 * The first run copies the file from the orchestrator's browser folder and adds `use: stand-in
 * comparison, never a label`. Cohen's kappa comes from scripts/eval/lib/kappa.mjs, the same code
 * the frame's agreement uses. ranking/report.mjs puts the result into the README's Findings.
 * No network, no model.
 */
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO } from '../../lib/results.mjs';
import { cohenKappa } from '../../lib/kappa.mjs';
import { goldenDir, loadSurface, readJson, writeJson } from '../lib/rows.mjs';

const BROWSER = join(REPO, '.work', '2026-11-19-fix-golden', 'browser');
export const USE = 'stand-in comparison until the owner labels; never a label, never changes a grade';

/** The newest blind sheet key of the ranking set, or null. */
function blindKey(dir) {
  const folder = join(dir, 'ranking', 'sheets');
  if (!existsSync(folder)) return null;
  const f = readdirSync(folder).filter((x) => /-blind\.key\.json$/.test(x)).sort().pop();
  return f ? readJson(join(folder, f)) : null;
}

/** Copy gemini-grades.json into ranking/source once, with the use in its meta. */
export function readGrades(dir = goldenDir(), from = BROWSER) {
  const file = join(dir, 'ranking', 'source', 'gemini-grades.json');
  if (!existsSync(file)) {
    const g = readJson(join(from, 'gemini-grades.json'));
    mkdirSync(join(dir, 'ranking', 'source'), { recursive: true });
    writeJson(file, { ...g, meta: { ...g.meta, use_from_browser_lane: g.meta?.use, use: USE } });
  }
  return readJson(file);
}

/** The draft grade and Gemini's grade for each code of the blind sheet, resolved through the key. */
export function resolvePairs(grades, key, rowsById) {
  return Object.entries(key.codes).flatMap(([code, id]) => {
    const row = rowsById.get(id);
    const g = grades.grades?.[code];
    if (!row || !g) return [];
    return [{ code, id, draft: Number(row.expect.grade), gemini: Number(g.grade) }];
  });
}

/** Agreement of the pairs: kappa (exact grades 0 to 3), exact share, share within one grade. */
export function agreementOf(pairs) {
  const n = pairs.length;
  const k = cohenKappa(pairs.map((p) => [p.draft, p.gemini]));
  const exact = pairs.filter((p) => p.draft === p.gemini).length;
  const within1 = pairs.filter((p) => Math.abs(p.draft - p.gemini) <= 1).length;
  const gemHigher = pairs.filter((p) => p.gemini > p.draft).length;
  const gemLower = pairs.filter((p) => p.gemini < p.draft).length;
  return { n, kappa: k.kappa, ci95: k.ci95, band: k.band, exact, exact_share: n ? exact / n : null, within1, within1_share: n ? within1 / n : null, gemini_higher: gemHigher, gemini_lower: gemLower, table: k.table };
}

/** null when the grades file or the sheet key is not there (a stub golden folder in a test). */
export function thirdRater(dir = goldenDir()) {
  const file = join(dir, 'ranking', 'source', 'gemini-grades.json');
  const key = blindKey(dir);
  if (!existsSync(file) || !key) return null;
  const s = loadSurface('ranking', dir);
  const rowsById = new Map([...s.set.rows, ...(s.heldout?.rows || [])].map((r) => [r.id, r]));
  const grades = readJson(file);
  const pairs = resolvePairs(grades, key, rowsById);
  return { by: grades.meta?.by ?? 'Gemini web', date: grades.meta?.date ?? null, pairs, ...agreementOf(pairs) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--from');
  const dir = goldenDir();
  readGrades(dir, i >= 0 ? resolve(argv[i + 1]) : BROWSER);
  const r = thirdRater(dir);
  if (!r) { console.error('no gemini-grades.json or no blind sheet key'); process.exit(1); }
  const f = (x) => (x == null ? 'n/a' : x.toFixed(3));
  console.log(`draft vs Gemini web on ${r.n} rows: kappa ${f(r.kappa)} (95% ${r.ci95 ? `${f(r.ci95[0])} to ${f(r.ci95[1])}` : 'n/a'}, ${r.band}), exact ${r.exact}/${r.n}, within one grade ${r.within1}/${r.n}`);
}

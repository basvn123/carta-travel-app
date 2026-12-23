/*
 * The result of a golden eval: a normal carta-eval/1 result plus a top-level
 * `golden` block (format viantra-golden/1) that a future admin page reads.
 * Fields are documented in evals/golden/RESULTS.md.
 *
 * writeGoldenResult writes latest/<eval>.json and golden-errors/<surface>.md
 * under the results folder (CARTA_EVAL_OUT or data/reports/evals) and nothing
 * else: no history.jsonl line. The owner's runner does that through
 * run.mjs --write.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RESULTS_DIR, flatten, makeResult, validateResult } from '../../lib/results.mjs';
import { LABELS, PROVENANCE, RELEVANCE, VERIFIED_LABELS, goldenDir, loadSurface, sha256Lf, today } from './rows.mjs';

export const FORMAT = 'viantra-golden/1';
export const MIN_SLICE_N = 3;
export const MAX_FAILURES = 50;

const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);
const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const share = (k, n) => (n ? r4(k / n) : null);
const tally = (rows, key, values) => Object.fromEntries(values.map((v) => [v, rows.filter((r) => r[key] === v).length]));

/** Slices over the scored rows, worst first, only slices with at least MIN_SLICE_N rows. */
export function sliceScores(scored) {
  const by = new Map();
  for (const { row, score } of scored) {
    for (const [k, v] of Object.entries(row.slice || {})) {
      const key = `${k}=${v}`;
      if (!by.has(key)) by.set(key, []);
      by.get(key).push(score);
    }
  }
  return [...by.entries()]
    .filter(([, s]) => s.length >= MIN_SLICE_N)
    .map(([key, s]) => ({ key, n: s.length, score: r4(mean(s)) }))
    .sort((a, b) => a.score - b.score || b.n - a.n || (a.key < b.key ? -1 : 1));
}

function setSha(surface, dir) {
  const parts = ['set.json', 'heldout.json'].map((f) => (existsSync(join(dir, surface, f)) ? readFileSync(join(dir, surface, f)) : Buffer.alloc(0)));
  return sha256Lf(Buffer.concat(parts));
}

/**
 * Build the result of one golden eval.
 *   p.surface, p.eval, p.title, p.kind
 *   p.score        { key, label, higher_is_better }
 *   p.devScored    [{ row, score (0..1), failure? { category, got, why } }] the dev rows that were scored
 *   p.heldoutScored same for held-out (scored, reported, never tuned on)
 *   p.agreement    null or the agreement summary
 * Rows come from the surface's set files; the counts cover all of them.
 */
export function buildGoldenResult(p) {
  const dir = p.dir ?? goldenDir();
  const s = loadSurface(p.surface, dir);
  const dev = s.set?.rows || [];
  const held = s.heldout?.rows || [];
  const all = [...dev, ...held];
  const devScored = p.devScored || [];
  const heldScored = p.heldoutScored || [];
  const value = devScored.length ? r4(mean(devScored.map((x) => x.score))) : null;
  const slices = sliceScores(devScored);
  const failures = [...devScored, ...heldScored].filter((x) => x.failure).slice(0, MAX_FAILURES).map((x) => ({
    id: x.row.id, split: x.row.split, category: x.failure.category || 'wrong answer', input: x.row.input, expected: x.row.expect, got: x.failure.got ?? null, why: x.failure.why || '',
  }));
  const golden = {
    format: FORMAT,
    surface: p.surface,
    set_version: s.set?.version ?? null,
    set_sha256: setSha(p.surface, dir),
    date: p.date || today(),
    score: { key: p.score.key, value, label: p.score.label, higher_is_better: p.score.higher_is_better !== false },
    n: { rows: all.length, dev: dev.length, heldout: held.length, scored: devScored.length },
    verified_share: share(all.filter((r) => VERIFIED_LABELS.includes(r.label)).length, all.length),
    real_share: share(all.filter((r) => r.provenance === 'real').length, all.length),
    provenance: tally(all, 'provenance', PROVENANCE),
    relevance: tally(all, 'relevance', RELEVANCE),
    labels: tally(all, 'label', LABELS),
    slices,
    worst_slice: slices[0] ? { ...slices[0] } : null,
    heldout_score: heldScored.length ? r4(mean(heldScored.map((x) => x.score))) : null,
    agreement: p.agreement ?? null,
    errors_file: null,
    failures,
  };
  const metrics = flatten({
    score: value, n: golden.n, verified_share: golden.verified_share, real_share: golden.real_share, heldout_score: golden.heldout_score,
    worst_slice_score: golden.worst_slice?.score ?? null, provenance: golden.provenance, relevance: golden.relevance, labels: golden.labels,
  });
  const result = makeResult({
    eval: p.eval, title: p.title, kind: p.kind || 'data', git: p.git,
    status: value == null ? 'skipped' : 'pass', gated: false,
    headline: { key: p.score.key, value, label: p.score.label, higher_is_better: golden.score.higher_is_better },
    metrics, cases: devScored.length ? { n: devScored.length, passed: devScored.filter((x) => x.score >= 1).length } : null,
    inputs: { surface: p.surface, set_version: golden.set_version, set_sha256: golden.set_sha256 },
    notes: p.notes || (value == null ? [`no scored rows yet in the ${p.surface} golden set`] : []),
  });
  result.golden = golden;
  return result;
}

const isShare = (v) => v === null || (typeof v === 'number' && v >= 0 && v <= 1);
const isCount = (v) => Number.isInteger(v) && v >= 0;

/** Problems with the golden block, as strings; empty means valid. */
export function validateGolden(r) {
  const bad = [];
  const g = r?.golden;
  if (!g || typeof g !== 'object') return ['golden block missing'];
  if (g.format !== FORMAT) bad.push(`golden.format is ${g.format}, want ${FORMAT}`);
  if (typeof g.surface !== 'string' || !g.surface) bad.push('golden.surface missing');
  if (!(Number.isInteger(g.set_version) && g.set_version >= 1)) bad.push('golden.set_version must be a whole number from 1');
  if (!/^[0-9a-f]{64}$/.test(g.set_sha256 || '')) bad.push('golden.set_sha256 must be 64 hex characters');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(g.date || '')) bad.push('golden.date must be YYYY-MM-DD');
  const sc = g.score;
  if (!sc || typeof sc.key !== 'string' || typeof sc.label !== 'string' || typeof sc.higher_is_better !== 'boolean' || !isShare(sc.value)) bad.push('golden.score needs key, label, higher_is_better and a value from 0 to 1 or null');
  else if (r.headline && sc.value !== r.headline.value) bad.push('golden.score.value differs from the headline value');
  for (const k of ['rows', 'dev', 'heldout', 'scored']) if (!isCount(g.n?.[k])) bad.push(`golden.n.${k} must be a whole number`);
  if (g.n && g.n.dev + g.n.heldout !== g.n.rows) bad.push('golden.n: dev plus heldout must equal rows');
  if (g.n && g.n.scored > g.n.dev) bad.push('golden.n.scored is more than dev rows');
  if (!isShare(g.verified_share)) bad.push('golden.verified_share must be 0..1 or null');
  if (!isShare(g.real_share)) bad.push('golden.real_share must be 0..1 or null');
  for (const [block, keys] of [['provenance', PROVENANCE], ['relevance', RELEVANCE], ['labels', LABELS]]) {
    for (const k of keys) if (!isCount(g[block]?.[k])) bad.push(`golden.${block}.${k} must be a whole number`);
  }
  if (!Array.isArray(g.slices)) bad.push('golden.slices must be a list');
  else {
    g.slices.forEach((x, i) => {
      if (typeof x.key !== 'string' || !x.key.includes('=') || !(x.n >= MIN_SLICE_N) || !isShare(x.score) || x.score === null) bad.push(`golden.slices[${i}] needs key "k=v", n >= ${MIN_SLICE_N} and a score`);
      if (i > 0 && g.slices[i - 1].score > x.score) bad.push('golden.slices must be sorted worst first');
    });
    const w = g.worst_slice;
    if (g.slices.length && (!w || w.key !== g.slices[0].key)) bad.push('golden.worst_slice must be the first slice');
    if (!g.slices.length && w !== null) bad.push('golden.worst_slice must be null without slices');
  }
  if (!isShare(g.heldout_score)) bad.push('golden.heldout_score must be 0..1 or null');
  if (g.agreement !== null && typeof g.agreement !== 'object') bad.push('golden.agreement must be null or an object');
  if (g.errors_file !== null && typeof g.errors_file !== 'string') bad.push('golden.errors_file must be null or a path');
  if (!Array.isArray(g.failures) || g.failures.length > MAX_FAILURES) bad.push(`golden.failures must be a list of at most ${MAX_FAILURES}`);
  return bad;
}

const cut = (v, n = 90) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return (s ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, n); };

export function errorsMarkdown(r) {
  const g = r.golden;
  const lines = [
    `# ${r.title}: failing rows`, '',
    `Surface \`${g.surface}\`, set version ${g.set_version}, run ${g.date}. Up to ${MAX_FAILURES} rows the eval got wrong. Read them, then name the category: the most common one is the next thing to fix (error analysis).`, '',
  ];
  if (!g.failures.length) return `${lines.join('\n')}No failing rows in this run.\n`;
  lines.push('| id | split | category | input | expected | got | why |', '|---|---|---|---|---|---|---|');
  for (const f of g.failures) lines.push(`| ${f.id} | ${f.split} | ${f.category} | ${cut(f.input)} | ${cut(f.expected)} | ${cut(f.got)} | ${cut(f.why)} |`);
  const cats = {};
  for (const f of g.failures) cats[f.category] = (cats[f.category] || 0) + 1;
  lines.push('', `Categories: ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} (${v})`).join(', ')}.`);
  return `${lines.join('\n')}\n`;
}

/**
 * Validate and write one golden result. Returns { file, errors }. Writes only
 * latest/<eval>.json and golden-errors/<surface>.md; never history.jsonl.
 */
export function writeGoldenResult(r, dir = RESULTS_DIR) {
  const out = { ...r, golden: { ...r.golden } };
  out.golden.errors_file = join('golden-errors', `${out.golden.surface}.md`).replace(/\\/g, '/');
  const problems = [...validateResult(out), ...validateGolden(out)];
  if (problems.length) throw new Error(`golden result ${r?.eval} is not valid: ${problems.join('; ')}`);
  mkdirSync(join(dir, 'latest'), { recursive: true });
  mkdirSync(join(dir, 'golden-errors'), { recursive: true });
  const file = join(dir, 'latest', `${out.eval}.json`);
  const errors = join(dir, out.golden.errors_file);
  writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
  writeFileSync(errors, errorsMarkdown(out));
  return { file, errors };
}

#!/usr/bin/env node
/*
 * Runs the golden-ask adapter, writes latest/golden-ask.json with the frame's writer, then
 * replaces golden-errors/ask.md with the full error analysis: every failing row (the frame's
 * file stops at 50), the failure categories with counts, the gap to the 95% bar by type and
 * language, and the drafter's open flags. Optional copy: --copy <file>.
 *
 *   node scripts/eval/golden/ask/report.mjs [--answers file.json] [--copy file.md] [--no-write]
 *
 * Writes only under CARTA_EVAL_OUT (default data/reports/evals) and the --copy path.
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESULTS_DIR } from '../../lib/results.mjs';
import { writeGoldenResult } from '../lib/golden-results.mjs';
import { goldenDir, loadSurface, readJson } from '../lib/rows.mjs';
import { BAR, run, scoreRows } from '../adapters/golden-ask.mjs';

const pct = (x) => (x == null ? 'n/a' : `${(x * 100).toFixed(1)}%`);
const cut = (v, n = 80) => String(typeof v === 'string' ? v : JSON.stringify(v)).replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, n);
const tally = (items, f) => items.reduce((m, x) => m.set(f(x), (m.get(f(x)) || 0) + 1), new Map());

/** Per type: cases, accurate, the count the bar needs, the gap. Over dev and held-out rows that were scored. */
export function gapTable(scored) {
  const by = new Map();
  for (const x of scored) {
    const t = x.row.input.type;
    if (!by.has(t)) by.set(t, { type: t, n: 0, ok: 0, cats: new Map() });
    const g = by.get(t);
    g.n += 1;
    g.ok += x.score;
    if (x.failure) g.cats.set(x.failure.category, (g.cats.get(x.failure.category) || 0) + 1);
  }
  return [...by.values()].map((g) => ({ ...g, need: Math.ceil(BAR * g.n), gap: Math.max(0, Math.ceil(BAR * g.n) - g.ok), share: g.n ? g.ok / g.n : null, top: [...g.cats.entries()].sort((a, b) => b[1] - a[1]) })).sort((a, b) => a.share - b.share);
}

export function errorsMarkdown(sc, rowsAll, result) {
  const scored = [...sc.dev, ...sc.heldout];
  const fails = scored.filter((x) => x.failure);
  const cats = [...tally(fails, (x) => x.failure.category).entries()].sort((a, b) => b[1] - a[1]);
  const g = result.golden;
  const L = [];
  L.push('# Ask golden set: failing rows and error analysis', '');
  L.push(`Surface \`ask\`, set version ${g.set_version}, run ${g.date}. Score key \`${g.score.key}\`: ${pct(g.score.value)} over ${g.n.scored} dev rows, held-out ${pct(g.heldout_score)}.`);
  if (sc.mode === 'baseline') L.push('', '**This is the p15 baseline (git c07b59e279, 2026-11-23) laid against the golden rows, not a fresh run.** The baseline stores no cause per case, so the categories are inferred from the question type, the expected kind and the baseline graceful flag.');
  L.push(`Real share ${pct(g.real_share)} (every row is a drafted question); verified share ${pct(g.verified_share)}; ${fails.length} of ${scored.length} scored rows fail. The ${BAR * 100}% bar needs at most ${scored.length - Math.ceil(BAR * scored.length)} failures.`, '');
  L.push('## Failure categories', '', '| category | rows |', '|---|---|');
  for (const [k, n] of cats) L.push(`| ${k} | ${n} |`);
  L.push('', '## Gap to 95% by type', '', '| type | scored | accurate | needed for 95% | still to fix | top categories |', '|---|---|---|---|---|---|');
  for (const t of gapTable(scored)) L.push(`| ${t.type} | ${t.n} | ${t.ok} (${pct(t.share)}) | ${t.need} | ${t.gap} | ${t.top.map(([k, n]) => `${k} (${n})`).join('; ') || 'none'} |`);
  const langs = [...tally(scored, (x) => x.row.slice.language).keys()].sort();
  L.push('', '## By language', '', '| language | scored | accurate |', '|---|---|---|');
  for (const l of langs) {
    const rs = scored.filter((x) => x.row.slice.language === l);
    L.push(`| ${l} | ${rs.length} | ${pct(rs.reduce((n, x) => n + x.score, 0) / rs.length)} |`);
  }
  L.push('', '## Failing rows', '', '| id | split | category | question | expected kind | got |', '|---|---|---|---|---|---|');
  for (const x of fails) L.push(`| ${x.row.id} | ${x.row.split} | ${x.failure.category} | ${cut(x.row.input.q, 70)} | ${x.row.expect.kind} | ${cut(x.failure.got, 60)} |`);

  const flagged = rowsAll.filter((r) => /drafter suggests another kind/.test(r.notes || ''));
  L.push('', '## Drafter flags, not applied', '', 'The drafter thought these behaviour labels may be wrong. None was changed: the owner decides on the AI-11 sheet. Each is also in the row\'s `notes`.', '');
  for (const r of flagged) L.push(`- ${r.id} (${r.expect.kind}): ${(r.notes.match(/drafter suggests another kind \(not applied\): ([^;]*)/) || [])[1]}`);
  const irr = rowsAll.filter((r) => r.irrelevant_candidate);
  L.push('', '## Irrelevant candidates, kept', '', 'Only the owner drops a row.', '');
  for (const r of irr) L.push(`- ${r.id}: ${(r.notes.match(/irrelevant candidate: ([^;]*)/) || [])[1]}`);
  const unsourced = rowsAll.filter((r) => Array.isArray(r.source_url) && !r.source_url.length);
  L.push('', '## Unsourced drafts', '', `${unsourced.length} rows have a factual kind and no outside fact: draft, confidence low, empty source. They are over-sampled on the owner sheet and cannot be verified until a source is added.`);
  return `${L.join('\n')}\n`;
}

export async function main(argv) {
  const arg = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const answersFile = arg('--answers');
  const dir = goldenDir();
  const result = await run({ dir, answersFile });
  const sc = scoreRows({ dir, answers: answersFile ? readJson(answersFile) : null });
  const s = loadSurface('ask', dir);
  const md = errorsMarkdown(sc, [...s.set.rows, ...s.heldout.rows], result);
  if (!argv.includes('--no-write')) {
    const w = writeGoldenResult(result, RESULTS_DIR);
    writeFileSync(w.errors, md);
    console.log(`wrote ${w.file}\nwrote ${w.errors} (full analysis)`);
    if (arg('--copy')) { mkdirSync(dirname(resolve(arg('--copy'))), { recursive: true }); copyFileSync(w.errors, resolve(arg('--copy'))); console.log(`copied to ${arg('--copy')}`); }
  } else console.log(md);
  const g = result.golden;
  console.log(`${g.score.key} ${pct(g.score.value)} (dev ${g.n.scored}), held-out ${pct(g.heldout_score)}, worst slice ${g.worst_slice ? `${g.worst_slice.key} ${pct(g.worst_slice.score)}` : 'none'}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message || e); process.exit(1); });
}

#!/usr/bin/env node
/**
 * Replay the recorded Gemini answers and write the golden result (wave 6).
 *
 *   node scripts/eval/golden/replay.mjs [--write] [--check] [--recordings <dir>] [--registry <file>]
 *
 *   (none)         print, per feature: recorded or missing, current or stale, score, worst slice
 *   --write        write latest/golden-replay.json and golden-errors/replay.md under the results folder
 *                  (CARTA_EVAL_OUT or data/reports/evals) with the golden frame's writer; no history line
 *   --check        exit 1 when the eval is gated and fails (a stale recording), 2 when it errors
 *   --recordings   another recordings folder (the fixture: evals/golden/recordings/_fixture);
 *                  CARTA_GOLDEN_RECORDINGS does the same
 *   --registry     another prompt registry (tests)
 *
 * The same eval runs as `node scripts/eval/run.mjs golden-replay [--check] [--write]`; CI uses that.
 * No model, no network.
 */
import { mkdirSync, unlinkSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESULTS_DIR, validateResult } from '../lib/results.mjs';
import { errorsMarkdown, validateGolden, writeGoldenResult } from './lib/golden-results.mjs';
import { run } from './adapters/golden-replay.mjs';

const pct = (x) => (x == null ? 'n/a' : `${(x * 100).toFixed(1)}%`);

/** One line per feature. */
export function summaryLines(r) {
  return Object.values(r.golden.replay.features).map((x) => {
    if (x.recording === 'missing') return `${x.feature}: missing (no recording yet)`;
    if (x.prompt_match === 'stale') return `${x.feature}: STALE, recorded on v${x.recorded_prompt.version} ${x.recorded_prompt.sha12}, prompt is now v${x.prompt.version} ${x.prompt.sha12}`;
    const w = x.worst_slice ? `, worst slice ${x.worst_slice.key} ${pct(x.worst_slice.score)} (n ${x.worst_slice.n})` : '';
    return `${x.feature}: current, ${x.score_key} ${pct(x.score)} over ${x.n} ${x.provider === 'fixture' ? 'FIXTURE ' : ''}cases, gate ${x.gate.ok ? 'would pass' : 'would fail'}${w}`;
  });
}

/** Write the result with the frame's writer, then keep the errors under golden-errors/replay.md. */
export function writeReplay(result, dir = RESULTS_DIR) {
  const w = writeGoldenResult(result, dir);
  const replayMd = join(dir, 'golden-errors', 'replay.md');
  mkdirSync(join(dir, 'golden-errors'), { recursive: true });
  const out = JSON.parse(readFileSync(w.file, 'utf8'));
  out.golden.errors_file = 'golden-errors/replay.md';
  writeFileSync(replayMd, errorsMarkdown(out));
  writeFileSync(w.file, `${JSON.stringify(out, null, 1)}\n`);
  if (existsSync(w.errors) && resolve(w.errors) !== resolve(replayMd)) unlinkSync(w.errors);
  return { file: w.file, errors: replayMd };
}

const argOf = (argv, k) => (argv.includes(k) && argv[argv.indexOf(k) + 1] && !argv[argv.indexOf(k) + 1].startsWith('--') ? argv[argv.indexOf(k) + 1] : null);

export async function main(argv) {
  const r = await run({ recordingsDir: argOf(argv, '--recordings') ? resolve(argOf(argv, '--recordings')) : undefined, registryPath: argOf(argv, '--registry') ? resolve(argOf(argv, '--registry')) : undefined });
  const bad = [...validateResult(r), ...validateGolden(r)];
  if (bad.length) { console.error(`invalid result: ${bad.join('; ')}`); return 2; }
  console.log(`${r.eval}: ${r.status}, gated ${r.gated}, headline ${pct(r.headline.value)}`);
  for (const l of summaryLines(r)) console.log(`  ${l}`);
  for (const f of r.gate.failures) console.log(`  FAIL ${f.key}: ${f.why}`);
  if (argv.includes('--write')) { const w = writeReplay(r); console.log(`wrote ${w.file}\nwrote ${w.errors}`); }
  return argv.includes('--check') && r.gated && r.status === 'fail' ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e); process.exit(2); });
}

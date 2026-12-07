#!/usr/bin/env node
/*
 * The owner's verify sheet for the ratings pairs: 30 pairs, half of them weak (15 weak, 15 other),
 * as the wave brief asks. The frame's `cli.mjs sheet` draws half from the low-confidence rows and
 * half at random from all rows, which gave 20 low of 30; this picks exactly half weak.
 *
 *   node scripts/eval/golden/ratings/sheet.mjs [--n 30] [--seed s] [--out file] [--sep ;|,]
 *
 * Same file format as the frame's sheet, so `cli.mjs apply ratings <filled.csv> --key <key>` reads
 * it. A pair whose own evidence argues for the loser (the verifier's evidence points the other way)
 * is always on the sheet, with a bracketed note in the evidence column: the owner decides, the row
 * is never dropped here.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERIFY_COLUMNS, pickRows, renderClaim, renderInput, toCsv } from '../lib/sheet.mjs';
import { goldenDir, loadSurface, today, writeJson } from '../lib/rows.mjs';

/** Pairs known to be contradicted by their own evidence: id -> the note for the owner. */
export const CONTRADICTED = {
  'pair-gem-lucerne-brn': '[Note: this pair\'s own evidence favours Bern (UNESCO id 267), not Lucerne. Mark Wrong with correction loser>winner if you agree.]',
};

export function makeRatingsSheet({ dir = goldenDir(), n = 30, seed, sep = ';', date = today() } = {}) {
  const s = loadSurface('ratings', dir);
  const theSeed = seed ?? `${date}-ratings-verify`;
  const open = s.set.rows.filter((r) => !r.owner && r.label === 'draft');
  const isWeak = (r) => /^weak:/.test(r.notes || '');
  const forced = open.filter((r) => CONTRADICTED[r.id]);
  const weakN = Math.floor(n / 2);
  const weak = [...forced.filter(isWeak), ...pickRows(open.filter((r) => isWeak(r) && !CONTRADICTED[r.id]), weakN, `${theSeed}-weak`)].slice(0, weakN);
  const other = [...forced.filter((r) => !isWeak(r)), ...pickRows(open.filter((r) => !isWeak(r) && !CONTRADICTED[r.id]), n - weakN, `${theSeed}-other`)].slice(0, n - weak.length);
  const picked = pickRows([...weak, ...other], n, `${theSeed}-order`);
  const key = { surface: 'ratings', mode: 'verify', date, seed: String(theSeed), relabel: false, sep, codes: {} };
  const body = picked.map((r, i) => {
    const code = `Q${String(i + 1).padStart(3, '0')}`;
    key.codes[code] = r.id;
    const url = (Array.isArray(r.source_url) ? r.source_url : [r.source_url]).join(' ');
    const note = CONTRADICTED[r.id];
    return [code, renderInput(r.input), renderClaim(r.expect), url, note ? `${note} ${r.evidence}` : r.evidence, '', '', ''];
  });
  const noteLine = VERIFY_COLUMNS.map((c, i) => (i === 0 ? '#' : c === 'question_or_input' ? '# verdict: Right, Wrong or Irrelevant (not a fair test case). For Wrong, write the true order in correction: loser>winner or tie. Leave a row blank to skip it.' : ''));
  return { csv: toCsv([VERIFY_COLUMNS, noteLine, ...body], sep), key, rows: picked };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const dir = goldenDir();
  const made = makeRatingsSheet({ dir, n: Number(arg('--n', '30')), seed: arg('--seed') ?? undefined, sep: arg('--sep', ';') });
  const csvPath = arg('--out') ? resolve(arg('--out')) : join(dir, 'ratings', 'sheets', `${made.key.date}-verify.csv`);
  mkdirSync(dirname(csvPath), { recursive: true });
  writeFileSync(csvPath, made.csv);
  writeJson(csvPath.replace(/\.csv$/i, '') + '.key.json', made.key);
  console.log(`wrote ${made.rows.length} rows to ${csvPath}`);
}

#!/usr/bin/env node
/*
 * The owner's blind sheet for the ranking set (audit 5.3: the owner checks 4 personas).
 *
 *   node scripts/eval/golden/ranking/sheet.mjs [--per 10] [--seed s] [--out file] [--sep ;|,]
 *
 * Picks 4 dev personas of different kinds (one beach, one outdoor, one city, and the next dev
 * persona by sha256 of the id) and 10 of each persona's graded places, rows grouped by persona.
 * Blind: the owner sees the persona and the place, never the grade or the label's source; owner_label is
 * the grade 0 to 3. The file is the same format as `cli.mjs sheet` writes (a CSV with ';' and a
 * private key file), so `cli.mjs apply ranking <filled.csv> --key <key>` reads it back.
 * Held-out personas are never on the sheet.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLIND_COLUMNS, pickRows, renderInput, toCsv } from '../lib/sheet.mjs';
import { goldenDir, loadSurface, sha256Hex, surfaceFields, today, writeJson } from '../lib/rows.mjs';
import { KINDS, PERSONA_KIND } from './build.mjs';

const byHash = (ids) => [...ids].sort((a, b) => (sha256Hex(a) < sha256Hex(b) ? -1 : 1));

/** 4 dev personas of different kinds: the first by hash of each kind, then the next one by hash. */
export function sheetPersonas(devPersonas) {
  const picked = KINDS.map((k) => byHash(devPersonas.filter((p) => PERSONA_KIND[p] === k))[0]).filter(Boolean);
  const rest = byHash(devPersonas.filter((p) => !picked.includes(p)));
  return [...picked, ...rest].slice(0, 4);
}

export function makeRankingSheet({ dir = goldenDir(), per = 10, seed, sep = ';', date = today() } = {}) {
  const s = loadSurface('ranking', dir);
  const fields = surfaceFields('ranking', dir);
  const hide = new Set(fields.blind_hide || []);
  const personas = sheetPersonas([...new Set(s.set.rows.map((r) => r.input.persona))]);
  const theSeed = seed ?? `${date}-ranking-blind`;
  const key = { surface: 'ranking', mode: 'blind', date, seed: String(theSeed), relabel: false, sep, personas, codes: {} };
  const body = [];
  const picked = [];
  for (const p of personas) {
    // Every row of the persona without an owner answer; half from the rows the draft is unsure about, as the frame does.
    const pool = s.set.rows.filter((r) => r.input.persona === p && !r.owner && r.label === 'draft');
    for (const r of pickRows(pool, per, `${theSeed}-${p}`)) picked.push(r);
  }
  picked.forEach((r, i) => {
    const code = `Q${String(i + 1).padStart(3, '0')}`;
    key.codes[code] = r.id;
    const shown = Object.fromEntries(Object.entries(r.input).filter(([k]) => !hide.has(k)));
    // The guide url is the label's own source and can hint at the grade (a nightlife guide for a city): the blind sheet leaves it empty.
    body.push([code, renderInput(shown), '', '', '', '']);
  });
  const values = fields.fields[fields.label].values;
  const note = BLIND_COLUMNS.map((c, i) => (i === 0 ? '#' : c === 'question_or_input' ? `# owner_label: one of ${values.join(', ')} (${fields.label}): how well the place fits this persona in this month, 0 wrong for them, 1 weak fit, 2 good fit, 3 a place they should see (GUIDE.md). verdict: Right = fair test case, Wrong = the input is unclear or broken, Irrelevant = not worth testing (removed). Leave a row blank to skip it.` : ''));
  return { csv: toCsv([BLIND_COLUMNS, note, ...body], sep), key, rows: picked, personas };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const arg = (n, d = null) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const dir = goldenDir();
  const made = makeRankingSheet({ dir, per: Number(arg('--per', '10')), seed: arg('--seed') ?? undefined, sep: arg('--sep', ';') });
  const csvPath = arg('--out') ? resolve(arg('--out')) : join(dir, 'ranking', 'sheets', `${made.key.date}-blind.csv`);
  mkdirSync(dirname(csvPath), { recursive: true });
  const keyPath = csvPath.replace(/\.csv$/i, '') + '.key.json';
  writeFileSync(csvPath, made.csv);
  writeJson(keyPath, made.key);
  console.log(`wrote ${made.rows.length} rows for ${made.personas.join(', ')} to ${csvPath}\nkey (private, you never open it): ${keyPath}`);
}

#!/usr/bin/env node
/*
 * The owner's verify sheet for the booking documents: 30 documents, spread over the kinds
 * (flights, stays, trains, buses, ferries, cars, activities, itineraries, mails with no booking),
 * as one line each: the document text, and the fields the gold says a parse should return.
 *
 *   node scripts/eval/golden/booking/sheet.mjs [--n 30] [--seed s] [--out file] [--sep ;|,]
 *
 * Same file format as the frame's sheet, so `cli.mjs apply booking <filled.csv> --key <key>` reads
 * it (verify mode: Right marks the row verified, Wrong keeps the draft and stores the owner's word,
 * Irrelevant removes the row). The owner sees the document and the claim only: never the
 * relevance, the why, the slice, the split, the generator's notes or who drafted it.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERIFY_COLUMNS, pickRows, toCsv } from '../lib/sheet.mjs';
import { goldenDir, loadSurface, today, writeJson } from '../lib/rows.mjs';

const oneLine = (s) => String(s).replace(/\s*\n\s*/g, ' / ').replace(/\s{2,}/g, ' ').trim();

/** The document as the owner reads it: language, format, the trip it belongs to, then the text on one line. */
export function renderDocument(input) {
  const stops = (input.context?.stops || []).map((s) => `${s.city}${s.arrive ? ` (arrives ${s.arrive}, ${s.nights} nights)` : ` (${s.nights} nights)`}`).join(', ');
  return `language ${input.lang}; format ${input.format}; trip: ${stops}, party of ${input.context?.groupSize}; document: ${oneLine(input.text)}`;
}

const num = (n) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** The expected fields as one line: one clause per booking, then the suggested activities. */
export function renderExpected(expect) {
  const bookings = expect.bookings.map((b, i) => {
    const money = b.currency ? `${num(b.amount)} ${b.currency} printed, about ${num(b.eur)} EUR` : b.eur != null ? `${num(b.eur)} EUR` : 'no price';
    return `${i + 1}) ${b.kind}; ${b.title}; city ${b.city || 'none'}; code ${b.code || 'none'}; date ${b.date || 'none'}; ${money}; manage link ${b.link || 'none'}`;
  });
  const acts = expect.activities.map((a) => `${a.name}${a.day != null ? ` (trip day ${a.day})` : ' (no trip day)'}`);
  const head = bookings.length ? bookings.join(' | ') : 'No booking in this document';
  return `${head}${acts.length ? `; suggestions, not bookings: ${acts.join(', ')}` : ''}.`;
}

/** n rows spread over the kinds in proportion (at least one of each), then shuffled. */
export function pickSpread(rows, n, seed) {
  const groups = new Map();
  for (const r of rows) { const k = r.slice.kind; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const quota = new Map([...groups].map(([k, g]) => [k, Math.max(1, Math.round((n * g.length) / rows.length))]));
  const sizes = () => [...quota.values()].reduce((a, b) => a + b, 0);
  const keys = [...groups.keys()].sort((a, b) => groups.get(b).length - groups.get(a).length || (a < b ? -1 : 1));
  for (let i = 0; sizes() !== n && i < 1000; i++) {
    const k = keys[i % keys.length];
    if (sizes() < n && quota.get(k) < groups.get(k).length) quota.set(k, quota.get(k) + 1);
    else if (sizes() > n && quota.get(k) > 1) quota.set(k, quota.get(k) - 1);
  }
  const picked = [...groups].flatMap(([k, g]) => pickRows(g, quota.get(k), `${seed}-${k}`));
  return pickRows(picked, picked.length, `${seed}-order`);
}

export function makeBookingSheet({ dir = goldenDir(), n = 30, seed, sep = ';', date = today() } = {}) {
  const s = loadSurface('booking', dir);
  const theSeed = seed ?? `${date}-booking-verify`;
  const open = s.set.rows.filter((r) => !r.owner && r.label === 'draft');
  const picked = pickSpread(open, n, theSeed);
  const key = { surface: 'booking', mode: 'verify', date, seed: String(theSeed), relabel: false, sep, codes: {} };
  const body = picked.map((r, i) => {
    const code = `Q${String(i + 1).padStart(3, '0')}`;
    key.codes[code] = r.id;
    return [code, renderDocument(r.input), renderExpected(r.expect), '', '', '', '', ''];
  });
  const noteLine = VERIFY_COLUMNS.map((c, i) => (i === 0 ? '#' : c === 'question_or_input' ? '# verdict: Right (the expected fields are what a correct reading of the document returns), Wrong or Irrelevant (not a fair test case). For Wrong, say in correction what is wrong. The total is what was paid for the whole party; the link is only the manage link; a cancelled booking, a newsletter or a marketing mail has no booking. Leave a row blank to skip it.' : ''));
  return { csv: toCsv([VERIFY_COLUMNS, noteLine, ...body], sep), key, rows: picked };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const dir = goldenDir();
  const made = makeBookingSheet({ dir, n: Number(arg('--n', '30')), seed: arg('--seed') ?? undefined, sep: arg('--sep', ';') });
  const csvPath = arg('--out') ? resolve(arg('--out')) : join(dir, 'booking', 'sheets', `${made.key.date}-verify.csv`);
  mkdirSync(dirname(csvPath), { recursive: true });
  writeFileSync(csvPath, made.csv);
  writeJson(csvPath.replace(/\.csv$/i, '') + '.key.json', made.key);
  console.log(`wrote ${made.rows.length} rows to ${csvPath}`);
}

/*
 * The owner's check sheet and the reader of the filled sheet (audit 5.2 step 3).
 *
 * makeSheet draws n rows (half random, half from the rows the draft is unsure
 * about), shuffles them and writes a CSV the owner opens in Excel (UTF-8 with
 * BOM, CRLF) plus a private key file (row code to id). Two modes:
 *   verify  shows input, claim, source and evidence; the owner marks the claim
 *           Right, Wrong (with a correction) or Irrelevant.
 *   blind   hides claim, evidence and the draft; the owner gives their own
 *           label from the input and the source alone. This is the one
 *           agreement is measured on.
 * Never shown in either mode: drafted_by, confidence, split, the app's value.
 *
 * Row 2 of every sheet is a note line (code "#") that says what to type where.
 * applySheet skips it, and every row with a blank verdict.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { agrees, agreement, ownerRowsFrom } from './agreement.mjs';
import { IRRELEVANT_HEADING, getPath, isGuideRef, goldenDir, loadSurface, surfaceFields, today, writeJson } from './rows.mjs';
import { pinSurface } from './split.mjs';

export const VERIFY_COLUMNS = ['code', 'question_or_input', 'claim', 'source_url', 'evidence', 'verdict', 'correction', 'note'];
export const BLIND_COLUMNS = ['code', 'question_or_input', 'source_url', 'owner_label', 'verdict', 'note'];
const BOM = '﻿';

/* ---- csv ---- */

/** sep is ';' by default: Excel in a Dutch or Belgian locale opens and saves CSV with a semicolon. */
export function toCsv(rows, sep = ';') {
  const cell = (v) => {
    const s = String(v ?? '');
    return s.includes(sep) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `${BOM}${rows.map((r) => r.map(cell).join(sep)).join('\r\n')}\r\n`;
}

/** The delimiter of a CSV from its header line: ';' when it has one and no ',' outside quotes, else ','. */
export function detectSep(text) {
  const head = text.replace(/^﻿/, '').split(/\r?\n/)[0] || '';
  let quoted = false;
  let semi = 0;
  let comma = 0;
  for (const ch of head) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === ';') semi++;
    else if (!quoted && ch === ',') comma++;
  }
  return semi > 0 && comma === 0 ? ';' : ',';
}

/** RFC 4180 reader: quoted fields, doubled quotes, CRLF or LF, a leading BOM, ',' or ';' (detected). */
export function parseCsv(text, sep = detectSep(text)) {
  const src = text.replace(/^﻿/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') quoted = false; else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ''));
}

/* ---- rendering ---- */

const show = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v));
const humanKey = (k) => k.replace(/_/g, ' ');

/** The input as one readable line: "key: value; key: value". */
export function renderInput(input) {
  return Object.entries(input || {}).map(([k, v]) => `${humanKey(k)}: ${show(v)}`).join('; ');
}

/** The expected answer as one sentence. */
export function renderClaim(expect) {
  const parts = Object.entries(expect || {}).map(([k, v]) => `${humanKey(k)} is ${show(v)}`);
  return parts.length ? `The right answer: ${parts.join('; ')}.` : 'No expected answer recorded.';
}

/* ---- sampling ---- */

function prng(seed) {
  const b = createHash('sha256').update(String(seed)).digest();
  let a = b.readUInt32LE(0);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rand) {
  const x = list.slice();
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}

/**
 * Half random, half unsure (confidence low or disagrees_with_app), shuffled. prefer is an
 * optional set of row ids (a second rater disagreed with the draft): the unsure half takes
 * those first, then the other unsure rows. It only orders the sample; it never edits a row.
 * Without prefer the draw is the same as before.
 */
export function pickRows(pool, n, seed, prefer = null) {
  const rand = prng(seed);
  const want = Math.min(n, pool.length);
  const isUnsure = (r) => r.confidence === 'low' || r.disagrees_with_app === true;
  const first = prefer?.size ? shuffle(pool.filter((r) => prefer.has(r.id)), rand) : [];
  const unsure = [...first, ...shuffle(pool.filter((r) => isUnsure(r) && !(prefer?.size && prefer.has(r.id))), rand)];
  const picked = unsure.slice(0, Math.floor(want / 2));
  const taken = new Set(picked.map((r) => r.id));
  const rest = shuffle(pool.filter((r) => !taken.has(r.id)), rand);
  picked.push(...rest.slice(0, want - picked.length));
  return shuffle(picked, rand);
}

function noteLine(mode, fields) {
  if (mode === 'verify') return '# verdict: Right, Wrong or Irrelevant (not a fair test case). For Wrong, write the true value in correction. Leave a row blank to skip it.';
  const values = fields.fields[fields.label]?.values;
  return `# owner_label: ${values ? `one of ${values.join(', ')}` : 'your own answer'} (${fields.label}). verdict: Right = fair test case, Wrong = the input is unclear or broken, Irrelevant = not worth testing (removed). Leave a row blank to skip it.`;
}

/**
 * Build a sheet. Returns { csv, key, rows }. opts: { n, mode, seed, heldout, date,
 * relabel, prefer }. prefer: ids the unsure half takes first (see pickRows). relabel draws only rows the owner already labelled, for the blind
 * second pass behind the owner's self-agreement.
 */
export function makeSheet(surface, opts = {}) {
  const { n = 50, mode = 'blind', heldout = false, date = today(), relabel = false, dir = goldenDir(), sep = ';', prefer = null } = opts;
  if (![';', ','].includes(sep)) throw new Error(`sep must be ";" or ",", got ${sep}`);
  if (!['blind', 'verify'].includes(mode)) throw new Error(`mode must be blind or verify, got ${mode}`);
  if (relabel && mode !== 'blind') throw new Error('--relabel is a blind second pass: use --mode blind');
  const seed = opts.seed ?? `${date}-${surface}-${mode}`;
  const s = loadSurface(surface, dir);
  if (!s.set) throw new Error(`${surface}: no set.json`);
  let pool = [...s.set.rows, ...(heldout ? s.heldout?.rows || [] : [])];
  pool = relabel ? pool.filter((r) => r.owner?.values && !r.owner.relabel_values) : pool.filter((r) => !r.owner && !['verified', 'adjudicated', 'unverifiable'].includes(r.label));
  const picked = pickRows(pool, n, seed, prefer);
  const fields = surfaceFields(surface, dir);
  const cols = mode === 'verify' ? VERIFY_COLUMNS : BLIND_COLUMNS;
  const key = { surface, mode, date, seed: String(seed), relabel, codes: {} };
  // A guide: source names the behaviour rule, so a blind sheet never shows it; blind_hide (fields.json) drops input keys that give the answer away, such as a question type.
  const urlsOf = (r) => (Array.isArray(r.source_url) ? r.source_url : [r.source_url].filter(Boolean));
  const url = (r) => urlsOf(r).filter((u) => mode === 'verify' || !isGuideRef(u)).join(' ');
  const hide = new Set(mode === 'blind' ? fields.blind_hide || [] : []);
  const shown = (r) => Object.fromEntries(Object.entries(r.input || {}).filter(([k]) => !hide.has(k)));
  const body = picked.map((r, i) => {
    const code = `Q${String(i + 1).padStart(3, '0')}`;
    key.codes[code] = r.id;
    return mode === 'verify'
      ? [code, renderInput(r.input), renderClaim(r.expect), url(r), r.evidence, '', '', '']
      : [code, renderInput(shown(r)), url(r), '', '', ''];
  });
  const note = cols.map((c, i) => (i === 0 ? '#' : c === 'question_or_input' ? noteLine(mode, fields) : ''));
  key.sep = sep;
  return { csv: toCsv([cols, note, ...body], sep), key, rows: picked };
}

/** Write the sheet and its key under evals/golden/S/sheets/ (or opts.out). Never overwrites a filled sheet. */
export function writeSheet(surface, opts = {}) {
  const dir = opts.dir ?? goldenDir();
  const made = makeSheet(surface, { ...opts, dir });
  let csvPath = opts.out;
  if (!csvPath) {
    const folder = join(dir, surface, 'sheets');
    mkdirSync(folder, { recursive: true });
    const base = `${made.key.date}-${made.key.relabel ? 'relabel' : made.key.mode}`;
    csvPath = join(folder, `${base}.csv`);
    for (let i = 2; existsSync(csvPath); i++) csvPath = join(folder, `${base}-${i}.csv`);
  } else mkdirSync(dirname(csvPath), { recursive: true });
  const keyPath = csvPath.replace(/\.csv$/i, '') + '.key.json';
  writeFileSync(csvPath, made.csv);
  writeJson(keyPath, made.key);
  return { csvPath, keyPath, n: made.rows.length };
}

/* ---- reading the filled sheet back ---- */

const VERDICTS = { right: 'right', wrong: 'wrong', irrelevant: 'irrelevant' };

function ownerValue(spec, raw) {
  const t = String(raw).trim();
  if (spec.kind === 'number') { const x = Number(t.replace(',', '.')); return Number.isFinite(x) ? x : t; }
  return t;
}

export function appendIrrelevant(guidePath, line) {
  let text = existsSync(guidePath) ? readFileSync(guidePath, 'utf8') : '';
  if (!text.includes(IRRELEVANT_HEADING)) text = `${text.replace(/\s*$/, '')}\n\n${IRRELEVANT_HEADING}\n`;
  text = `${text.replace(/\s*$/, '')}\n${line}\n`;
  writeFileSync(guidePath, text);
}

/**
 * Apply a filled sheet. Right marks the row verified; Wrong keeps the draft and
 * stores the owner's value (row.owner) with owner_verdict wrong; Irrelevant
 * removes the row and notes it in GUIDE.md. Blank verdicts are skipped.
 * opts: { csvText, keyPath, key, date, dir }. Returns a summary with the agreement.
 */
export function applySheet(surface, opts = {}) {
  const dir = opts.dir ?? goldenDir();
  const date = opts.date ?? today();
  const key = opts.key ?? JSON.parse(readFileSync(opts.keyPath, 'utf8'));
  if (key.surface !== surface) throw new Error(`the key is for ${key.surface}, not ${surface}`);
  const table = parseCsv(opts.csvText);
  const head = table[0].map((h) => h.trim());
  const col = (name) => head.indexOf(name);
  for (const need of ['code', 'verdict']) if (col(need) < 0) throw new Error(`the sheet has no ${need} column`);
  const s = loadSurface(surface, dir);
  const fields = surfaceFields(surface, dir);
  const labelSpec = fields.fields[fields.label];
  const files = { dev: s.set, heldout: s.heldout };
  const touched = new Set();
  const sum = { right: 0, wrong: 0, irrelevant: 0, skipped: 0, unknown_code: 0, needs_label: 0, removed_heldout: 0 };
  const cell = (r, name) => (col(name) >= 0 ? (r[col(name)] ?? '').trim() : '');

  for (const r of table.slice(1)) {
    const code = cell(r, 'code');
    if (!code || code.startsWith('#')) continue;
    const verdict = VERDICTS[cell(r, 'verdict').toLowerCase()];
    if (!verdict) { sum.skipped++; continue; }
    const id = key.codes[code];
    const where = id ? ['dev', 'heldout'].find((k) => files[k]?.rows.some((x) => x.id === id)) : null;
    if (!where) { sum.unknown_code++; continue; }
    const rows = files[where].rows;
    const idx = rows.findIndex((x) => x.id === id);
    const row = rows[idx];
    const note = cell(r, 'note');
    touched.add(where);

    if (verdict === 'irrelevant') {
      if (key.relabel) { sum.skipped++; continue; }
      rows.splice(idx, 1);
      appendIrrelevant(s.guidePath, `- ${id}: ${note || 'no reason given'} (${date})`);
      sum.irrelevant++;
      if (where === 'heldout') sum.removed_heldout++;
      continue;
    }

    // What the owner says the answer is, per field path.
    const values = {};
    if (key.mode === 'blind') {
      const given = cell(r, 'owner_label');
      if (given) values[fields.label] = ownerValue(labelSpec, given);
      else if (!key.relabel && verdict === 'right') { sum.needs_label++; continue; }
    } else if (verdict === 'right') {
      for (const path of Object.keys(fields.fields)) { const v = getPath(row, path); if (v != null) values[path] = v; }
    } else {
      const fix = cell(r, 'correction');
      values[fields.label] = fix ? ownerValue(labelSpec, fix) : '(wrong, no correction)';
    }

    if (key.relabel) { row.owner = { ...row.owner, relabel_values: values }; sum[verdict]++; continue; }
    const agreeWithDraft = Object.entries(values).every(([p, v]) => agrees(fields.fields[p], getPath(row, p), v));
    const ok = verdict === 'right' && (key.mode === 'verify' || agreeWithDraft);
    row.owner = { verdict: ok ? 'right' : 'wrong', mode: key.mode, values, ...(cell(r, 'correction') ? { correction: cell(r, 'correction') } : {}), ...(note ? { note } : {}), at: date };
    if (ok) { row.label = 'verified'; row.verified_by = 'owner'; row.verified_on = date; delete row.owner_verdict; sum.right++; }
    else { row.label = 'draft'; row.verified_by = null; row.verified_on = null; row.owner_verdict = 'wrong'; sum.wrong++; }
  }

  for (const k of touched) writeJson(k === 'dev' ? s.setPath : s.heldoutPath, files[k]);
  const out = { ...sum, repinned: null };
  // A held-out change, a label change included, moves the pinned sha: bump the version.
  if (touched.has('heldout')) out.repinned = pinSurface(surface, dir);
  const all = [...(files.dev?.rows || []), ...(files.heldout?.rows || [])];
  const { drafts, owners } = ownerRowsFrom(all);
  out.agreement = agreement(drafts, owners, { fields: fields.fields });
  return out;
}

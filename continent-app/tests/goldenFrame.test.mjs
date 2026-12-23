/*
 * The golden frame (golden-labels program, wave 1): row validator, held-out
 * split and pin, agreement, check sheet, apply, and the results file.
 * No network. Anything that writes uses a temp copy of evals/golden
 * (CARTA_GOLDEN_DIR) or a temp results folder (CARTA_EVAL_OUT): the committed
 * files are never changed by a test.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cohenKappa } from '../scripts/eval/lib/kappa.mjs';
import { validateResult } from '../scripts/eval/lib/results.mjs';
import { guidelineSha, loadSurface, readJson, validateRow, validateSet, writeJson, listSurfaces } from '../scripts/eval/golden/lib/rows.mjs';
import { splitRows, readPins, heldoutSha, checkPin } from '../scripts/eval/golden/lib/split.mjs';
import { agreement, wilson } from '../scripts/eval/golden/lib/agreement.mjs';
import { applySheet, detectSep, makeSheet, parseCsv, toCsv, writeSheet } from '../scripts/eval/golden/lib/sheet.mjs';
import { buildGoldenResult, validateGolden, writeGoldenResult } from '../scripts/eval/golden/lib/golden-results.mjs';
import { run as runFrame } from '../scripts/eval/golden/adapters/golden-frame.mjs';
import { checkSurface } from '../scripts/eval/golden/cli.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(here, '..', '..');
const GOLDEN = join(REPO, 'evals', 'golden');
const CLI = join(here, '..', 'scripts', 'eval', 'golden', 'cli.mjs');

const temps = [];
function tempGolden() {
  const d = mkdtempSync(join(tmpdir(), 'golden-'));
  temps.push(d);
  cpSync(GOLDEN, d, { recursive: true });
  return d;
}
test.after(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });

const goodRow = () => ({ ...structuredClone(loadSurface('_selftest', GOLDEN).set.rows[0]) });
const realRow = () => ({
  ...goodRow(), id: 'real-row-0001', provenance: 'real', source_url: 'https://en.wikipedia.org/wiki/Porto', evidence: 'Porto has 231,000 people (2021).',
});

/* ---- the validator ---- */

test('validateRow accepts a good synthetic row and a good real row', () => {
  assert.deepEqual(validateRow(goodRow()).errors, []);
  assert.deepEqual(validateRow(realRow()).errors, []);
});

test('validateRow rejects each bad case', () => {
  const bad = (mutate, want) => {
    const r = realRow();
    mutate(r);
    const { errors } = validateRow(r);
    assert.ok(errors.some((e) => e.includes(want)), `expected an error containing "${want}", got ${JSON.stringify(errors)}`);
  };
  bad((r) => { delete r.why; }, 'why missing');
  bad((r) => { delete r.split; }, 'split missing');
  bad((r) => { r.label = 'maybe'; }, 'label must be one of');
  bad((r) => { r.relevance = 'rare'; }, 'relevance must be one of');
  bad((r) => { r.provenance = 'invented'; }, 'provenance must be one of');
  bad((r) => { r.slice = { country: 5 }; }, 'slice must be an object of string values');
  bad((r) => { r.guideline_sha = 'abc'; }, 'guideline_sha must be 12 hex');
  bad((r) => { r.confidence = 'high'; }, 'confidence must be one of');
  // A low-confidence draft may have no source (wave 2, an unsourced draft); any other row may not.
  bad((r) => { r.confidence = 'normal'; r.source_url = ''; }, 'source_url is empty');
  bad((r) => { r.evidence = ''; }, 'evidence is empty');
  bad((r) => { r.label = 'verified'; }, 'needs verified_by');
  bad((r) => { r.verified_by = 'owner'; r.verified_on = '2026-12-06'; }, 'must not have verified_by');
  bad((r) => { r.label = 'verified'; r.verified_by = 'owner'; r.verified_on = '06-12-2026'; }, 'verified_on must be');
  for (const url of ['https://viantra.app/place/porto', 'https://x.example/carta/porto', 'https://pub-1.r2.dev/places.json', 'https://x.example/app_data/p.json', 'https://x.example/continent-app/public/data.json']) {
    bad((r) => { r.source_url = [url]; }, "points at the project's own data");
  }
  const dup = validateSet({ surface: '_selftest', version: 1, about: 'x', rows: [goodRow(), goodRow()] }, { surface: '_selftest', dir: GOLDEN });
  assert.ok(dup.errors.some((e) => e.includes('duplicate id')));
});

test('a verified row with its owner fields is valid, and a stale guide sha is a warning', () => {
  const r = realRow();
  Object.assign(r, { label: 'verified', verified_by: 'owner', verified_on: '2026-12-06' });
  assert.deepEqual(validateRow(r, { guideSha: r.guideline_sha }).errors, []);
  const stale = validateRow(r, { guideSha: 'ffffffffffff' });
  assert.deepEqual(stale.errors, []);
  assert.equal(stale.warnings.length, 1);
});

test('validateSet reports the relevance mix and warns on a bad one', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ ...goodRow(), id: `mix-row-${i}`, relevance: i < 3 ? 'common' : i < 6 ? 'edge' : 'hard' }));
  const v = validateSet({ surface: '_selftest', version: 1, about: 'x', rows }, { surface: '_selftest', dir: GOLDEN });
  assert.equal(v.counts.relevance.common, 3);
  assert.ok(v.warnings.some((w) => w.includes('common is 30%')));
  assert.ok(v.warnings.some((w) => w.includes('edge is 30%')));
});

test('guidelineSha leaves out the Irrelevant rows section', () => {
  const d = tempGolden();
  const before = guidelineSha('_selftest', d);
  assert.match(before, /^[0-9a-f]{12}$/);
  writeFileSync(join(d, '_selftest', 'GUIDE.md'), `${readFileSync(join(d, '_selftest', 'GUIDE.md'), 'utf8')}- some-id: no reason given (2026-12-06)\n`);
  assert.equal(guidelineSha('_selftest', d), before);
});

test('every committed golden set is valid and every selftest row has the current guide sha', () => {
  for (const surface of listSurfaces(GOLDEN)) {
    const r = checkSurface(surface, GOLDEN);
    assert.deepEqual(r.errors, [], `${surface}: ${r.errors.join('; ')}`);
  }
  assert.equal(checkSurface('_selftest', GOLDEN).counts.stale, 0);
});

/* ---- split ---- */

const sample = () => Array.from({ length: 24 }, (_, i) => ({ id: `split-row-${String(i).padStart(2, '0')}`, split: 'dev', slice: { country: ['PT', 'ES', 'FR'][i % 3] } }));

test('splitRows is deterministic and does not depend on input order', () => {
  const a = splitRows(sample());
  const b = splitRows(sample().reverse());
  assert.deepEqual(a.heldout.map((r) => r.id).sort(), b.heldout.map((r) => r.id).sort());
  assert.deepEqual(splitRows(sample()).heldout, a.heldout);
});

test('splitRows is stratified: round(share * n) per stratum, at least one for 4 or more', () => {
  const { heldout, dev } = splitRows(sample(), { share: 0.2, by: ['country'] });
  for (const cc of ['PT', 'ES', 'FR']) assert.equal(heldout.filter((r) => r.slice.country === cc).length, Math.round(0.2 * 8));
  assert.equal(heldout.length + dev.length, 24);
  const small = [...sample().slice(0, 4).map((r) => ({ ...r, slice: { country: 'PT' } }))];
  assert.equal(splitRows(small, { share: 0.05 }).heldout.length, 1);
  const three = small.slice(0, 3);
  assert.equal(splitRows(three, { share: 0.05 }).heldout.length, 0);
});

test('splitRows is sticky: a held-out row never goes back to dev', () => {
  const rows = sample();
  const first = splitRows(rows).heldout.map((r) => r.id);
  // Mark a row that the split would not pick as held-out, and grow the set.
  const extra = rows.find((r) => !first.includes(r.id));
  const grown = [...rows.map((r) => (r.id === extra.id ? { ...r, split: 'heldout' } : r)), ...Array.from({ length: 6 }, (_, i) => ({ id: `split-new-${i}`, split: 'dev', slice: { country: 'PT' } }))];
  const out = splitRows(grown);
  assert.ok(out.heldout.some((r) => r.id === extra.id));
  const again = splitRows([...out.dev, ...out.heldout]);
  assert.deepEqual(again.heldout.map((r) => r.id).sort(), out.heldout.map((r) => r.id).sort());
});

test('the held-out pin: every heldout.json matches pins.json', () => {
  const pins = readPins(GOLDEN);
  const dirs = readdirSync(GOLDEN).filter((n) => existsSync(join(GOLDEN, n, 'heldout.json')));
  assert.ok(dirs.length >= 7);
  for (const s of dirs) {
    assert.ok(pins[s], `held-out set ${s} is not pinned`);
    assert.equal(heldoutSha(s, GOLDEN), pins[s].heldout_sha256, `held-out set ${s} changed without a version bump: bump pins.json version and re-pin`);
    assert.equal(checkPin(s, GOLDEN), null);
  }
});

test('the pin check fails with the version-bump message when heldout.json changes', () => {
  const d = tempGolden();
  const p = join(d, '_selftest', 'heldout.json');
  const h = readJson(p);
  h.rows[0].why = 'edited';
  writeJson(p, h);
  assert.match(checkPin('_selftest', d), /held-out set _selftest changed without a version bump: bump pins.json version and re-pin/);
});

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) yield* walk(p);
    else if (st.size < 2_000_000 && /\.(m?[jt]sx?|json|md|ya?ml|sql|css|html|txt)$/.test(name)) yield p;
  }
}

test('no app code, function, prompt or edge function names a held-out row id', () => {
  const ids = [];
  for (const s of readdirSync(GOLDEN).filter((n) => existsSync(join(GOLDEN, n, 'heldout.json')))) {
    for (const r of readJson(join(GOLDEN, s, 'heldout.json')).rows) if (r.id.length >= 8) ids.push(r.id);
  }
  const roots = [['continent-app', 'src'], ['continent-app', 'functions'], ['prompts'], ['supabase', 'functions']].map((p) => join(REPO, ...p)).filter(existsSync);
  const hits = [];
  if (ids.length) for (const root of roots) for (const f of walk(root)) {
    const text = readFileSync(f, 'utf8');
    for (const id of ids) if (text.includes(id)) hits.push(`${f}: ${id}`);
  }
  assert.deepEqual(hits, []);
});

/* ---- agreement ---- */

test('agreement: category kappa matches cohenKappa, from 20 rows', () => {
  const cats = ['a', 'b', 'c'];
  const draft = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, expect: { label: cats[i % 3] } }));
  const owner = draft.map((d, i) => ({ id: d.id, values: { 'expect.label': i % 10 === 0 ? 'b' : d.expect.label } }));
  const a = agreement(draft, owner, { fields: { 'expect.label': { kind: 'category' } } });
  const want = cohenKappa(draft.map((d, i) => [d.expect.label, owner[i].values['expect.label']]));
  assert.equal(a.status, 'ok');
  assert.equal(a.fields['expect.label'].kappa, want.kappa);
  assert.deepEqual(a.fields['expect.label'].ci95_kappa, want.ci95);
  assert.equal(a.matched, 30);
  assert.equal(a.fields['expect.label'].agree, 30 - draft.filter((d, i) => i % 10 === 0 && d.expect.label !== 'b').length);
  assert.equal(a.decision, a.kappa >= 0.8 ? 'gate_ok' : a.kappa >= 0.6 ? 'gate_with_fixes' : 'ill_defined');
});

test('agreement: numbers use the tolerance and a Wilson interval, and carry no kappa', () => {
  const draft = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}`, expect: { price: 100 } }));
  // 114 is inside 15% of 100, 120 is outside.
  const owner = draft.map((d, i) => ({ id: d.id, values: { 'expect.price': i < 7 ? 114 : 120 } }));
  const a = agreement(draft, owner, { fields: { 'expect.price': { kind: 'number', rel: 0.15 } } });
  const f = a.fields['expect.price'];
  assert.equal(f.agree, 7);
  assert.equal(f.kappa, null);
  assert.equal(f.agreement, 0.7);
  assert.deepEqual(f.ci95_agreement, wilson(7, 10));
  assert.ok(f.ci95_agreement[0] < 0.7 && f.ci95_agreement[1] > 0.7);
  const abs = agreement(draft, owner, { fields: { 'expect.price': { kind: 'number', abs: 25 } } });
  assert.equal(abs.fields['expect.price'].agree, 10);
});

test('agreement: fewer than 20 rows gives a null kappa with a note, and no owner rows says so', () => {
  const draft = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, expect: { label: i % 2 ? 'a' : 'b' } }));
  const owner = draft.map((d) => ({ id: d.id, values: { 'expect.label': d.expect.label } }));
  const a = agreement(draft, owner, { fields: { 'expect.label': { kind: 'category' } } });
  assert.equal(a.fields['expect.label'].kappa, null);
  assert.equal(a.fields['expect.label'].note, 'fewer than 20 owner rows');
  assert.equal(a.decision, null);
  assert.equal(a.fields['expect.label'].agreement, 1);
  assert.deepEqual(agreement(draft, [], { fields: { 'expect.label': { kind: 'category' } } }), { status: 'no owner rows yet', drafted: 12, owner_rows: 0 });
});

test('agreement: the three decisions and owner self-agreement', () => {
  const cats = ['a', 'b'];
  const draft = Array.from({ length: 40 }, (_, i) => ({ id: `d${i}`, expect: { label: cats[i % 2] } }));
  const fields = { 'expect.label': { kind: 'category' } };
  const flip = (n) => draft.map((d, i) => ({ id: d.id, values: { 'expect.label': i < n ? (d.expect.label === 'a' ? 'b' : 'a') : d.expect.label } }));
  assert.equal(agreement(draft, flip(0), { fields }).decision, 'gate_ok');
  assert.equal(agreement(draft, flip(5), { fields }).decision, 'gate_with_fixes');
  assert.equal(agreement(draft, flip(14), { fields }).decision, 'ill_defined');
  const first = flip(0);
  const again = Array.from({ length: 4 }, (_, i) => ({ id: `d${i}`, relabel: true, values: { 'expect.label': i === 0 ? 'b' : first[i].values['expect.label'] } }));
  const s = agreement(draft, [...first, ...again], { fields }).self_agreement;
  assert.equal(s.n, 4);
  assert.equal(s.agreement, 0.75, 'one of the four relabels differs from the first label');
  assert.equal(s.kappa, null, 'fewer than 20 relabelled rows');
});

/* ---- the sheet ---- */

function withEvidence(d) {
  const p = join(d, '_selftest', 'set.json');
  const set = readJson(p);
  set.rows.forEach((r, i) => { r.evidence = `EVIDENCE-TEXT-${i}`; r.source_url = `https://example.org/source/${i}`; r.provenance = 'drafted'; });
  writeJson(p, set);
}

test('csv round trip keeps quotes, commas and line breaks, with BOM and CRLF', () => {
  const rows = [['a', 'b'], ['x, y', 'say "hi"\nnext']];
  const text = toCsv(rows);
  assert.ok(text.startsWith('﻿'));
  assert.ok(text.includes('\r\n'));
  assert.deepEqual(parseCsv(text), rows);
});

test('blind sheet never shows the claim, evidence or draft label; verify sheet does', () => {
  const d = tempGolden();
  withEvidence(d);
  const blind = makeSheet('_selftest', { n: 9, mode: 'blind', seed: 's1', dir: d, date: '2026-12-06' });
  const verify = makeSheet('_selftest', { n: 9, mode: 'verify', seed: 's1', dir: d, date: '2026-12-06' });
  assert.ok(!blind.csv.includes('EVIDENCE-TEXT'));
  assert.ok(!blind.csv.includes('The right answer'));
  assert.ok(!blind.csv.includes('claude-code'));
  assert.ok(blind.csv.includes('https://example.org/source/'));
  assert.ok(blind.csv.includes('owner_label'));
  assert.ok(verify.csv.includes('EVIDENCE-TEXT'));
  assert.ok(verify.csv.includes('The right answer'));
  assert.ok(!verify.csv.includes('claude-code'));
  assert.ok(!/heldout|confidence/.test(verify.csv + blind.csv));
  assert.ok(blind.csv.startsWith('﻿code;'));
  assert.equal(blind.rows.length, 9);
  assert.ok(blind.rows.every((r) => r.split === 'dev'), 'only dev rows without --heldout');
  assert.deepEqual(makeSheet('_selftest', { n: 9, mode: 'blind', seed: 's1', dir: d, date: '2026-12-06' }).csv, blind.csv);
});

test('a sheet is half unsure rows and carries a key file the owner never needs', () => {
  const d = tempGolden();
  const set = readJson(join(d, '_selftest', 'set.json'));
  set.rows.forEach((r, i) => { if (i < 4) r.confidence = 'low'; else delete r.confidence; });
  writeJson(join(d, '_selftest', 'set.json'), set);
  const made = makeSheet('_selftest', { n: 4, mode: 'verify', seed: 'x', dir: d });
  assert.equal(made.rows.filter((r) => r.confidence === 'low').length, 2);
  const out = writeSheet('_selftest', { n: 4, mode: 'verify', dir: d, date: '2026-12-06' });
  assert.ok(out.csvPath.endsWith('2026-12-06-verify.csv'));
  const key = readJson(out.keyPath);
  assert.equal(Object.keys(key.codes).length, 4);
});

function fill(csvText, byId, key, columns) {
  const table = parseCsv(csvText);
  const head = table[0];
  const idOf = Object.fromEntries(Object.entries(key.codes).map(([c, id]) => [id, c]));
  for (const [id, cells] of Object.entries(byId)) {
    const row = table.find((r) => r[0] === idOf[id]);
    for (const [name, v] of Object.entries(cells)) row[head.indexOf(name)] = v;
  }
  return toCsv(table, detectSep(csvText));
}

test('apply: Right verifies, Wrong keeps the draft with the owner value, Irrelevant removes the row', () => {
  const d = tempGolden();
  const setBefore = readJson(join(d, '_selftest', 'set.json'));
  const made = makeSheet('_selftest', { n: 12, mode: 'verify', seed: 'a', dir: d, date: '2026-12-06', heldout: true });
  const ids = made.rows.map((r) => r.id);
  const devIds = made.rows.filter((r) => r.split === 'dev').map((r) => r.id);
  const heldIds = made.rows.filter((r) => r.split === 'heldout').map((r) => r.id);
  const [right, wrong, gone] = devIds;
  const csv = fill(made.csv, {
    [right]: { verdict: 'Right' },
    [wrong]: { verdict: 'wrong', correction: '99', note: 'not even close' },
    [gone]: { verdict: 'Irrelevant', note: 'duplicate of another row' },
    [heldIds[0]]: { verdict: 'Irrelevant', note: 'ambiguous' },
  }, made.key);
  const pinBefore = readPins(d)._selftest;
  const out = applySheet('_selftest', { csvText: csv, key: made.key, dir: d, date: '2026-12-06' });
  assert.equal(out.right, 1);
  assert.equal(out.wrong, 1);
  assert.equal(out.irrelevant, 2);
  assert.equal(out.skipped, ids.length - 4);

  const set = readJson(join(d, '_selftest', 'set.json'));
  const byId = Object.fromEntries(set.rows.map((r) => [r.id, r]));
  assert.equal(byId[right].label, 'verified');
  assert.equal(byId[right].verified_by, 'owner');
  assert.equal(byId[right].verified_on, '2026-12-06');
  assert.equal(byId[wrong].label, 'draft');
  assert.equal(byId[wrong].owner_verdict, 'wrong');
  assert.equal(byId[wrong].owner.values['expect.double'], 99);
  assert.equal(byId[wrong].owner.correction, '99');
  assert.equal(byId[wrong].expect.double, setBefore.rows.find((r) => r.id === wrong).expect.double, 'the draft is kept');
  assert.equal(byId[gone], undefined);
  assert.equal(set.rows.length, setBefore.rows.length - 1);
  assert.deepEqual(validateSet(set, { surface: '_selftest', heldout: readJson(join(d, '_selftest', 'heldout.json')), dir: d }).errors, []);

  const guide = readFileSync(join(d, '_selftest', 'GUIDE.md'), 'utf8');
  assert.ok(guide.includes(`- ${gone}: duplicate of another row (2026-12-06)`));
  assert.ok(guide.includes(`- ${heldIds[0]}: ambiguous (2026-12-06)`));
  assert.ok(guide.indexOf('## Irrelevant rows') < guide.indexOf(`- ${gone}:`));

  // Removing a held-out row bumps the pin and the result says so; the pin check then passes.
  assert.equal(out.repinned.version, pinBefore.version + 1);
  assert.equal(readPins(d)._selftest.rows, pinBefore.rows - 1);
  assert.equal(checkPin('_selftest', d), null);
  assert.equal(byId[right].owner.mode, 'verify');
  assert.equal(out.agreement.status, 'no owner rows yet', 'a verify sheet is anchored by the claim: it never feeds agreement');
});

test('apply: a verify sheet marked all Right verifies rows but gives no agreement', () => {
  const d = tempGolden();
  const made = makeSheet('_selftest', { n: 9, mode: 'verify', seed: 'v', dir: d, date: '2026-12-06' });
  const all = Object.fromEntries(made.rows.map((r) => [r.id, { verdict: 'Right' }]));
  const out = applySheet('_selftest', { csvText: fill(made.csv, all, made.key), key: made.key, dir: d, date: '2026-12-06' });
  assert.equal(out.right, 9);
  assert.equal(out.agreement.status, 'no owner rows yet');
  assert.equal(readJson(join(d, '_selftest', 'set.json')).rows.filter((r) => r.label === 'verified').length, 9);
});

test('apply reads a semicolon sheet (Excel nl-BE) the same as a comma sheet', () => {
  const run = (sep) => {
    const d = tempGolden();
    const made = makeSheet('_selftest', { n: 12, mode: 'verify', seed: 'sep', dir: d, date: '2026-12-06', heldout: true, sep });
    assert.equal(made.csv.slice(1).split('\r\n')[0], sep === ';' ? 'code;question_or_input;claim;source_url;evidence;verdict;correction;note' : 'code,question_or_input,claim,source_url,evidence,verdict,correction,note');
    const devIds = made.rows.filter((r) => r.split === 'dev').map((r) => r.id);
    const csv = fill(made.csv, { [devIds[0]]: { verdict: 'Right' }, [devIds[1]]: { verdict: 'Wrong', correction: '99; or so, "maybe"' }, [devIds[2]]: { verdict: 'Irrelevant', note: 'dup' } }, made.key);
    assert.equal(csv.split('\r\n')[0].includes(sep), true);
    const out = applySheet('_selftest', { csvText: csv, key: made.key, dir: d, date: '2026-12-06' });
    return { out: { right: out.right, wrong: out.wrong, irrelevant: out.irrelevant }, set: readJson(join(d, '_selftest', 'set.json')).rows.map((r) => [r.id, r.label, r.owner?.correction]) };
  };
  const semi = run(';');
  assert.deepEqual(semi.out, { right: 1, wrong: 1, irrelevant: 1 });
  assert.ok(semi.set.some(([, , c]) => c === '99; or so, "maybe"'));
  assert.deepEqual(run(','), semi);
  assert.deepEqual(parseCsv('a;b\r\n"x;y";z\r\n'), [['a', 'b'], ['x;y', 'z']]);
  assert.deepEqual(parseCsv('a,b;c\r\n1,2;3\r\n')[0], ['a', 'b;c']);
});

test('a CRLF checkout (autocrlf) still passes check: pin and guideline sha are line-ending independent', () => {
  const d = tempGolden();
  for (const f of ['heldout.json', 'set.json', 'GUIDE.md']) {
    const p = join(d, '_selftest', f);
    writeFileSync(p, readFileSync(p, 'utf8').replace(/\r?\n/g, '\r\n'));
  }
  assert.equal(checkPin('_selftest', d), null);
  assert.equal(checkSurface('_selftest', d).counts.stale, 0);
  assert.deepEqual(checkSurface('_selftest', d).errors, []);
  assert.equal(guidelineSha('_selftest', d), guidelineSha('_selftest', GOLDEN));
  assert.ok(readFileSync(join(GOLDEN, 'ask', '..', '.gitattributes'), 'utf8').includes('*.json text eol=lf'));
});

test('the own-source check matches hosts and path segments, not substrings', () => {
  const ok = (u) => assert.deepEqual(validateRow({ ...realRow(), source_url: u }).errors, [], u);
  const no = (u) => assert.ok(validateRow({ ...realRow(), source_url: u }).errors.some((e) => e.includes('own data')), u);
  ok('https://en.wikipedia.org/wiki/Cartagena');
  ok('https://www.cartagena.es/turismo');
  ok(['https://en.wikipedia.org/wiki/Cartagena,_Spain', 'https://www.wikidata.org/wiki/Q15088']);
  no('https://viantra.app/place/porto');
  no('https://app.carta.travel/x');
  no('https://pub-1.r2.dev/places.json');
  no('https://example.org/data/app_data/p.json');
  no('https://example.org/continent-app/public/data.json');
  no('https://example.org/carta/porto');
  no('https://example.org/viantra.json');
});

test('apply: a blank verdict is skipped, and a blind sheet verifies only when the owner label matches', () => {
  const d = tempGolden();
  const made = makeSheet('_selftest', { n: 4, mode: 'blind', seed: 'b', dir: d, date: '2026-12-06' });
  const [a, b, c] = made.rows;
  const csv = fill(made.csv, {
    [a.id]: { verdict: 'Right', owner_label: String(a.expect.double) },
    [b.id]: { verdict: 'Right', owner_label: String(b.expect.double + 5) },
    [c.id]: { owner_label: '1' },
  }, made.key);
  const out = applySheet('_selftest', { csvText: csv, key: made.key, dir: d, date: '2026-12-06' });
  const set = readJson(join(d, '_selftest', 'set.json'));
  const row = (id) => set.rows.find((r) => r.id === id);
  assert.equal(row(a.id).label, 'verified');
  assert.equal(row(b.id).label, 'draft');
  assert.equal(row(b.id).owner_verdict, 'wrong');
  assert.equal(row(c.id).owner, undefined);
  assert.equal(out.skipped, 2);
  assert.equal(out.agreement.matched, 2);
});

test('apply never touches the committed files (the temp copy is separate)', () => {
  assert.equal(readJson(join(GOLDEN, '_selftest', 'set.json')).rows.length, 9);
  assert.ok(!existsSync(join(GOLDEN, '_selftest', 'sheets')));
});

/* ---- results ---- */

test('the selftest adapter gives a valid carta-eval/1 result with the known worst slice', async () => {
  const r = await runFrame({ dir: GOLDEN });
  assert.deepEqual(validateResult(r), []);
  assert.deepEqual(validateGolden(r), []);
  assert.equal(r.eval, 'golden-frame');
  assert.equal(r.kind, 'data');
  const g = r.golden;
  assert.equal(g.format, 'viantra-golden/1');
  assert.equal(g.score.value, 0.6667, 'dev score 6 of 9');
  assert.equal(g.n.rows, 12);
  assert.equal(g.n.dev, 9);
  assert.equal(g.n.heldout, 3);
  assert.equal(g.n.scored, 9);
  assert.equal(g.worst_slice.key, 'country=ES');
  assert.equal(g.worst_slice.score, 0);
  assert.equal(g.worst_slice.n, 3);
  assert.deepEqual(g.slices.map((s) => s.score), [...g.slices.map((s) => s.score)].sort((x, y) => x - y));
  assert.ok(g.slices.every((s) => s.n >= 3));
  assert.equal(g.provenance.synthetic, 12);
  assert.equal(g.real_share, 0);
  assert.equal(g.verified_share, 0);
  assert.equal(g.heldout_score, 0.6667);
  assert.equal(g.agreement, null);
  assert.ok(g.failures.length >= 3 && g.failures.every((f) => f.category === 'wrong in region ES'));
  assert.match(g.set_sha256, /^[0-9a-f]{64}$/);
});

test('validateGolden rejects a malformed block', async () => {
  const r = await runFrame({ dir: GOLDEN });
  const broke = structuredClone(r);
  broke.golden.worst_slice = { key: 'country=FR', n: 3, score: 1 };
  broke.golden.n.dev = 5;
  broke.golden.format = 'other';
  const bad = validateGolden(broke);
  assert.ok(bad.some((b) => b.includes('worst_slice')));
  assert.ok(bad.some((b) => b.includes('dev plus heldout')));
  assert.ok(bad.some((b) => b.includes('format')));
  assert.deepEqual(validateGolden({ schema: 'carta-eval/1' }), ['golden block missing']);
});

test('writeGoldenResult writes the latest file and the errors file to a temp folder, and no history', async () => {
  const out = mkdtempSync(join(tmpdir(), 'golden-out-'));
  temps.push(out);
  const r = await runFrame({ dir: GOLDEN });
  const w = writeGoldenResult(r, out);
  assert.equal(w.file, join(out, 'latest', 'golden-frame.json'));
  const written = JSON.parse(readFileSync(w.file, 'utf8'));
  assert.deepEqual(validateResult(written), []);
  assert.deepEqual(validateGolden(written), []);
  assert.equal(written.golden.errors_file, 'golden-errors/_selftest.md');
  const md = readFileSync(w.errors, 'utf8');
  assert.ok(md.includes('| id | split | category |'));
  assert.ok(md.includes('wrong in region ES'));
  assert.ok(!existsSync(join(out, 'history.jsonl')), 'writeGoldenResult must not append to history.jsonl');
});

test('an empty surface gives a skipped result that is still valid', () => {
  // A temp copy with an empty ask set: the committed ask surface is filled (wave 2).
  const d = tempGolden();
  for (const f of ['set.json', 'heldout.json']) writeJson(join(d, 'ask', f), { surface: 'ask', version: 1, about: 'x', rows: [] });
  const r = buildGoldenResult({ surface: 'ask', dir: d, eval: 'golden-ask', title: 'Ask golden', score: { key: 'x', label: 'x', higher_is_better: true } });
  assert.equal(r.status, 'skipped');
  assert.deepEqual(validateResult(r), []);
  assert.deepEqual(validateGolden(r), []);
  assert.equal(r.golden.worst_slice, null);
  assert.equal(r.golden.verified_share, null);
});

/* ---- the command line ---- */

test('cli check passes on the committed sets, and run golden-frame writes only to CARTA_EVAL_OUT', () => {
  const env = { ...process.env, CARTA_GOLDEN_DIR: GOLDEN };
  const check = spawnSync(process.execPath, [CLI, 'check'], { env, encoding: 'utf8' });
  assert.equal(check.status, 0, check.stdout + check.stderr);
  const out = mkdtempSync(join(tmpdir(), 'golden-cli-'));
  temps.push(out);
  const run = spawnSync(process.execPath, [CLI, 'run', '_selftest', '--write'], { env: { ...env, CARTA_EVAL_OUT: out }, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.ok(existsSync(join(out, 'latest', 'golden-frame.json')));
  assert.ok(existsSync(join(out, 'golden-errors', '_selftest.md')));
  assert.ok(!existsSync(join(out, 'history.jsonl')));
});

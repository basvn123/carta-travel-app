/*
 * The booking golden set (golden-labels program, wave 5): about 200 synthetic booking documents
 * with exact gold fields, the held-out pin, the gold self-check (every gold value is printed in its
 * document, every link is on a .example domain), the golden-booking adapter with its two self
 * tests (perfect answers score 1.0, planted faults fail the proposed gate), the owner's verify
 * sheet and the generated README. No network, no model. Anything that writes uses a temp copy of
 * evals/golden (CARTA_GOLDEN_DIR) or a temp results folder.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateResult } from '../scripts/eval/lib/results.mjs';
import { loadSurface, readJson } from '../scripts/eval/golden/lib/rows.mjs';
import { checkPin } from '../scripts/eval/golden/lib/split.mjs';
import { applySheet, parseCsv } from '../scripts/eval/golden/lib/sheet.mjs';
import { validateGolden, writeGoldenResult } from '../scripts/eval/golden/lib/golden-results.mjs';
import { checkSurface } from '../scripts/eval/golden/cli.mjs';
import { GATE, matchGold, run, scoreRow, selfAnswers } from '../scripts/eval/golden/adapters/golden-booking.mjs';
import { RECIPES, SEED, generateDocs, goldProblems, plan } from '../scripts/eval/golden/booking/generate.mjs';
import { handwritten } from '../scripts/eval/golden/booking/handwritten.mjs';
import { RATES, datesIn, emailsIn, isExampleUrl, numbersIn, toEur, unreachable, urlsIn } from '../scripts/eval/golden/booking/lib.mjs';
import { errorsMarkdown, main as reportMain, readmeMarkdown } from '../scripts/eval/golden/booking/report.mjs';
import { makeBookingSheet, renderExpected } from '../scripts/eval/golden/booking/sheet.mjs';
import { EVALS, GOLDEN_EVALS, runOne } from '../scripts/eval/run.mjs';
import { writeFileSync } from 'node:fs';

const here = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(here, '..', '..');
const GOLDEN = join(REPO, 'evals', 'golden');

const temps = [];
const tempDir = (name) => { const d = mkdtempSync(join(tmpdir(), name)); temps.push(d); return d; };
function tempGolden() { const d = tempDir('golden-booking-'); cpSync(GOLDEN, d, { recursive: true }); return d; }
test.after(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });

const bk = loadSurface('booking', GOLDEN);
const rows = [...bk.set.rows, ...bk.heldout.rows];
const share = (n) => n / rows.length;
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

/* ---- the set ---- */

test('the booking set validates, has about 200 documents, every row is a synthetic draft in the shipped shape', () => {
  const r = checkSurface('booking', GOLDEN);
  assert.deepEqual(r.errors, []);
  assert.equal(r.counts.stale, 0, 'every row carries the current guide sha');
  assert.ok(rows.length >= 190 && rows.length <= 220, `${rows.length} rows`);
  assert.equal(new Set(rows.map((x) => x.id)).size, rows.length);
  for (const x of rows) {
    assert.equal(x.provenance, 'synthetic');
    assert.equal(x.label, 'draft');
    assert.equal(x.drafted_by, 'claude-code 2026-12-06');
    assert.deepEqual(x.source_url, []);
    assert.equal(x.evidence, '');
    assert.ok(['email', 'pdf-text'].includes(x.input.format) && x.input.format === x.slice.format);
    assert.ok(['en', 'nl', 'de', 'fr', 'es', 'it'].includes(x.input.lang) && x.input.lang === x.slice.language);
    assert.ok(x.input.text.length > 80 && x.input.context.groupSize >= 1 && x.input.context.stops.length >= 1);
    assert.ok(Array.isArray(x.expect.bookings) && Array.isArray(x.expect.activities));
    for (const b of x.expect.bookings) {
      assert.deepEqual(Object.keys(b), ['kind', 'title', 'city', 'code', 'eur', 'amount', 'currency', 'link', 'date']);
      assert.ok(['flight_out', 'flight_home', 'flight', 'stay', 'car', 'transfer', 'activity', 'other'].includes(b.kind), b.kind);
    }
    assert.ok(x.why.length > 10);
  }
});

test('the mix: 40 percent English and about 12 percent each other language, every kind, both formats, nine currencies, 60/30/10 relevance', () => {
  const lang = (l) => rows.filter((x) => x.input.lang === l).length;
  assert.ok(share(lang('en')) >= 0.37 && share(lang('en')) <= 0.43, `en ${share(lang('en'))}`);
  for (const l of ['nl', 'de', 'fr', 'es', 'it']) assert.ok(share(lang(l)) >= 0.1 && share(lang(l)) <= 0.14, `${l} ${share(lang(l))}`);
  const kinds = new Set(rows.map((x) => x.slice.kind));
  for (const k of ['flight_out', 'flight_home', 'stay', 'transfer', 'car', 'activity', 'other', 'none', 'itinerary']) assert.ok(kinds.has(k), `no ${k} document`);
  assert.ok(rows.filter((x) => x.input.format === 'pdf-text').length >= 30 && rows.filter((x) => x.input.format === 'email').length >= 100);
  assert.deepEqual(new Set(rows.map((x) => x.slice.currency)), new Set(['EUR', 'GBP', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'none']));
  const rel = (k) => share(rows.filter((x) => x.relevance === k).length);
  assert.ok(rel('common') >= 0.55 && rel('common') <= 0.65, `common ${rel('common')}`);
  assert.ok(rel('hard') >= 0.25 && rel('hard') <= 0.35, `hard ${rel('hard')}`);
  assert.ok(rel('edge') >= 0.07 && rel('edge') <= 0.13, `edge ${rel('edge')}`);
  assert.equal(RECIPES.reduce((a, [, n]) => a + n, 0), 160);
  assert.equal(plan().length, 160);
});

test('the shapes the brief asks for are all there', () => {
  const two = rows.filter((x) => x.expect.bookings.length === 2);
  assert.ok(two.some((x) => x.expect.bookings[0].kind === 'flight_out' && x.expect.bookings[1].kind === 'flight_home' && x.expect.bookings[0].code === x.expect.bookings[1].code), 'both legs in one document with one code');
  assert.ok(two.some((x) => x.expect.bookings.some((b) => b.kind === 'stay') && x.expect.bookings.some((b) => b.kind === 'activity')), 'a stay and an activity in one forwarded mail');
  assert.ok(rows.some((x) => x.input.context.groupSize >= 4 && x.expect.bookings[0]?.kind === 'flight_out'), 'a multi-passenger flight');
  assert.ok(rows.some((x) => /via [A-Z]{3}$/.test(x.expect.bookings[0]?.title || '')), 'a connection');
  assert.ok(rows.some((x) => x.expect.bookings.length === 0 && x.expect.activities.length === 0 && /cancel|annul|storn|geannuleerd|cancelad|annullat/i.test(x.input.text)), 'a cancelled booking');
  assert.ok(rows.some((x) => x.expect.bookings.length === 0 && x.expect.activities.length === 0 && !/cancel|annul|storn|geannuleerd|cancelad|annullat/i.test(x.input.text)), 'a newsletter or marketing mail');
  assert.ok(rows.some((x) => x.expect.bookings.length === 0 && x.expect.activities.length > 0), 'an itinerary with suggestions only');
  assert.ok(rows.some((x) => x.expect.bookings[0]?.kind === 'other' && x.expect.bookings[0].city === ''), 'a rail pass');
  assert.ok(rows.some((x) => /^0\d{3} \d{3} \d{3}$/.test(x.expect.bookings[0]?.code || '') && /\b0\d{3,4} 555 \d{3,4}\b/.test(x.input.text)), 'a code shaped like a phone number next to a helpline');
  assert.ok(rows.some((x) => /Forwarded|Doorgestuurd|Weitergeleitete|transféré|reenviado|inoltrato/.test(x.input.text)), 'a forwarded message');
  assert.ok(rows.some((x) => x.expect.bookings.some((b) => !b.link) && urlsIn(x.input.text).length > 0), 'a document with links that are not the manage link');
  assert.ok(rows.some((x) => x.expect.bookings.some((b) => b.currency && b.currency !== 'EUR') && /\d\.\d{3},\d{2}|\d{1,3}(\s| )\d{3},\d{2}/.test(x.input.text)), 'a local number format');
  assert.deepEqual(handwritten(GOLDEN).map((d) => d.id), Array.from({ length: 40 }, (_, i) => `hw${String(i + 1).padStart(2, '0')}`));
  assert.equal(rows.filter((x) => x.id.startsWith('booking-hw')).length, 40);
});

test('the templates vary: every text is different, labels and openings vary inside one language', () => {
  assert.equal(new Set(rows.map((x) => x.input.text)).size, rows.length);
  const tmpl = rows.filter((x) => x.id.startsWith('booking-t') && x.input.lang === 'en' && x.input.format === 'email' && x.expect.bookings.length);
  const labels = new Set(tmpl.map((x) => (/^(?:.*\n)*?((?:Booking reference|Confirmation number|Reservation code|Your reference|PNR))/.exec(x.input.text) || [])[1]).filter(Boolean));
  assert.ok(labels.size >= 4, `${labels.size} different reference labels`);
  const openings = new Set(tmpl.map((x) => x.input.text.split('\n').find((l) => l.trim())?.replace(/[A-Za-z0-9]+$/, '').slice(0, 14)));
  assert.ok(openings.size >= 3);
  const noise = (re) => tmpl.filter((x) => re.test(x.input.text)).length;
  assert.ok(noise(/Unsubscribe|email preferences/) >= 3 && noise(/Customer service/) >= 3 && noise(/click\./) >= 3, 'footers and tracking links come and go');
  const stops = new Set(rows.map((x) => x.input.context.stops.length));
  assert.ok(stops.size >= 2, 'one stop and several');
});

test('the generator is deterministic: the same seed draws exactly the committed template documents', () => {
  const { docs, log } = generateDocs(SEED);
  assert.equal(docs.length, 160);
  const byId = new Map(rows.map((x) => [x.id, x]));
  for (const d of docs) {
    const r = byId.get(d.id);
    assert.ok(r, `${d.id} missing from the set`);
    assert.equal(r.input.text, d.text, `${d.id} text differs from a fresh draw`);
    assert.deepEqual(r.expect, d.gold);
  }
  assert.equal(log.length, readJson(join(GOLDEN, 'booking', 'source', 'generation.json')).redrawn);
});

/* ---- the gold self-check ---- */

test('every gold value is printed in its document: codes, dates in some form, amounts, links, names', () => {
  for (const x of rows) {
    const doc = { text: x.input.text, gold: x.expect };
    assert.deepEqual(goldProblems(doc), [], x.id);
  }
});

test('no real-looking address: every URL and every email address in every document is on .example', () => {
  for (const x of rows) {
    for (const u of urlsIn(x.input.text)) assert.ok(isExampleUrl(u), `${x.id}: ${u}`);
    for (const e of emailsIn(x.input.text)) assert.ok(e.toLowerCase().endsWith('.example'), `${x.id}: ${e}`);
    assert.ok(!/\bwww\.(?![A-Za-z0-9.-]*\.example)/.test(x.input.text), `${x.id}: a www host that is not .example`);
  }
});

test('a gold eur for a converted document is accepted only with the amount and currency printed and the rate near', () => {
  const text = 'Total: GBP 164.20, booking TN8R4C, Thu 8 Apr 2027';
  const b = { kind: 'flight_out', code: 'TN8R4C', date: '2027-04-08', link: '', eur: 192, amount: 164.2, currency: 'GBP' };
  assert.deepEqual(unreachable(text, b), []);
  assert.ok(unreachable(text, { ...b, eur: 300 }).length, 'a eur far from amount times the rate');
  assert.ok(unreachable(text, { ...b, amount: 99 }).length, 'an amount that is not printed');
  assert.ok(unreachable(text, { ...b, code: 'ZZZZZZ' }).length, 'a code that is not printed');
  assert.ok(unreachable(text, { ...b, date: '2027-04-09' }).length, 'a date that is not printed');
  assert.ok(unreachable(text, { ...b, currency: 'SEK' }).length, 'a currency that is not printed');
  assert.ok(unreachable(text, { ...b, link: 'https://www.real-airline.com/manage' }).length, 'a link that is not printed');
  near(toEur(164.2, 'GBP'), 192);
  assert.equal(RATES.CHF, 1.065);
});

test('the readers know the local forms of dates and numbers', () => {
  for (const s of ['14.05.2027', '14/05/2027', '14-05-2027', '14 May 2027', 'May 14th, 2027', 'Fri 14 May 2027', '14 mei 2027', '14. Mai 2027', '14 mai 2027', '14 de mayo de 2027', '14 maggio 2027', '14MAY27']) assert.ok(datesIn(s).has('2027-05-14'), s);
  for (const [s, v] of [['1.234,56', 1234.56], ['1,234.56', 1234.56], ['1 234,56', 1234.56], ['1\'180.00', 1180], ['€ 49,00', 49], ['4.800 HUF', 4800], ['7,056.00', 7056]]) assert.ok([...numbersIn(s)].some((n) => Math.abs(n - v) < 0.005), s);
});

/* ---- the held-out pin ---- */

test('the held-out pin holds, the split is stratified by kind and language, ids are long enough', () => {
  assert.equal(checkPin('booking', GOLDEN), null);
  const h = bk.heldout.rows;
  assert.ok(share(h.length) >= 0.15 && share(h.length) <= 0.25, `${h.length} held-out`);
  for (const x of h) assert.ok(x.id.length >= 8 && x.split === 'heldout');
  for (const l of ['en', 'nl', 'de', 'fr', 'es', 'it']) assert.ok(h.filter((x) => x.input.lang === l).length >= 3, `held-out ${l}`);
  for (const k of new Set(rows.map((x) => x.slice.kind))) {
    const n = rows.filter((x) => x.slice.kind === k).length;
    if (n >= 10) assert.ok(h.some((x) => x.slice.kind === k), `held-out ${k}`);
  }
  assert.ok(bk.set.rows.every((x) => x.split === 'dev'));
  assert.equal(bk.set.version, readJson(join(GOLDEN, 'pins.json')).booking.version);
});

/* ---- the adapter ---- */

test('without answers the adapter is skipped, says why, and reports the set health', async () => {
  const r = await run({ dir: GOLDEN });
  assert.equal(r.status, 'skipped');
  assert.equal(r.headline.value, null);
  assert.ok(r.notes.some((n) => n.includes('no recorded answers yet: owner step in docs/owner/golden-labels.md')));
  const h = r.golden.booking.set_health;
  assert.equal(h.rows, rows.length);
  assert.equal(h.provenance.synthetic, rows.length);
  assert.equal(h.heldout_pin.ok, true);
  assert.equal(r.gated, false);
  assert.deepEqual(validateResult(r), []);
  assert.deepEqual(validateGolden(r), []);
});

test('self mode: perfect answers from the gold score F1 1.0 on every field, nothing invented, the gate passes', async () => {
  const r = await run({ dir: GOLDEN, self: true });
  const d = r.golden.booking.dev;
  assert.equal(r.status, 'pass');
  assert.equal(r.headline.value, 1);
  assert.equal(r.golden.heldout_score, 1);
  for (const [f, x] of Object.entries(d.fields)) if (x.support) assert.equal(x.f1, 1, f);
  assert.equal(d.macro_f1, 1);
  assert.equal(d.invented_links, 0);
  assert.equal(d.invented_bookings, 0);
  assert.equal(d.missed_bookings, 0);
  assert.equal(r.cases.passed, r.cases.n);
  assert.equal(r.golden.booking.prompt_check_fails.length, 0);
  assert.ok(Object.keys(d.confusion).length >= 6, 'a confusion matrix over the kinds');
  for (const [g, row] of Object.entries(d.confusion)) assert.deepEqual(Object.keys(row), [g], 'only the diagonal');
  assert.deepEqual(validateResult(r), []);
  assert.deepEqual(validateGolden(r), []);
  assert.equal(r.golden.slices[0].score, 1);
});

test('self-fault mode: 10 percent of the codes dropped fails the proposed gate; the guard clears the invented links', async () => {
  const r = await run({ dir: GOLDEN, selfFault: true });
  const d = r.golden.booking.dev;
  assert.equal(r.status, 'fail');
  assert.equal(r.gate.ok, false);
  assert.equal(r.gated, false);
  assert.ok(d.fields.code.recall < GATE.field_pr_min && d.fields.code.recall > 0.85, `code recall ${d.fields.code.recall}`);
  assert.ok(r.gate.failures.some((f) => f.key === 'pr.code'));
  assert.ok(d.micro_f1 > 0.95, 'the pooled F1 alone would not have caught it');
  assert.ok(d.invented_links_raw > 0 && d.invented_links === 0, 'the shipped guard clears a link the document does not print');
  assert.ok(r.golden.booking.failing.length > 0 && r.golden.failures.length > 0);
  assert.ok(r.golden.failures.some((f) => f.category === 'code: missing'));
  assert.deepEqual(validateResult(r), []);
  assert.deepEqual(validateGolden(r), []);
});

test('recorded answers: wrong values, tolerance, invented links, extra bookings, a kind confusion and a broken answer', async () => {
  const pick = (id) => rows.find((x) => x.id === id);
  const stay = pick('booking-hw03'); // SEK stay, eur 635
  const flight = pick('booking-hw16');
  const gold = (r) => ({ summary: 'x', bookings: r.expect.bookings, activities: r.expect.activities });
  const a = gold(stay);
  a.bookings = [{ ...a.bookings[0], eur: 635 * 1.08 }]; // within the 10 percent allowed for a conversion
  const b = gold(flight);
  b.bookings = [{ ...b.bookings[0], kind: 'flight_out', link: 'https://www.polderair.example/made-up/XYZ' }, { kind: 'other', title: 'Made up', code: 'NOPE99', eur: 5 }];
  const r = scoreRow(stay, JSON.stringify(a));
  assert.equal(r.problems.length, 0, 'eur within 10 percent of a converted total is right');
  const w = scoreRow(stay, JSON.stringify({ ...a, bookings: [{ ...a.bookings[0], eur: 900 }] }));
  assert.ok(w.problems.some((p) => p.field === 'eur' && p.type === 'wrong'));
  const s = scoreRow(flight, JSON.stringify(b));
  assert.equal(s.inventedLinks, 0, 'the guard cleared it');
  assert.equal(s.rawInventedLinks, 1);
  assert.ok(s.problems.some((p) => p.field === 'kind' && p.type === 'wrong'));
  assert.ok(s.problems.some((p) => p.field === 'link' && p.type === 'missing'));
  assert.equal(s.invented, 1, 'the made-up booking is invented');
  assert.deepEqual(s.cells, [['flight_home', 'flight_out']]);
  const broken = scoreRow(stay, 'not json at all');
  assert.ok(broken.rejected);
  assert.equal(broken.total.tp, 0);
  assert.ok(broken.total.fn > 0);
  const dir = tempGolden();
  const result = await run({ dir, answers: { answers: { [stay.id]: JSON.stringify(a), [flight.id]: JSON.stringify(b) } } });
  assert.equal(result.golden.booking.mode, 'answers');
  const bd = result.golden.booking;
  const answeredDev = [stay, flight].filter((x) => bk.set.rows.some((r) => r.id === x.id)).length;
  assert.equal(bd.dev.unanswered, bk.set.rows.length - answeredDev, 'rows without an answer are counted');
  assert.ok(result.headline.value < 0.1, 'a partial answers file cannot raise the score: unanswered rows count as every field missed');
  assert.ok(result.notes.some((n) => /count as every field missed/.test(n)));
  assert.deepEqual(validateGolden(result), []);
});

test('bookings that share a code are matched by date and kind, in any output order', () => {
  const out = [
    { kind: 'flight_home', code: 'TN8R4C', date: '2027-04-12' },
    { kind: 'flight_out', code: 'TN8R4C', date: '2027-04-08' },
  ];
  const gold = [{ kind: 'flight_out', code: 'TN8R4C', date: '2027-04-08' }, { kind: 'flight_home', code: 'TN8R4C', date: '2027-04-12' }];
  const m = matchGold(gold, out);
  assert.equal(m.pairs[0][1].date, '2027-04-08');
  assert.equal(m.pairs[1][1].date, '2027-04-12');
  assert.equal(m.extra.length, 0);
  assert.deepEqual(selfAnswers([], { fault: true }), { answers: {} });
});

test('golden-booking is registered as a golden eval, not in EVALS, with the extraction kind', () => {
  assert.ok(GOLDEN_EVALS.includes('golden-booking'));
  assert.ok(!EVALS.includes('golden-booking'));
  assert.equal(EVALS.length, 13);
  assert.match(readFileSync(join(here, '..', 'scripts', 'eval', 'run.mjs'), 'utf8'), /'golden-booking': 'extraction'/);
});

/* ---- the owner's sheet ---- */

test('the verify sheet: 30 documents, the text and the expected fields shown, nothing the owner should not see', () => {
  const made = makeBookingSheet({ dir: GOLDEN, date: '2030-01-01' });
  assert.equal(made.rows.length, 30);
  assert.equal(made.key.mode, 'verify');
  assert.equal(Object.keys(made.key.codes).length, 30);
  const table = parseCsv(made.csv);
  assert.deepEqual(table[0], ['code', 'question_or_input', 'claim', 'source_url', 'evidence', 'verdict', 'correction', 'note']);
  assert.equal(table.length, 32, 'header, note line and 30 rows');
  const devIds = new Set(bk.set.rows.map((x) => x.id));
  const heldIds = new Set(bk.heldout.rows.map((x) => x.id));
  for (const r of made.rows) assert.ok(devIds.has(r.id) && !heldIds.has(r.id), 'dev rows only');
  const kinds = new Set(made.rows.map((r) => r.slice.kind));
  assert.ok(kinds.size >= 8, `${kinds.size} kinds on the sheet`);
  made.rows.forEach((r, i) => {
    const line = table[i + 2];
    assert.equal(line[0], `Q${String(i + 1).padStart(3, '0')}`);
    const firstLine = r.input.text.split('\n').find((l) => l.trim()).replace(/\s+/g, ' ').trim().slice(0, 30);
    assert.ok(line[1].replace(/\s+/g, ' ').includes(firstLine), `${r.id}: the document is on the sheet`);
    assert.equal(line[2], renderExpected(r.expect));
    for (const b of r.expect.bookings) {
      assert.ok(line[2].includes(b.kind) && (!b.code || line[2].includes(b.code)) && (!b.date || line[2].includes(b.date)), `${r.id}: the expected fields are on the sheet`);
      if (b.currency) assert.ok(line[2].includes(b.currency));
    }
    if (!r.expect.bookings.length && !r.expect.activities.length) assert.match(line[2], /No booking in this document/);
    for (const hidden of [r.id, 'claude-code', 'drafted', r.why, r.notes, 'heldout']) assert.ok(!line.slice(0, 5).join(' ').includes(hidden), `${r.id}: the sheet shows "${hidden}"`);
    assert.deepEqual(line.slice(5), ['', '', '']);
  });
  assert.ok(!made.csv.includes('relevance') && !made.csv.includes('guideline_sha'));
});

test('the committed sheet and key exist, point at dev rows, and apply reads a filled copy', () => {
  const csv = join(GOLDEN, 'booking', 'sheets', '2026-12-07-verify.csv');
  const keyPath = join(GOLDEN, 'booking', 'sheets', '2026-12-07-verify.key.json');
  assert.ok(existsSync(csv) && existsSync(keyPath));
  const key = readJson(keyPath);
  assert.equal(Object.keys(key.codes).length, 30);
  const devIds = new Set(bk.set.rows.map((x) => x.id));
  for (const id of Object.values(key.codes)) assert.ok(devIds.has(id), id);
  const table = parseCsv(readFileSync(csv, 'utf8'));
  assert.equal(table.length, 32);
  const dir = tempGolden();
  const filled = table.map((r, i) => (i >= 2 ? [...r.slice(0, 5), i === 2 ? 'Right' : i === 3 ? 'Wrong' : i === 4 ? 'Irrelevant' : '', i === 3 ? 'the date is wrong' : '', ''] : r));
  const text = filled.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const sum = applySheet('booking', { csvText: text, key, dir, date: '2030-01-01' });
  assert.equal(sum.right, 1);
  assert.equal(sum.wrong, 1);
  assert.equal(sum.irrelevant, 1);
  const after = loadSurface('booking', dir);
  const firstId = key.codes.Q001;
  const row = after.set.rows.find((x) => x.id === firstId);
  assert.equal(row.label, 'verified');
  assert.equal(row.verified_by, 'owner');
  assert.ok(!after.set.rows.some((x) => x.id === key.codes.Q003), 'the Irrelevant row is gone');
});

/* ---- the reports ---- */

test('the report writes the result, the error file from the self-fault run and a README with a Findings section', async () => {
  const dir = tempDir('golden-booking-out-');
  const old = process.env.CARTA_EVAL_OUT;
  process.env.CARTA_EVAL_OUT = dir;
  try {
    const { skipped, self, fault } = await reportMain(['--no-write']);
    const w = writeGoldenResult(skipped, dir);
    assert.ok(existsSync(w.file) && existsSync(w.errors));
    const errors = errorsMarkdown(fault);
    assert.match(errors, /self-fault/);
    assert.match(errors, /code: missing/);
    assert.match(errors, /failed, as it must/);
    const readme = readmeMarkdown({ skipped, self, fault, dir: GOLDEN });
    assert.match(readme, /## Findings for the owner/);
    assert.match(readme, /no recorded answers yet: owner step in docs\/owner\/golden-labels\.md/);
    assert.ok(readme.includes(String(rows.length)), 'the row count is generated');
    assert.equal(readFileSync(join(GOLDEN, 'booking', 'README.md'), 'utf8'), readme.replace(/\r\n/g, '\n').replace(/^/, ''), 'the committed README is what the report generates today');
  } finally {
    if (old === undefined) delete process.env.CARTA_EVAL_OUT; else process.env.CARTA_EVAL_OUT = old;
  }
});

test('run.mjs passes --answers as a path: runOne scores a file of perfect answers at micro F1 1', async () => {
  const dir = tempDir('golden-booking-answers-');
  const file = join(dir, 'answers.json');
  writeFileSync(file, JSON.stringify(selfAnswers(rows)));
  const r = await runOne('golden-booking', { answers: file });
  assert.deepEqual(validateResult(r), []);
  assert.equal(r.status, 'pass');
  assert.equal(r.headline.value, 1);
  assert.equal(r.golden.booking.dev.unanswered, 0);
  assert.equal(r.golden.booking.mode, 'answers');
});

test('a flight home leaves the last stop of the trip and an outbound flight arrives at the first', () => {
  for (const x of rows) {
    const stops = x.input.context.stops;
    for (const b of x.expect.bookings) {
      if (b.kind === 'flight_home') assert.equal(stops[stops.length - 1].city, b.city, x.id + ': flight home from the last stop');
      if (b.kind === 'flight_out') assert.equal(stops[0].city, b.city, x.id + ': flight out to the first stop');
    }
  }
});

test('a connection leaves 45 to 150 minutes after the first leg lands; each main kind has at least 2 layouts besides the form', () => {
  const { docs } = generateDocs(SEED);
  const conns = docs.filter((d) => d.recipe === 'flight_conn');
  assert.equal(conns.length, 4);
  for (const d of conns) {
    const [a, b] = d.meta.legs;
    assert.ok(b.depMin - a.arrMin >= 45 && b.depMin - a.arrMin <= 150, d.id + ': ' + (b.depMin - a.arrMin) + ' minutes');
  }
  const kindOf = (d) => (d.recipe.startsWith('flight') ? 'flight' : ['hotel', 'apartment', 'hostel', 'bnb'].includes(d.recipe) ? 'stay' : ['rail', 'coach', 'ferry'].includes(d.recipe) ? 'transfer' : d.recipe);
  for (const k of ['flight', 'stay', 'transfer', 'activity', 'car']) {
    const l = new Set(docs.filter((d) => kindOf(d) === k).map((d) => d.meta.layout));
    assert.ok(l.size >= 3 && l.has('form'), k + ' layouts ' + [...l]);
  }
});

test('no two generated documents of one language share their opening lines and label order', () => {
  const sig = (x) => x.input.text.split('\n').filter((l) => l.trim()).slice(0, 6).map((l) => l.replace(/[0-9]/g, '#').replace(/[:|-].*$/, '').slice(0, 14).toLowerCase()).join('/');
  const seen = new Map();
  for (const x of rows.filter((r) => r.id.startsWith('booking-t') && r.expect.bookings.length === 1)) {
    const k = x.input.lang + '|' + x.slice.kind + '|' + sig(x);
    assert.ok(!seen.has(k), x.id + ' repeats ' + seen.get(k));
    seen.set(k, x.id);
  }
});

test('a company footer follows its country, not the language of the mail', () => {
  const hit = rows.find((x) => /Kft\.|ApS|sp\. z o\.o\./.test(x.input.text) && x.input.lang === 'en');
  assert.ok(hit, 'an English mail from a Hungarian, Danish or Polish company');
  assert.ok(!rows.some((x) => /Tren AVE|Prem's/.test(x.input.text)), 'no real product names');
});

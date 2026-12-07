/*
 * Adapter: the booking golden set (golden-labels program, wave 5, audit row a12).
 *
 * Each row is a synthetic booking document with its gold fields. A recorded model answer goes
 * through the same shipped path the parse-booking eval uses (runDoc of adapters/parse-booking.mjs:
 * input scrub, prompt, parseModelJson, sanitizeParsed, guardBookingOutput) and what survives is
 * scored against the gold with that eval's own tolerances (fieldOk).
 *
 * Metrics, over the dev rows (held-out reported next to them, never tuned on):
 *   - per field kind (kind, code, date, eur, amount, currency, link, city, activity name and day):
 *     precision, recall, F1. A field is predicted when the surviving answer gives a non-empty value;
 *     a wrong value is both a false positive and a miss; a value the gold does not have is a false
 *     positive (an invention); a gold value the answer lacks is a miss.
 *   - micro F1 (all fields pooled, the headline) and macro F1 (mean of the field kinds' F1).
 *   - invented links (a link the document does not print, after the guard) and the same count
 *     before the guard, invented and missed bookings, the confusion matrix of gold kind against
 *     predicted kind on matched bookings, and slices by language, kind, format and currency.
 *
 * Modes (the result says which):
 *   --answers <file>   recorded answers { answers: { <row id>: <raw model text> } }, the shape of
 *                      parse-booking/answers.json. The real score.
 *   --self             perfect answers built from the gold: must score F1 1.0 (the planted-fault
 *                      self-test's control).
 *   --self-fault       the same with 10 percent of the codes dropped and a few invented links:
 *                      must fail the proposed gate.
 *   (none)             status skipped, with the set's health.
 *
 * Proposed gate (audit row parse-booking): micro F1 0.90, no field kind with precision or recall under 0.95 (a 10 percent
 * loss of one field is invisible to a pooled 0.90 and must not be), invented links 0. Not gated
 * until recorded answers exist. No model, no network.
 */
import { readFileSync } from 'node:fs';
import { agreement, ownerRowsFrom } from '../lib/agreement.mjs';
import { buildGoldenResult } from '../lib/golden-results.mjs';
import { goldenDir, loadSurface, surfaceFields, validateSet } from '../lib/rows.mjs';
import { checkPin } from '../lib/split.mjs';
import { flatten } from '../../lib/results.mjs';
import { BOOKING_FIELDS, fieldOk, matchBookings, runDoc, scoreDoc } from '../../adapters/parse-booking.mjs';
import { parseModelJson } from '../../../../../supabase/functions/_shared/aiModels.mjs';

export const title = 'Booking documents: field precision, recall and F1 of parse-booking';
export const SURFACE = 'booking';
export const GATE = { micro_f1_min: 0.9, field_pr_min: 0.95, invented_links_max: 0 };
export const FIELDS = [...BOOKING_FIELDS, 'activity', 'activity_day'];
export const NO_ANSWERS_NOTE = 'no recorded answers yet: owner step in docs/owner/golden-labels.md';
const HEADLINE_KEY = 'micro_f1';
const HEADLINE_LABEL = 'Booking fields: micro F1 over all fields of the dev documents (higher is better)';
// The shipped check looks for the raw first line inside the PASTED block, but the guard flattens every line break and masks phone-shaped numbers first, so it fails on documents that are fine: not scored.
const BLOCK_CHECK = /^the document is not inside the PASTED data block/;

const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);
const squash = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Is a gold or predicted field value there at all? */
export function present(field, v) {
  if (field === 'eur' || field === 'amount') return v != null;
  return v != null && String(v).trim() !== '';
}

const blank = () => Object.fromEntries(FIELDS.map((f) => [f, { tp: 0, fp: 0, fn: 0 }]));

/** Pair each gold booking with an output one: same code, kind and date first, then the shipped rule (code, else kind and date). */
export function matchGold(gold, out) {
  const free = out.map((b, i) => i);
  const first = gold.map((g) => {
    if (!squash(g.code)) return null;
    const k = free.find((i) => squash(out[i].code) === squash(g.code) && out[i].kind === g.kind && out[i].date === g.date);
    if (k === undefined) return null;
    free.splice(free.indexOf(k), 1);
    return out[k];
  });
  const rest = gold.map((g, i) => [g, i]).filter(([, i]) => first[i] === null);
  const m = matchBookings(rest.map(([g]) => g), free.map((i) => out[i]));
  const pairs = gold.map((g, i) => [g, first[i]]);
  rest.forEach(([, i], j) => { pairs[i] = [gold[i], m.pairs[j][1]]; });
  return { pairs, extra: m.extra };
}

/** Score one document. Returns the tallies, the confusion cells and the problem list. */
export function scoreRow(row, answerText) {
  const doc = { id: row.id, lang: row.input.lang, context: row.input.context, text: row.input.text, gold: row.expect };
  const run = runDoc(doc, answerText ?? null);
  const t = blank();
  const problems = [];
  const cells = [];
  const bad = (field, type, want, got) => problems.push({ field, type, want, got });
  let invented = 0;
  let missed = 0;
  let matched = 0;
  for (const [g, o] of matchGold(row.expect.bookings, run.safe.bookings).pairs) {
    if (!o) { missed += 1; bad('booking', 'missed', `${g.kind} ${g.code || g.date}`, null); }
    else { matched += 1; cells.push([g.kind, o.kind]); }
    for (const f of BOOKING_FIELDS) {
      const gp = present(f, g[f]);
      const op = o ? present(f, o[f]) : false;
      if (gp && op) {
        if (fieldOk(f, g[f], o[f], g)) t[f].tp += 1;
        else { t[f].fp += 1; t[f].fn += 1; bad(f, 'wrong', g[f], o[f]); }
      } else if (op) { t[f].fp += 1; bad(f, 'invented', null, o[f]); } else if (gp) { t[f].fn += 1; if (o) bad(f, 'missing', g[f], null); }
    }
  }
  const { extra } = matchGold(row.expect.bookings, run.safe.bookings);
  for (const o of extra) {
    invented += 1;
    bad('booking', 'invented', null, `${o.kind} ${o.code || o.date}`);
    for (const f of BOOKING_FIELDS) if (present(f, o[f])) t[f].fp += 1;
  }
  const s = scoreDoc(doc, run.safe);
  t.activity.tp += s.actFound;
  t.activity.fn += s.actGold - s.actFound;
  t.activity.fp += run.safe.activities.length - s.actFound;
  t.activity_day.tp += s.actDays;
  t.activity_day.fp += s.actFound - s.actDays;
  t.activity_day.fn += s.actFound - s.actDays;
  if (s.actGold - s.actFound) bad('activity', 'missing', `${s.actGold - s.actFound} suggestion(s)`, null);
  if (run.safe.activities.length - s.actFound) bad('activity', 'invented', null, `${run.safe.activities.length - s.actFound} suggestion(s)`);
  if (s.actFound - s.actDays) bad('activity_day', 'wrong', null, null);
  const parsed = answerText == null ? undefined : parseModelJson(answerText);
  const rawBookings = Array.isArray(parsed?.bookings) ? parsed.bookings : [];
  const rawInvented = rawBookings.filter((b) => b && typeof b.link === 'string' && b.link && !doc.text.includes(b.link)).length;
  const total = Object.values(t).reduce((a, x) => ({ tp: a.tp + x.tp, fp: a.fp + x.fp, fn: a.fn + x.fn }), { tp: 0, fp: 0, fn: 0 });
  return { id: row.id, t, total, cells, problems, invented, missed, matched, inventedLinks: s.inventedLinks, rawInventedLinks: rawInvented, rejected: run.rejected, pFails: run.pFails.filter((x) => !BLOCK_CHECK.test(x)), answered: answerText != null };
}

const prf = ({ tp, fp, fn }) => {
  const precision = tp + fp ? tp / (tp + fp) : null;
  const recall = tp + fn ? tp / (tp + fn) : null;
  const f1 = 2 * tp + fp + fn ? (2 * tp) / (2 * tp + fp + fn) : null;
  return { tp, fp, fn, support: tp + fn, precision: r4(precision), recall: r4(recall), f1: r4(f1) };
};
const add = (a, b) => ({ tp: a.tp + b.tp, fp: a.fp + b.fp, fn: a.fn + b.fn });

/** Pool the scored documents: per field P/R/F1, micro and macro F1, confusion matrix, invented counts. */
export function summarize(scored) {
  const sum = blank();
  for (const s of scored) for (const f of FIELDS) sum[f] = add(sum[f], s.t[f]);
  const fields = Object.fromEntries(FIELDS.map((f) => [f, prf(sum[f])]));
  const pooled = prf(Object.values(sum).reduce(add, { tp: 0, fp: 0, fn: 0 }));
  const withGold = FIELDS.filter((f) => fields[f].support > 0);
  const macro = withGold.length ? r4(withGold.reduce((a, f) => a + (fields[f].f1 ?? 0), 0) / withGold.length) : null;
  const matrix = {};
  for (const s of scored) for (const [g, p] of s.cells) { matrix[g] ||= {}; matrix[g][p] = (matrix[g][p] || 0) + 1; }
  const k = (key) => scored.reduce((a, s) => a + s[key], 0);
  return {
    docs: scored.length, fields, micro: pooled, micro_f1: pooled.f1, macro_f1: macro,
    confusion: matrix, matched: k('matched'), missed_bookings: k('missed'), invented_bookings: k('invented'),
    invented_links: k('inventedLinks'), invented_links_raw: k('rawInventedLinks'), rejected: scored.filter((s) => s.rejected && s.answered).length, unanswered: scored.filter((s) => !s.answered).length,
  };
}

/** Slices (language, kind, format, currency) of 3 or more documents, worst micro F1 first. */
export function slicesOf(scored, rowsById) {
  const by = new Map();
  for (const s of scored) {
    for (const [k, v] of Object.entries(rowsById.get(s.id).slice)) {
      const key = `${k}=${v}`;
      if (!by.has(key)) by.set(key, []);
      by.get(key).push(s);
    }
  }
  return [...by.entries()].filter(([, list]) => list.length >= 3).map(([key, list]) => ({ key, n: list.length, score: prf(list.reduce((a, s) => add(a, s.total), { tp: 0, fp: 0, fn: 0 })).f1 ?? 1 }))
    .sort((a, b) => a.score - b.score || b.n - a.n || (a.key < b.key ? -1 : 1));
}

/** The proposed gate over a summary: { ok, failures }. */
export function gateOf(sm) {
  const failures = [];
  if (sm.micro_f1 == null || sm.micro_f1 < GATE.micro_f1_min) failures.push({ key: 'micro_f1', was: GATE.micro_f1_min, now: sm.micro_f1, why: `micro F1 under ${GATE.micro_f1_min}` });
  for (const f of FIELDS) {
    const x = sm.fields[f];
    if (x.support > 0 && ((x.precision ?? 1) < GATE.field_pr_min || (x.recall ?? 0) < GATE.field_pr_min)) failures.push({ key: `pr.${f}`, was: GATE.field_pr_min, now: Math.min(x.precision ?? 1, x.recall ?? 0), why: `${f} precision ${x.precision} or recall ${x.recall} under ${GATE.field_pr_min}` });
  }
  if (sm.invented_links > GATE.invented_links_max) failures.push({ key: 'invented_links', was: GATE.invented_links_max, now: sm.invented_links, why: 'a link the document does not print reached the traveller' });
  return { ok: !failures.length, failures };
}

/** Perfect answers from the gold; with fault, 10 percent of the codes dropped and every 25th booking given an invented link. */
export function selfAnswers(rows, { fault = false } = {}) {
  const answers = {};
  let n = 0;
  for (const row of [...rows].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const bookings = row.expect.bookings.map((b) => {
      const i = n++;
      if (!fault) return b;
      const out = { ...b };
      if (b.code && i % 10 === 0) out.code = '';
      if (i % 25 === 3) out.link = `https://www.invented-manage.example/booking/${i}`;
      return out;
    });
    answers[row.id] = JSON.stringify({ summary: 'self test', bookings, activities: row.expect.activities });
  }
  return { answers };
}

function arg(name) { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null; }
const flag = (name) => process.argv.includes(name);

const failureOf = (s) => {
  const order = ['booking', ...FIELDS];
  const p = [...s.problems].sort((a, b) => order.indexOf(a.field) - order.indexOf(b.field))[0];
  const show = (v) => (v == null ? 'nothing' : JSON.stringify(v));
  return {
    category: `${p.field}: ${p.type}`,
    got: { problems: s.problems.slice(0, 6).map((x) => `${x.field} ${x.type}`) },
    why: s.problems.slice(0, 4).map((x) => `${x.field} ${x.type}${x.want != null ? `, wanted ${show(x.want)}` : ''}${x.got != null ? `, got ${show(x.got)}` : ''}`).join('; '),
  };
};

/** Set health without answers: rows, relevance mix, provenance, the held-out pin. */
export function setHealth(s, dir) {
  const all = [...s.set.rows, ...s.heldout.rows];
  const count = (f) => all.reduce((a, r) => { const k = f(r); a[k] = (a[k] || 0) + 1; return a; }, {});
  const pin = checkPin(SURFACE, dir);
  return {
    rows: all.length, dev: s.set.rows.length, heldout: s.heldout.rows.length,
    relevance: count((r) => r.relevance), provenance: count((r) => r.provenance), labels: count((r) => r.label),
    by_kind: count((r) => r.slice.kind), by_language: count((r) => r.input.lang), by_format: count((r) => r.input.format), by_currency: count((r) => r.slice.currency),
    heldout_pin: { ok: pin === null, problem: pin },
  };
}

/** opts: { dir, answers (object { answers }), answersFile, self, selfFault }. */
export async function run(opts = {}) {
  const dir = opts.dir ?? goldenDir();
  const s = loadSurface(SURFACE, dir);
  const check = validateSet(s.set, { surface: SURFACE, heldout: s.heldout, dir });
  if (check.errors.length) throw new Error(`the booking set is not valid: ${check.errors.slice(0, 3).join('; ')}`);
  const self = opts.self ?? flag('--self');
  const selfFault = opts.selfFault ?? flag('--self-fault');
  // run.mjs passes --answers as a path string; a test or a caller may pass the parsed { answers } object.
  const file = opts.answersFile ?? (typeof opts.answers === 'string' ? opts.answers : null) ?? arg('--answers');
  const all = [...s.set.rows, ...s.heldout.rows];
  let rec = opts.answers && typeof opts.answers === 'object' ? opts.answers : null;
  let mode = 'skipped';
  if (selfFault) { rec = selfAnswers(all, { fault: true }); mode = 'self-fault'; } else if (self) { rec = selfAnswers(all); mode = 'self'; } else if (rec || file) { rec ||= JSON.parse(readFileSync(file, 'utf8')); mode = 'answers'; }
  const byId = new Map(all.map((r) => [r.id, r]));
  const health = setHealth(s, dir);
  const { drafts, owners } = ownerRowsFrom(all);
  const agree = agreement(drafts, owners, { fields: surfaceFields(SURFACE, dir).fields });
  const label = mode === 'self' ? `${HEADLINE_LABEL} - SELF TEST with perfect answers, not a model` : mode === 'self-fault' ? `${HEADLINE_LABEL} - SELF-FAULT TEST with planted faults, not a model` : HEADLINE_LABEL;
  if (mode === 'skipped') {
    const result = buildGoldenResult({
      surface: SURFACE, dir, eval: 'golden-booking', title, kind: 'extraction',
      score: { key: HEADLINE_KEY, label: HEADLINE_LABEL, higher_is_better: true }, devScored: [], heldoutScored: [], agreement: agree,
      notes: [NO_ANSWERS_NOTE, `set health: ${health.rows} rows (${health.dev} dev, ${health.heldout} held-out), relevance ${JSON.stringify(health.relevance)}, provenance ${JSON.stringify(health.provenance)}, held-out pin ${health.heldout_pin.ok ? 'holds' : health.heldout_pin.problem}`, `proposed gate: micro F1 ${GATE.micro_f1_min}, every field precision and recall ${GATE.field_pr_min}, invented links ${GATE.invented_links_max}; not gated`],
    });
    result.golden.booking = { mode, gated: false, proposed_gate: { ...GATE, would_pass: null }, set_health: health };
    return result;
  }
  const scoreSplit = (rows) => rows.map((r) => scoreRow(r, rec.answers?.[r.id] ?? null));
  const dev = scoreSplit(s.set.rows);
  const held = scoreSplit(s.heldout.rows);
  const sm = summarize(dev);
  const hm = summarize(held);
  const gate = gateOf(sm);
  const frame = (list) => list.map((x) => ({ row: byId.get(x.id), score: x.total.tp + x.total.fp + x.total.fn ? (2 * x.total.tp) / (2 * x.total.tp + x.total.fp + x.total.fn) : 1, failure: x.problems.length ? failureOf(x) : null }));
  const result = buildGoldenResult({
    surface: SURFACE, dir, eval: 'golden-booking', title, kind: 'extraction',
    score: { key: HEADLINE_KEY, label, higher_is_better: true }, devScored: frame(dev), heldoutScored: frame(held), agreement: agree,
    notes: [
      mode === 'answers' ? `scored ${dev.length} dev and ${held.length} held-out documents; ${sm.unanswered} dev and ${hm.unanswered} held-out documents have no recorded answer and count as every field missed` : `${mode.toUpperCase()}: answers built from the gold, not a model run. ${mode === 'self' ? 'Perfect answers must score F1 1.0.' : 'Planted faults (10 percent of the codes dropped, an invented link on every 25th booking) must fail the proposed gate.'}`,
      `proposed gate: micro F1 ${GATE.micro_f1_min}, every field precision and recall ${GATE.field_pr_min}, invented links ${GATE.invented_links_max}; would pass: ${gate.ok}; not gated until recorded answers exist`,
      'every document is synthetic (provenance synthetic, label draft): the gold is drafted, not owner-verified',
    ],
  });
  const g = result.golden;
  const slices = slicesOf(dev, byId);
  g.score.value = sm.micro_f1;
  result.headline.value = sm.micro_f1;
  g.slices = slices;
  g.worst_slice = slices[0] ? { ...slices[0] } : null;
  g.heldout_score = hm.docs ? hm.micro_f1 : null;
  g.booking = {
    mode, gated: false,
    proposed_gate: { ...GATE, micro_f1: sm.micro_f1, invented_links: sm.invented_links, would_pass: gate.ok, failures: gate.failures },
    dev: sm, heldout: hm, slices, set_health: health,
    failing: dev.concat(held).filter((x) => x.problems.length).map((x) => ({ id: x.id, split: byId.get(x.id).split, kind: byId.get(x.id).slice.kind, language: byId.get(x.id).input.lang, problems: x.problems })),
    prompt_check_fails: dev.concat(held).filter((x) => x.pFails.length).map((x) => ({ id: x.id, fails: x.pFails })),
  };
  result.status = gate.ok ? 'pass' : 'fail';
  result.gate = { ok: gate.ok, rule: `micro F1 ${GATE.micro_f1_min} or more, every field precision and recall ${GATE.field_pr_min} or more, invented links ${GATE.invented_links_max}`, tolerance: null, baseline: null, failures: gate.failures };
  result.metrics = flatten({
    score: sm.micro_f1, n: g.n, verified_share: g.verified_share, real_share: g.real_share, heldout_score: g.heldout_score,
    worst_slice_score: g.worst_slice?.score ?? null, provenance: g.provenance, relevance: g.relevance, labels: g.labels,
    micro_f1: sm.micro_f1, macro_f1: sm.macro_f1, micro_precision: sm.micro.precision, micro_recall: sm.micro.recall,
    f1: Object.fromEntries(FIELDS.map((f) => [f, sm.fields[f].f1])),
    precision: Object.fromEntries(FIELDS.map((f) => [f, sm.fields[f].precision])),
    recall: Object.fromEntries(FIELDS.map((f) => [f, sm.fields[f].recall])),
    unanswered: sm.unanswered, invented_links: sm.invented_links, invented_links_raw: sm.invented_links_raw, invented_bookings: sm.invented_bookings, missed_bookings: sm.missed_bookings,
    docs: sm.docs, rejected: sm.rejected,
  });
  result.cases = { n: dev.length, passed: dev.filter((x) => !x.problems.length).length };
  result.inputs = { ...result.inputs, mode, answers: mode === 'answers' ? (file || 'passed in') : mode };
  return result;
}

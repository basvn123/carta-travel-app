/**
 * The trip set scored (ROADMAP E1; evals/trip/README.md): questions about
 * the traveller's own trip, commands for a day, and the scrubber.
 *
 *   node scripts/eval/trip-set.mjs             dev, with the misses
 *   node scripts/eval/trip-set.mjs --heldout   held out: counts only, never a row or an id
 *
 * Offline: rules only, no model, no network. Every body goes through the reader
 * and the answer function of its route, so the score is of what ships.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { answerCommand, readBody as readDayBody } from '../../functions/api/day-op.js';
import { answerTrip, readBody as readTripBody } from '../../functions/api/ask/trip.js';
import { scrubTrip } from '../../functions/_lib/scrubTrip.js';
import { applyOp } from '../../src/lib/ai/dayOps.js';
import { dayOpBody, dayView } from '../../src/lib/ai/dayCommands.js';
import { tripBody, tripNotes } from '../../src/lib/ask/tripNotes.js';
import { foldName } from '../../src/lib/searchIndex.js';
import { wilson } from './lib/stats.mjs';

const TOWN_LANGS = ['nl', 'de', 'fr', 'es', 'it'];
const read = (f) => JSON.parse(readFileSync(new URL(`../../../evals/trip/${f}`, import.meta.url), 'utf8'));

/** Every town name of the app's own tables, by id: { LIS: ['Lissabon', 'Lisbonne', ...] }. */
export async function townNamesOf(ids) {
  const tables = await Promise.all(TOWN_LANGS.map((l) => import(`../../src/data/town-names/${l}.js`)));
  return Object.fromEntries(ids.map((id) => [id, [...new Set(tables.map((t) => t.default[id]).filter(Boolean))]]));
}

/** A fixture trip as the planner would hand it over: the whole object, personal parts and all, to show they are not read. */
export function tripInput(trip, townNames) {
  return {
    ...trip,
    bookings: trip.extras.bookings,
    townNames,
    clocks: Object.fromEntries(trip.days.filter((d) => d.clock).map((d) => [`${d.stopIdx}:${d.dayIdx}`, d.clock])),
  };
}

export function dayInput(trip, day, townNames) {
  const id = day.destinationId;
  const items = { ...Object.fromEntries(trip.pools[id].map((x) => [x.idx, x])), ...trip.items[id] };
  const view = dayView({
    n: day.n, town: day.town, also: townNames[id], order: day.order, bands: day.stops.map((s) => s.band),
    items, catalogueLength: trip.catalogueLength[id], pool: day.pool.map((p) => p.idx),
  });
  return { view, items };
}

/* ---- judging ---- */

const holds = (text, fact) => (typeof fact === 'number'
  ? new RegExp(`(?<![\\d.,])${fact}(?![\\d]|[.,]\\d)`).test(text)
  : foldName(text).includes(foldName(fact)));

/** '' when the answer is right, else what is wrong with it. */
export function judgeQuestion(expect, answer, notes) {
  if (expect.kind === 'unknown') return answer.kind === 'unknown' && answer.about === expect.about ? '' : 'should be unknown';
  if (answer.kind !== 'note') return 'not answered';
  if (![expect.note, ...(expect.noteAlso || [])].includes(answer.note)) return 'another note';
  if (expect.day != null && answer.day != null && answer.day !== expect.day) return 'another day';
  if (expect.leg != null && answer.leg != null && answer.leg !== expect.leg) return 'another leg';
  const text = answer.use.map((i) => notes[i].text).join(' ');
  const missing = expect.facts.filter((f) => !holds(text, f));
  if (missing.length) return `missing ${missing.join(', ')}`;
  if (expect.minutes != null && !holds(text, expect.minutes)) return 'minutes';
  const sorted = (o) => JSON.stringify(Object.entries(o).sort());
  if (expect.rows && sorted(expect.rows) !== sorted(answer.rows || {})) return 'other rows';
  return '';
}

const flat = (o) => JSON.stringify(o, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
export function judgeCommand(expect, got) {
  const said = got.ok ? { op: got.op } : { refuse: got.code };
  const right = [{ ...(expect.op ? { op: expect.op } : { refuse: expect.refuse }) }, ...(expect.also || [])].some((e) => flat(e) === flat(said));
  // A wrong edit changes a trip; a wrong refusal costs a second try. Never one number.
  return { right, wrongOp: !right && got.ok, wrongRefusal: !right && !got.ok };
}

/* ---- running ---- */

export async function runTripSet({ split = 'dev' } = {}) {
  const { trips } = read('fixtures.json');
  const townNames = await townNamesOf(Object.values(trips).flatMap((t) => Object.keys(t.destinations)));
  const notes = Object.fromEntries(Object.entries(trips).map(([id, t]) => [id, tripNotes(tripInput(t, townNames))]));

  const questions = read('trip-questions.json').cases.filter((r) => r.split === split).map((r) => {
    const mine = notes[r.expect.trip];
    const body = readTripBody(JSON.stringify(tripBody({ question: r.question, lang: r.lang, notes: mine, scrub: scrubTrip })));
    const got = answerTrip(body);
    const why = got.ok ? judgeQuestion(r.expect, got.answer, mine) : got.code;
    return { id: r.id, lang: r.lang, kind: r.expect.kind === 'unknown' ? 'unknown' : r.expect.note, right: !why, why, said: r.question, got };
  });

  const commands = read('day-commands.json').cases.filter((r) => r.split === split).map((r) => {
    const trip = trips[r.trip];
    const day = trip.days.find((d) => d.n === r.day);
    const { view, items } = dayInput(trip, day, townNames);
    const body = readDayBody(JSON.stringify(dayOpBody({ text: r.text, lang: r.lang, day: view, scrub: scrubTrip })));
    const got = answerCommand(body);
    const pool = day.pool.map((p) => ({ ...items[p.idx], ref: p.ref, idx: p.idx }));
    const applied = got.ok ? applyOp({ order: day.order, pins: day.pins }, got.op, pool, { items: Object.values(items) }) : null;
    return { id: r.id, lang: r.lang, kind: r.expect.op?.op || `refuse ${r.expect.refuse}`, ...judgeCommand(r.expect, got), fits: !applied || applied.ok, said: r.text, got };
  });

  const scrub = read('scrub.json').cases.map((r) => {
    const { text } = scrubTrip(r.text);
    return { id: r.id, lang: r.lang, kind: r.clean ? 'clean' : 'personal', right: r.clean ? text === r.text : r.gone.every((g) => !text.includes(g)) };
  });
  return { questions, commands, scrub };
}

const pct = (x) => `${(100 * x).toFixed(1)}%`;
export function line(label, rows, is = (r) => r.right) {
  const k = rows.filter(is).length;
  const w = wilson(k, rows.length);
  return `${label.padEnd(24)} ${String(k).padStart(3)}/${String(rows.length).padEnd(3)} ${rows.length ? `${pct(w.p)} (95% ${pct(w.lo)} to ${pct(w.hi)})` : ''}`;
}
const slices = (rows, key) => [...new Set(rows.map((r) => r[key]))].sort().map((v) => line(`  ${v}`, rows.filter((r) => r[key] === v)));

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const heldout = process.argv.includes('--heldout');
  const { questions, commands, scrub } = await runTripSet({ split: heldout ? 'heldout' : 'dev' });
  const out = [`trip set, ${heldout ? 'held out (counts only)' : 'dev'}`, line('questions', questions), ...slices(questions, 'lang'), ...slices(questions, 'kind'),
    line('commands', commands), ...slices(commands, 'lang'), ...slices(commands, 'kind'),
    line('wrong edits', commands, (r) => r.wrongOp), line('wrong refusals', commands, (r) => r.wrongRefusal), line('ops that apply', commands.filter((r) => r.got.ok), (r) => r.fits)];
  // The scrub rows have no split, so they are a dev score wherever they are printed.
  if (!heldout) {
    out.push(line('scrubber', scrub), ...slices(scrub, 'kind'), '');
    for (const r of [...questions, ...commands].filter((x) => !x.right || x.fits === false)) out.push(`${r.id} ${JSON.stringify(r.said)} ${r.why || ''} -> ${JSON.stringify(r.got.answer || r.got)}`);
  }
  console.log(out.join('\n'));
}

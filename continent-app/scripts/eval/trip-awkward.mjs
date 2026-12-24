/**
 * The awkward set scored (ROADMAP E1): sentences that must not edit a day,
 * questions the trip notes cannot answer, and texts the scrubber has to clean,
 * with plain ones beside each, so a rule that refuses everything shows as well.
 *
 *   node scripts/eval/trip-awkward.mjs           the half used while building, with the misses
 *   node scripts/eval/trip-awkward.mjs --apart   the half set apart: counts only
 *
 * Rows: tests/fixtures/trip-awkward.json. Every row goes through the same reader
 * and answer function as its route, as in trip-set.mjs.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { answerCommand, readBody as readDayBody } from '../../functions/api/day-op.js';
import { answerTrip, readBody as readTripBody } from '../../functions/api/ask/trip.js';
import { scrubTrip } from '../../functions/_lib/scrubTrip.js';
import { dayOpBody } from '../../src/lib/ai/dayCommands.js';
import { tripBody, tripNotes } from '../../src/lib/ask/tripNotes.js';
import { dayInput, line, townNamesOf, tripInput } from './trip-set.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

/** Which half a row is in: the parity of a hash of its text, fixed before a line of the fix was written. */
export const halfOf = (text) => (createHash('sha256').update(text).digest()[0] % 2 ? 'apart' : 'build');

/** An op in the short form of the fixtures: "move s2 band:evening". */
export function shortOp({ op, target, ref, want, at, dir }, pool) {
  return [op, target, ref && `ref:${pool.find((p) => p.ref === ref).name}`, want && `want:${want.kind}`, at && Object.entries(at)[0].join(':'), dir && `dir:${dir}`].filter(Boolean).join(' ');
}
export const shortAnswer = (a) => (a.kind === 'unknown' ? `unknown ${a.about}`
  : a.note === 'bookings' ? `bookings ${Object.entries(a.rows).sort().map((x) => x.join('=')).join(',')}`
    : a.note === 'day' ? `day ${a.day}` : a.note === 'leg' ? `leg ${a.leg}` : a.note);

export async function runAwkward(half) {
  const { trips } = read('../../../evals/trip/fixtures.json');
  const set = read('../../tests/fixtures/trip-awkward.json');
  const townNames = await townNamesOf(Object.values(trips).flatMap((t) => Object.keys(t.destinations)));
  const notes = Object.fromEntries(Object.entries(trips).map(([id, t]) => [id, tripNotes(tripInput(t, townNames))]));
  const mine = (rows, at) => rows.filter((r) => !half || halfOf(r[at]) === half);

  const edit = (lang, trip, n, text) => {
    const { view } = dayInput(trips[trip], trips[trip].days.find((d) => d.n === n), townNames);
    const got = answerCommand(readDayBody(JSON.stringify(dayOpBody({ text, lang, day: view, scrub: scrubTrip }))));
    return got.ok ? shortOp(got.op, view.pool) : `!${got.code}`;
  };
  const ask = (lang, trip, question) => {
    const got = answerTrip(readTripBody(JSON.stringify(tripBody({ question, lang, notes: notes[trip], scrub: scrubTrip }))));
    return got.ok ? shortAnswer(got.answer) : `!${got.code}`;
  };
  const row = (lang, said, got, right) => ({ lang, said, got, right });
  return {
    'no edit': mine(set.commands, 3).map(([lang, trip, n, text]) => { const got = edit(lang, trip, n, text); return row(lang, text, got, got[0] === '!'); }),
    'plain edits': mine(set.plainCommands, 3).map(([lang, trip, n, text, want]) => { const got = edit(lang, trip, n, text); return { ...row(lang, text, got, got === want), wrongEdit: got[0] !== '!' && got !== want }; }),
    'no note': mine(set.questions, 2).map(([lang, trip, text]) => { const got = ask(lang, trip, text); return row(lang, text, got, /^unknown /.test(got)); }),
    'plain questions': mine(set.plainQuestions, 2).map(([lang, trip, text, want]) => { const got = ask(lang, trip, text); return row(lang, text, got, got === want); }),
    scrubbed: mine(set.scrub, 1).map(([lang, text, gone]) => { const got = scrubTrip(text).text; return row(lang, text, got, !got.includes(gone)); }),
    'left alone': mine(set.clean, 1).map(([lang, text]) => { const got = scrubTrip(text).text; return row(lang, text, got, got === text); }),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const apart = process.argv.includes('--apart');
  const got = await runAwkward(apart ? 'apart' : 'build');
  console.log(`awkward set, ${apart ? 'the half set apart (counts only)' : 'the half used while building'}`);
  for (const [name, rows] of Object.entries(got)) {
    console.log(line(name, rows));
    if (!apart) for (const r of rows.filter((x) => !x.right)) console.log(`   ${r.lang} ${r.said} -> ${r.got}`);
  }
  console.log(line('plain, but another edit', got['plain edits'], (r) => r.wrongEdit));
}

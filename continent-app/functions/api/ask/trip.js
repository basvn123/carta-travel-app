/**
 * POST /api/ask/trip : which note of the traveller's own trip answers a question (ROADMAP E1).
 *
 *   in    { v: 1, lang, question, notes: [{ kind, ...fields }] }   the notes of tripNotes.js without their text
 *   out   { ok: true, source: 'rules', answer }   answer as tripAnswer gives it: the note's kind and its index in
 *                                                 what was sent, or what was asked and is not known
 *         { ok: false, code }   off 503 | size 413 | pack 400 | rate 429 | unsafe 400
 *
 * A route of its own, not a field on /api/ask/answer: that one keeps answers in
 * a shared store under a hash of the question and its notes, and a trip has no
 * place in there. So nothing here touches the ASK store, nothing is written, and
 * no line, count or event holds the question or a hash of it.
 *
 * The same rules run in the app, so a screen can answer on the device and never
 * call this. The route is where a written sentence can come later.
 */
import { scanInjection } from '../../_lib/aiGuard.js';
import { createLimiter, methodNotAllowed, overLimit } from '../../_lib/guard.js';
import { scrubTrip } from '../../_lib/scrubTrip.js';
import { TRIP_BODY_V, TRIP_LANGS, noteFrom, tripAnswer } from '../../../src/lib/ask/tripNotes.js';
import { isOn } from '../../../src/lib/flags.js';

const RATE = 20;
/** Room for a month's trip: some forty notes of half a kilobyte. */
export const MAX_BODY = 32768;
const MAX_QUESTION = 200;
const MAX_NOTES = 80;
// Places over all the days: a month of thirteen a day. What a question costs to read grows with this.
const MAX_STOPS = 400;
const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

const limiter = createLimiter({ max: RATE });
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });
const no = (status, code) => reply({ ok: false, code }, status);

/** The body rebuilt from its known fields, or null. A note's text is never taken from outside: noteFrom writes it. */
export function readBody(raw) {
  let b;
  try { b = JSON.parse(raw); } catch { return null; }
  if (b?.v !== TRIP_BODY_V || !TRIP_LANGS.includes(b.lang)) return null;
  const question = typeof b.question === 'string' ? b.question.trim() : '';
  if (!question || question.length > MAX_QUESTION) return null;
  if (!Array.isArray(b.notes) || !b.notes.length || b.notes.length > MAX_NOTES) return null;
  const notes = b.notes.map(noteFrom);
  if (notes.reduce((n, x) => n + (x?.stops?.length || 0), 0) > MAX_STOPS) return null;
  return notes.includes(null) ? null : { lang: b.lang, question, notes };
}

/** A read body to its answer. The golden set is scored on this, so the score is of what ships. */
export function answerTrip({ question, lang, notes }) {
  if (scanInjection(question).hit) return { ok: false, code: 'unsafe' };
  return { ok: true, source: 'rules', answer: tripAnswer(scrubTrip(question).text, lang, notes) };
}

export const onRequest = () => methodNotAllowed('POST');

export async function onRequestPost({ request, env }, { on = isOn('ask-trip') } = {}) {
  if (!on) return no(503, 'off');
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return no(413, 'size');
  let raw = '';
  try { raw = await request.text(); } catch { /* an empty body is refused below */ }
  // content-length can be missing or false: measure what arrived.
  if (new TextEncoder().encode(raw).length > MAX_BODY) return no(413, 'size');
  const ask = readBody(raw);
  if (!ask) return no(400, 'pack');
  if (await overLimit(env, request, limiter, 'ask-trip')) return no(429, 'rate');
  const answer = answerTrip(ask);
  return reply(answer, answer.ok ? 200 : 400);
}

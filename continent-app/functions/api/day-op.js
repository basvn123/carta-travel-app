/**
 * POST /api/day-op : one sentence about one planned day to one edit (ROADMAP E1).
 *
 *   in    { v: 1, lang, text, baseTouchedAt?, day: { n, town, also?, stops: [{ ref, name, kind, band? }], pool: [{ ref, name, kind }] } }
 *   out   { ok: true, op, source: 'rules' }
 *         { ok: false, code }   unclear | unknown_target | no_match | not_possible | needs_plan  (200: read, and refused)
 *                               off 503 | size 413 | pack 400 | rate 429 | unsafe 400
 *
 * Stateless: it stores nothing, writes no log line and changes no trip. The op
 * comes back in refs, the app applies it (src/lib/ai/dayOps.js) and refuses it
 * when the day has changed since `baseTouchedAt`.
 *
 * The rules are the same file the app runs on the device, so today this route
 * adds nothing the app cannot do offline. It is the place where a model step can
 * come later, for a sentence the rules call `unclear`, behind the same checks.
 */
import { scanInjection } from '../_lib/aiGuard.js';
import { createLimiter, methodNotAllowed, overLimit } from '../_lib/guard.js';
import { scrubTrip } from '../_lib/scrubTrip.js';
import { COMMAND_LANGS, DAY_BODY_V, parseDayCommand } from '../../src/lib/ai/dayCommands.js';
import { isOn } from '../../src/lib/flags.js';
import { bandIndex } from '../../src/planner/daySchedule.js';

const RATE = 20;
export const MAX_BODY = 8192;
export const MAX_TEXT = 200;
const MAX_STOPS = 20;
const MAX_POOL = 40;
const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
// A name of a place: letters of any script, figures and what stands in names; no brackets a prompt or a page could read.
const NAME = /^[^\p{C}<>{}[\]\\|`]{0,120}$/u;

const limiter = createLimiter({ max: RATE });
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });
const no = (status, code) => reply({ ok: false, code }, status);

const name = (v) => (typeof v === 'string' && NAME.test(v) ? v : null);
function places(list, letter, max) {
  if (!Array.isArray(list) || list.length > max) return null;
  const out = list.map((p, i) => {
    if (!p || p.ref !== `${letter}${i + 1}` || name(p.name) == null || name(p.kind) == null) return null;
    if (p.band !== undefined && bandIndex(p.band) < 0) return null;
    return { ref: p.ref, name: p.name, kind: p.kind, ...(p.band ? { band: p.band } : {}) };
  });
  return out.includes(null) ? null : out;
}

/** The body rebuilt from its known fields, or null. Anything else in it is dropped unread. */
export function readBody(raw) {
  let b;
  try { b = JSON.parse(raw); } catch { return null; }
  if (b?.v !== DAY_BODY_V || !COMMAND_LANGS.includes(b.lang)) return null;
  const text = typeof b.text === 'string' ? b.text.trim() : '';
  if (!text || text.length > MAX_TEXT) return null;
  if (b.baseTouchedAt !== undefined && !Number.isFinite(b.baseTouchedAt)) return null;
  const d = b.day;
  if (!d || !Number.isInteger(d.n) || d.n < 1 || d.n > 366 || !name(d.town)) return null;
  const also = d.also ?? [];
  if (!Array.isArray(also) || also.length > 6 || also.some((x) => !name(x))) return null;
  const stops = places(d.stops, 's', MAX_STOPS);
  const pool = places(d.pool, 'p', MAX_POOL);
  if (!stops || !pool) return null;
  return { lang: b.lang, text, baseTouchedAt: b.baseTouchedAt, day: { n: d.n, town: d.town, also, stops, pool } };
}

/** A read body to its answer. The golden set is scored on this, so the score is of what ships. */
export function answerCommand({ text, lang, baseTouchedAt, day }) {
  if (scanInjection(text).hit) return { ok: false, code: 'unsafe' };
  const got = parseDayCommand(scrubTrip(text).text, lang, day);
  if (!got.op) return { ok: false, code: got.refuse };
  return { ok: true, op: { ...got.op, ...(baseTouchedAt !== undefined ? { baseTouchedAt } : {}) }, source: 'rules' };
}

export const onRequest = () => methodNotAllowed('POST');

export async function onRequestPost({ request, env }, { on = isOn('day-op') } = {}) {
  if (!on) return no(503, 'off');
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return no(413, 'size');
  let raw = '';
  try { raw = await request.text(); } catch { /* an empty body is refused below */ }
  // content-length can be missing or false: measure what arrived.
  if (new TextEncoder().encode(raw).length > MAX_BODY) return no(413, 'size');
  const ask = readBody(raw);
  if (!ask) return no(400, 'pack');
  if (await overLimit(env, request, limiter, 'day-op')) return no(429, 'rate');
  const answer = answerCommand(ask);
  return reply(answer, answer.code === 'unsafe' ? 400 : 200);
}

/**
 * POST /api/ask/read : an Ask question read into a closed set of fields, by one
 * small Gemini call (ROADMAP E1, E7). The model answers nothing: it says what
 * kind of question it is and which words are the place, and the app checks every
 * field, looks the places up and answers itself (src/lib/ask/fields.js).
 *
 *   in    { q, lang, prev? }    prev is the name of the place the last answer was about
 *   out   { ok: true, fields, cached }  or  { ok: false, reason }
 *
 * Any failure is `ok: false`, and the app keeps the reading its own rules made.
 *
 * Off (503) unless every one of these is there:
 *   - the flag `ask-read` in config/flags.json at `new` or `shadow`
 *   - the prompt `ask-read` in the registry (prompts/)
 *   - the KV binding ASK, which holds the day's count: no count, no calls
 *   - a key for the provider (GEMINI_API_KEY)
 *
 * Kept cheap: a question read once is kept for a week, under a hash and never as
 * text; at most CAP calls a day, booked before the call (askLimits.js createTally)
 * and handed back when no model wrote anything, but not when the answer came too
 * late or broken, because that one is billed; RATE a minute per address.
 *
 * What leaves Viantra: the question without contact details, and the last place's
 * name. No account, address, trip or earlier question.
 *
 * AI security (C8): an instruction in the question is refused before any call; the
 * question is fenced as data under the guard's rules; and nothing comes back but
 * the closed fields that hold against the question (checkFields), and for a joke
 * or a bad day one line without a fact in it (src/lib/ask/talkReply.js).
 */
import { GUARD_VERSION, dataBlock, makeNonce, scanInjection, scrubPii, systemRules } from '../../_lib/aiGuard.js';
import { hashQuery } from '../../_lib/aiEvents.mjs';
import { callModel, modelAccess } from '../../_lib/aiModels.js';
import { createTally } from '../../_lib/askLimits.js';
import { createLimiter, methodNotAllowed, overLimit } from '../../_lib/guard.js';
import * as prompts from '../../_lib/prompts.js';
import { FIELDS_SCHEMA, checkFields, parseAnswer } from '../../../src/lib/ask/fields.js';
import { inShadow, isOn } from '../../../src/lib/flags.js';

/** Calls a day. Each books and caches (two KV writes), and the free plan has 1,000 writes for all of Ask. */
export const CAP = 300;
/** Room for the longest reading: four places in all eighteen fields, or a kind of talk with its one line. A cut answer is no answer. */
export const MAX_FIELDS_TOKENS = 460;
const CACHE_TTL = 7 * 24 * 3600;
const RATE = 12;
const MAX_BODY = 2048;
const LANGS = new Set(['en', 'nl', 'de', 'fr', 'es', 'it']);
const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

const limiter = createLimiter({ max: RATE });
const tally = createTally();
// Refusals after the provider did the work: these calls keep their place in the count.
const BILLED = new Set(['ai_timeout', 'ai_bad_output']);
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });
const no = (status, reason) => reply({ ok: false, reason }, status);

/** The question as the cache knows it: lower case, single spaces, no mark at the end. */
export const sameQuestion = (q) => String(q).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').replace(/^[\s¿¡]+|[\s?!.…]+$/gu, '');

/** The prompt's text for a day. `text` is the registry's, or a file's (scripts/eval/ask-reader.mjs). */
export const promptFor = (text, today) => String(text)
  .replace(/\{\{\s*today\s*\}\}/g, today).replace(/Today is \d{4}-\d{2}-\d{2}/, `Today is ${today}`);

/** One question as the model gets it. The recorder of the eval sends the same, so a score is of what ships. */
export function requestFor({ q, prev = null, text, today, nonce }) {
  const item = { id: 'q', q: scrubPii(q), ...(prev ? { last: { place: prev } } : {}) };
  return {
    feature: 'ask-read', json: true, schema: FIELDS_SCHEMA, temperature: 0, maxOutputTokens: MAX_FIELDS_TOKENS,
    system: `${promptFor(text, today)}\n\n${systemRules(nonce)}`,
    user: dataBlock('QUESTIONS', JSON.stringify([item]), nonce),
  };
}

/** The body, or null: the question cut at 200 characters, a known language, a place name that looks like one. */
export function readBody(raw) {
  let b;
  try { b = JSON.parse(raw); } catch { return null; }
  const q = typeof b?.q === 'string' ? b.q.trim().slice(0, 200) : '';
  if (!q) return null;
  const prev = typeof b.prev === 'string' && /^[\p{L}\p{M}\d .,'’()&/-]{1,60}$/u.test(b.prev) ? b.prev.trim() : null;
  return { q, prev, lang: LANGS.has(b.lang) ? b.lang : 'en' };
}

export const onRequest = () => methodNotAllowed('POST');

export async function onRequestPost({ request, env, waitUntil }, { prompt = prompts.askRead, on = isOn('ask-read') || inShadow('ask-read'), fetchImpl } = {}) {
  if (!on || !prompt) return no(503, 'off');
  const access = modelAccess('ask-read', env, env.AI);
  if (access.refusal) return no(503, 'off');
  if (!env.ASK) return no(503, 'nocap');
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return no(413, 'size');
  let raw = '';
  try { raw = await request.text(); } catch { /* an empty body is refused below */ }
  // content-length can be missing or false: measure what arrived.
  if (raw.length > MAX_BODY) return no(413, 'size');
  const ask = readBody(raw);
  if (!ask) return no(400, 'body');
  if (await overLimit(env, request, limiter, 'ask')) return no(429, 'rate');
  if (scanInjection(ask.q).hit || (ask.prev && scanInjection(ask.prev).hit)) return no(400, 'unsafe');

  const today = new Date().toISOString().slice(0, 10);
  // The month is in the key: "next month" is another one in a week.
  const key = `f:${await hashQuery([GUARD_VERSION, prompt.version, today.slice(0, 7), ask.lang, sameQuestion(ask.prev || ''), sameQuestion(ask.q)].join('|'), 'ask-read')}`;
  const hit = await env.ASK.get(key);
  if (hit) {
    try { return reply({ ok: true, fields: JSON.parse(hit), cached: true }); } catch { /* read it again */ }
  }

  const counter = `r:${today}`;
  if (!(await tally.reserve(env.ASK, counter, 1, CAP, today))) return no(429, 'cap');

  const ai = await callModel({
    ...requestFor({ q: ask.q, prev: ask.prev, text: prompt.f.system, today, nonce: makeNonce() }),
    // The event keeps a salted hash of the question, never its text (T1139, E4).
    env, binding: env.AI, waitUntil, fetchImpl, queryHash: await hashQuery(ask.q, env.AI_EVENTS_SALT || 'carta-ask'),
  });
  if (!ai.ok) {
    if (!BILLED.has(ai.code)) await tally.settle(env.ASK, counter, -1);
    return no(ai.status, ai.code === 'global_cap' ? 'cap' : 'model');
  }
  const fields = checkFields(parseAnswer(ai.text).items[0], ask.q, { last: !!ask.prev, lang: ask.lang });
  if (!fields) return no(502, 'fields');
  // The friendly line can hold what somebody told us ("sorry about your exam"), so it is said once and never kept.
  waitUntil(env.ASK.put(key, JSON.stringify({ ...fields, reply: null }), { expirationTtl: CACHE_TTL }));
  return reply({ ok: true, fields, cached: false });
}

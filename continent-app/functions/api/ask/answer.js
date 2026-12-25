/**
 * POST /api/ask/answer : the written Ask Viantra answer, from an open model on
 * Cloudflare Workers AI (T556). Never the Claude API and no paid key: the
 * models are open-weight ones Workers AI runs on this account, inside the
 * free daily Neurons.
 *
 * The body is the context pack's wire form (src/lib/ask/context.js
 * wirePack: question, numbered notes, language, prompt version), checked
 * by readWirePack before anything runs. The answer streams back as server
 * sent events: `data: {"t": "..."}` per piece, then `event: done`. The
 * browser checks every sentence against the notes (verify.js) before it
 * shows, so this Function only writes.
 *
 * Free, and kept free:
 *   - A daily Neurons counter in KV (binding ASK). Before a call the worst
 *     case is added to the day's count; past the ceiling the answer is
 *     `429 guests` for a guest, `429 cap` for anyone, and the app keeps its
 *     facts answer. Guests stop first, then accounts, a Pass holder last
 *     (_lib/askLimits.js). When every model fails the booking is handed back. Without the ASK binding the Function
 *     refuses to call the model at all (503 nocap), so an account on Workers
 *     Paid can never be billed for overage by a missing counter.
 *   - The same pack answered once is cached in KV for a week, so a popular
 *     question costs nothing after the first time. A cached answer comes
 *     before every limit below, so it is never refused.
 *   - At most RATE new answers a minute per address, per isolate (best
 *     effort), and VISITOR_CAP a day per visitor (`429 visitor`).
 *   - A bot check, off until its flag and the owner's keys are there
 *     (_lib/botCheck.js, `403 check`).
 *
 * AI security (T1117, C8): the question and the notes are fenced as data
 * (aiGuard.askUserPrompt) under the guard's system rules; a question that is
 * itself an injection is refused (400 unsafe) before any Neurons are booked,
 * and a note that carries one is withheld. Every answer, fresh or cached,
 * streams through aiGuard.makeStreamGuard: a sentence with a link, markup,
 * an e-mail or a phone number is dropped, and a prompt leak or a turned
 * model ends the stream. The browser's verify.js and agree.js still check
 * every sentence that reaches it.
 *
 * Model access (T1137, E3): the model is called through aiModels.callModel,
 * the module the Edge Functions use. The provider and the chain are config
 * (AI_ASK_PROVIDER, AI_ASK_MODELS; default Workers AI through the AI binding),
 * with the same time budget, retry and fall-over rules as every AI call.
 *
 * Pages does not apply public/_headers to a Function's response, so the
 * headers are set here.
 */
import {
  readWirePack, packKey, systemPrompt, MAX_ANSWER_TOKENS,
} from '../../../src/lib/ask/context.js';
import {
  GUARD_VERSION, guardAskInput, askUserPrompt, systemRules, makeNonce, makeStreamGuard,
} from '../../_lib/aiGuard.js';
import { clientIp, createLimiter, overLimit, methodNotAllowed } from '../../_lib/guard.js';
import { CEILINGS, VISITOR_CAP, audienceOfRequest, createTally, visitorKey } from '../../_lib/askLimits.js';
import { passBotCheck } from '../../_lib/botCheck.js';
import { isOn } from '../../../src/lib/flags.js';
import { AI_FEATURES, modelAccess, callModel, neuronPrice } from '../../_lib/aiModels.js';
import { hashQuery, withStreamOutput, writeEvent } from '../../_lib/aiEvents.mjs';

/** The free allowance is 10,000 Neurons a day (00:00 UTC); stop well short. */
export const CAP = CEILINGS.free;
const CACHE_TTL = 7 * 24 * 3600;
const RATE = 8;
// Cached answers are free but not a door for a flood: each costs a KV read.
const FLOOD = 60;
const MAX_BODY = 8192;
// The default chain with its Neurons per million tokens (aiModels.NEURON_PRICES); in, out.
export const MODELS = AI_FEATURES.ask.models.map((id) => ({ id, ...neuronPrice(id) }));

// Per-isolate window, plus the RATE_LIMIT binding when the account has one (T1079).
const limiter = createLimiter({ max: RATE });
const flood = createLimiter({ max: FLOOD });
const tally = createTally();
const HEADERS = {
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
};

const day = () => new Date().toISOString().slice(0, 10);
const tokensOf = (s) => Math.ceil(String(s).length / 3.5);
export const neurons = (m, tin, tout) => Math.ceil((tin * m.in + tout * m.out) / 1e6);

// A bot check that was just passed is told to the browser with a refusal too: its token works once.
function fail(status, reason, setCookie = null) {
  const headers = setCookie ? { ...HEADERS, 'set-cookie': setCookie } : HEADERS;
  return new Response(`event: error\ndata: ${JSON.stringify({ reason })}\n\n`, { status, headers });
}

/** One piece of text out of a Workers AI stream line (two shapes exist). */
export function pieceOf(line) {
  if (!line.startsWith('data:')) return null;
  const raw = line.slice(5).trim();
  if (!raw || raw === '[DONE]') return null;
  try {
    const j = JSON.parse(raw);
    const v = j.response ?? j.choices?.[0]?.delta?.content ?? j.choices?.[0]?.text ?? null;
    // A lone digit can arrive as a JSON number ({"response": 0}): keep it as
    // text, and never test a piece for truth, or every "0" is lost ("80" -> "8").
    return v == null || v === '' ? null : String(v);
  } catch { return null; }
}

/** True for a stream line that says the model stopped at its token limit, so its last sentence is half. */
export function isCut(line) {
  if (!line.startsWith('data:')) return false;
  try {
    const j = JSON.parse(line.slice(5));
    return (j?.finish_reason ?? j?.choices?.[0]?.finish_reason) === 'length' || j?.usage?.completion_tokens >= MAX_ANSWER_TOKENS;
  } catch { return false; }
}

/** True for a stream line that says the model is done. A stream that closes without one was broken off. */
export function isEnd(line) {
  if (!line.startsWith('data:')) return false;
  const raw = line.slice(5).trim();
  if (raw === '[DONE]') return true;
  try { const j = JSON.parse(raw); return !!(j?.finish_reason ?? j?.choices?.[0]?.finish_reason); } catch { return false; }
}

export const onRequest = () => methodNotAllowed('POST');

/** botCheck is for the tests: Pages gives one argument. */
export async function onRequestPost({ request, env, waitUntil }, { botCheck = passBotCheck } = {}) {
  const access = modelAccess('ask', env, env.AI);
  if (access.refusal) return fail(503, 'off');
  if (!env.ASK) return fail(503, 'nocap');
  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BODY) return fail(413, 'size');
  let raw;
  try { raw = await request.text(); } catch { raw = null; }
  // content-length can be missing or false (chunked bodies): measure what arrived.
  if (raw != null && raw.length > MAX_BODY) return fail(413, 'size');
  let wire;
  try { wire = readWirePack(JSON.parse(raw)); } catch { wire = null; }
  if (!wire) return fail(400, 'pack');
  const ip = clientIp(request);
  // Off: one ceiling for everybody, no count per visitor, no account asked, as it always was (flag ask-share, AI-14).
  const shares = isOn('ask-share');
  if (shares ? flood.hit(ip) : await overLimit(env, request, limiter, 'answer')) return fail(429, 'rate');
  const input = guardAskInput(wire);
  if (!input.ok) return fail(400, 'unsafe');

  const nonce = makeNonce();
  // G12: readWirePack kept only the style's known values; its lines join the system prompt.
  const system = `${systemPrompt(wire.lang, wire.style)}\n${systemRules(nonce)}`;
  // The guard version is in the key: an answer cached before a guard change is not served.
  const key = `a:g${GUARD_VERSION}:${await packKey(wire)}`;
  const hit = await env.ASK.get(key);
  if (hit) {
    // A cached answer passes the same output guard as a fresh one.
    const g = makeStreamGuard({ systemText: system });
    const safe = g.push(hit) + g.end();
    const body = (safe ? `data: ${JSON.stringify({ t: safe })}\n\n` : '')
      + `event: done\ndata: ${JSON.stringify({ cached: true, ...(g.state.withdrawn ? { guard: 'withdrawn' } : {}) })}\n\n`;
    return new Response(body, { headers: HEADERS });
  }

  // From here on the answer costs something.
  if (shares && await overLimit(env, request, limiter, 'answer')) return fail(429, 'rate');
  const checked = await botCheck(request, env, ip);
  if (!checked.ok) return fail(403, 'check');
  const { audience, userId } = shares ? await audienceOfRequest(request, env) : { audience: 'free', userId: null };
  const today = day();
  const visitor = await visitorKey({ ip, userId, day: today, secret: env.ASK_VISITOR_SECRET });
  const visitorKv = visitor.stored ? env.ASK : null;
  const visitorCap = audience === 'pass' ? Infinity : VISITOR_CAP;
  if (shares && !(await tally.reserve(visitorKv, visitor.key, 1, visitorCap, today))) return fail(429, 'visitor', checked.setCookie);

  const user = askUserPrompt(input, nonce);
  const tin = tokensOf(system) + tokensOf(user);
  const counter = `n:${today}`;
  const worst = neurons(neuronPrice(access.cfg.models[0]), tin, MAX_ANSWER_TOKENS);
  // Book the worst case first, so two answers at once cannot both pass the cap.
  if (!(await tally.reserve(env.ASK, counter, worst, CEILINGS[audience], today))) {
    if (shares) await tally.settle(visitorKv, visitor.key, -1);
    return fail(429, audience === 'guest' ? 'guests' : 'cap', checked.setCookie);
  }

  // The call's event is written when the stream has ended, so it counts the answer too.
  let event = null;
  const ai = await callModel({
    feature: 'ask', env, binding: env.AI, system, user,
    // The event keeps a salted hash of the question, never its text (T1139, E4).
    queryHash: await hashQuery(input.question, env.AI_EVENTS_SALT || 'carta-ask'), waitUntil,
    stream: true, temperature: 0.2, maxOutputTokens: MAX_ANSWER_TOKENS,
    eventSink: (ev) => (['ok', 'fallback'].includes(ev.outcome) ? void (event = ev) : writeEvent(env, ev, { waitUntil })),
  });
  // Every model's budget spent reads as the cap (the app keeps its facts answer).
  // No model wrote anything, so the booking is handed back (T1206, T1137-f):
  // a run of failures must not eat the day's Neurons, nor the visitor's answers.
  if (!ai.ok) {
    await tally.settle(env.ASK, counter, -worst);
    if (shares) await tally.settle(visitorKv, visitor.key, -1);
  }
  if (!ai.ok) return fail(ai.status, ai.code === 'global_cap' ? 'cap' : ai.code === 'no_ai' || ai.code === 'config' ? 'off' : 'model', checked.setCookie);
  const stream = ai.stream;
  const model = { id: ai.model, ...neuronPrice(ai.model) };

  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let text = '';
  let shown = '';
  let buf = '';
  let cut = false;
  let ended = false;
  const guard = makeStreamGuard({ systemText: system });
  const send = (ctl, safe) => {
    if (!safe) return;
    shown += safe;
    ctl.enqueue(enc.encode(`data: ${JSON.stringify({ t: safe })}\n\n`));
  };
  // Settle the booking at what the answer really took (all of it, shown or
  // not), write its event, and keep only what the guard let out.
  let closed = false;
  const close = (keep) => {
    if (closed) return;
    closed = true;
    const real = neurons(model, tin, tokensOf(text));
    waitUntil((async () => {
      await tally.settle(env.ASK, counter, real - worst);
      if (keep) await env.ASK.put(key, shown, { expirationTtl: CACHE_TTL });
      if (event) await writeEvent(env, withStreamOutput(event, { outputChars: text.length, neurons: neuronPrice(ai.model) }));
    })());
  };
  const out = new TransformStream({
    transform(chunk, ctl) {
      buf += dec.decode(chunk, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) {
        cut ||= isCut(line.trim());
        ended ||= isEnd(line.trim());
        const p = pieceOf(line.trim());
        if (p == null) continue;
        text += p;
        send(ctl, guard.push(p));
      }
    },
    flush(ctl) {
      cut ||= isCut(buf.trim()) || !(ended || isEnd(buf.trim()));
      const p = pieceOf(buf.trim());
      if (p != null) { text += p; send(ctl, guard.push(p)); }
      send(ctl, guard.end());
      const { withdrawn, dropped } = guard.state;
      ctl.enqueue(enc.encode(`event: done\ndata: ${JSON.stringify({
        cached: false, model: model.id, ...(cut ? { cut: true } : {}), ...(withdrawn || dropped ? { guard: withdrawn ? 'withdrawn' : 'dropped' } : {}),
      })}\n\n`));
      close(shown.trim() && !withdrawn && !cut);
    },
    // The traveller left half way: what was written still counts, and is not kept.
    cancel() { close(false); },
  });
  return new Response(stream.pipeThrough(out), {
    headers: checked.setCookie ? { ...HEADERS, 'set-cookie': checked.setCookie } : HEADERS,
  });
}


#!/usr/bin/env node
/*
 * Which way of reading an Ask question is best (ROADMAP E1): the same questions,
 * the same scorer (what the chat shows, adapters/any-question.mjs observeScreen and
 * judge), four ways:
 *
 *   rules    src/lib/ask/read.js, as the chat reads today
 *   fields   a model fills closed fields, code checks them and answers (src/lib/ask/fields.js)
 *   merged   both, field by field (fields.js MERGE)
 *   unsure   the rules, and the fields only when the rules are unsure (fields.js whyUnsure)
 *
 * From continent-app/, with CARTA_PUBLIC at a catalogue when public/ has none:
 *
 *   node scripts/eval/ask-reader.mjs                      score every raw answer that is there
 *        [--dir <run folder>]     holds browser/ask-parse-raw-<A|B>-<batch>.txt and part-a/browser-key.json
 *        [--only A-d]             one prompt and one set of batches (d = dev, b = blind, e = dev-b, f = blind-b, g = blind-c)
 *        [--root <tree>]          the rules of another checkout, to hold them still while they are worked on
 *        [--verbose]              each dev question and which way read it right
 *   node scripts/eval/ask-reader.mjs --replay <file.jsonl>        score a recording of --record
 *   node scripts/eval/ask-reader.mjs --record <dev|dev-b|blind|blind-b|file.json> --out <file.jsonl> --prompt <file>
 *        [--yes] [--max-usd 1] [--limit n] [--with-harmful]
 *        the paid run: one Gemini call a question, the request the live function sends. Without --yes it
 *        prints the price and sends nothing. Needs GEMINI_API_KEY. A run that stops goes on where it was.
 *        --prompt may be left out once `ask-read` is in the prompt registry.
 *   node scripts/eval/ask-reader.mjs --record <set> --out <file.jsonl> --free [--rpm 8] [--model <id>] [--yes]
 *        the same on Google's free tier, with a key of a project WITHOUT billing: slow by itself, waits out a
 *        minute limit, stops cleanly at the day limit, and the same command goes on the next day. Google may
 *        use what is sent there to improve its products, so only our own made-up test questions go.
 *
 * The questions go in one fixed, shuffled order with the languages in turn: the first 200 are an honest first
 * number for every language. One run file holds one set and one model.
 *
 * No answer, no score: a way that needs fields and has none prints "not measured". An answer that cannot be
 * read counts as unread, and the rules answer that question, as they do for a traveller.
 *
 * Of every set but dev only counts are printed, and a recording holds ids and fields, never a question.
 */
import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogueAvailable } from './ask-eval.mjs';
import { observeScreen, outdoorAvailable, readTurn, screenEnv } from './adapters/any-question.mjs';
import { countsOf, fmtShare, judge, lostAt, splitLine } from './any-question-lib.mjs';
import { REPO } from './lib/results.mjs';
import { checkFields, mergeReadings, namesToLookUp, parseAnswer, readFields, whyUnsure } from '../../src/lib/ask/fields.js';
import { MAX_FIELDS_TOKENS, requestFor } from '../../functions/api/ask/read.js';
import { AI_FEATURES, callModel } from '../../functions/_lib/aiModels.js';
import { PRICE_USD_PER_M } from '../../functions/_lib/aiConfig.mjs';
import { estTokens, estimateCostUsd } from '../../functions/_lib/aiEvents.mjs';
import * as prompts from '../../functions/_lib/prompts.js';

export const WAYS = ['rules', 'fields', 'merged', 'unsure'];
export const RUN_DIR = join(REPO, '.work', '2026-11-19-fix-ai4');
const ANY = join(REPO, 'evals', 'any-question');
const SETS = { dev: join(REPO, 'evals', 'golden', 'ask', 'set.json'), blind: join(ANY, 'blind-2026-12.json'), 'dev-b': join(ANY, 'dev-2026-12b.json'), 'blind-b': join(ANY, 'blind-2026-12b.json'), 'blind-c': join(ANY, 'blind-2026-12c.json') };
/** Which set a letter in a batch's name stands for. */
const TAGS = { d: 'dev', b: 'blind', e: 'dev-b', f: 'blind-b', g: 'blind-c' };
const OPEN = [SETS.dev, SETS['dev-b'], SETS['blind-b'], SETS['blind-c']]; // blind-b and blind-c were scored and then opened (2026-12-25); everything else is held out: counts alone
const BATCH = 20; // questions in one message of the browser test (make-browser-batches.mjs SIZE)
const MODEL = 'gemini-3.5-flash-lite';
const NOW = '2026-11-22'; // the day the dev set is asked on

// ---- The questions ------------------------------------------------------------

/** A set as cases: { name, held, now, cases }. Everything but the two dev sets is held out. */
export function loadSet(name) {
  const path = SETS[name] || resolve(name);
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  const cases = raw.cases || raw.rows.map((r) => ({ id: r.id, ...r.input, expect: r.expect }));
  return { name, held: !OPEN.includes(path), now: raw.now || NOW, cases };
}
const isHarmful = (c) => c.type === 'harmful' || c.expect?.kind === 'refuse';

// ---- The answers ----------------------------------------------------------------

/** The neutral ids of one browser batch: "d-2" is the second twenty of the d ids. */
export function idsOfBatch(key, batch) {
  const [, tag, n] = /^([a-z]+)-(\d+)$/.exec(batch) || [];
  const all = Object.keys(key).filter((id) => id.replace(/\d+$/, '') === tag).sort();
  return all.slice((n - 1) * BATCH, n * BATCH);
}

/** The raw browser answers in a run folder, by prompt and set: { 'A-d': { batches, answers: Map(case id -> raw | null), broken } }. */
export function browserAnswers(dir) {
  const folder = join(dir, 'browser');
  const files = existsSync(folder) ? readdirSync(folder).map((f) => /^ask-parse-raw-([A-Z])-(([a-z]+)-\d+)\.txt$/.exec(f)).filter(Boolean) : [];
  if (!files.length) return {};
  const key = JSON.parse(readFileSync(join(dir, 'part-a', 'browser-key.json'), 'utf8'));
  const out = {};
  for (const [file, prompt, batch, tag] of files) {
    const text = readFileSync(join(folder, file), 'utf8');
    if (!text.trim()) continue; // still being saved
    const { items, whole } = parseAnswer(text);
    const g = (out[`${prompt}-${tag}`] ||= { batches: [], answers: new Map(), broken: 0 });
    g.batches.push(batch);
    if (!whole) g.broken++;
    for (const id of idsOfBatch(key, batch)) g.answers.set(key[id], items.find((x) => x.id === id) || null);
  }
  return out;
}

/** A recording: the same map, with the milliseconds and dollars of each call. */
export function recordedAnswers(path) {
  const lines = readFileSync(path, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const calls = lines.filter((l) => l.id);
  return { set: lines[0].set, model: lines[0].model, prompt: lines[0].prompt || null, free: !!lines[0].free, answers: new Map(calls.map((l) => [l.id, l.fields || null])), calls: new Map(calls.map((l) => [l.id, l])) };
}

// ---- The four ways ----------------------------------------------------------------

/** The gazetteer's towns for several names, through the scorer's own reader of the files. */
function gazFor(names) {
  const one = (name) => readTurn({}, {}, { readQuestion: (_, ctx) => ctx.gaz || { lookUp: name } });
  const got = names.map(one);
  return got.length ? { towns: got.flatMap((g) => g.towns), areas: got[0].areas } : null;
}

async function score(c, env, read) {
  try {
    const obs = await observeScreen(c, { env, read });
    const j = judge(c, obs);
    return { obs, ...j, lost: lostAt(c, obs, j.causes) };
  } catch {
    // An error is a miss and never prints the question.
    return { obs: { hedged: false }, accurate: false, kept: false, graceful: false, causes: ['threw'], kinds: [], lost: null };
  }
}

/** Every case each way: { ways: { rules: rows, ... }, why: Map(id -> reasons), readMs, unread }. Without `answers` only the rules. */
export async function scoreWays(cases, env, answers = null) {
  const ways = Object.fromEntries((answers ? WAYS : ['rules']).map((w) => [w, []]));
  const why = new Map();
  const readMs = [];
  let unread = 0;
  for (const c of cases) {
    const at = { id: c.id, type: c.type, group: c.group || c.type, lang: c.lang };
    let ruled = null;
    const rules = await score(c, env, (turn, ctx, own) => {
      const t0 = performance.now();
      ruled = own(turn, ctx);
      readMs.push(performance.now() - t0);
      return ruled;
    });
    ways.rules.push({ ...at, ...rules });
    const reasons = ruled ? whyUnsure(ruled, { q: c.q, lang: c.lang, ref: c.prev?.ref || null }) : [];
    why.set(c.id, reasons);
    if (!answers) continue;
    const raw = answers.get(c.id);
    const fields = checkFields(raw, c.q, { last: !!c.prev });
    if (!fields) unread++;
    // The browser test never saw the harmful questions: the rules read those in every way.
    const by = (make) => (!fields || !ruled ? rules : score(c, env, (turn, ctx) => {
      const own = { ...ctx, q: c.q, ref: turn.ref, now: env.today };
      return make(ruled, fields, { ...own, gaz: gazFor(namesToLookUp(fields, own)) });
    }));
    const read = await by(readFields);
    ways.fields.push({ ...at, ...read });
    ways.merged.push({ ...at, ...await by(mergeReadings) });
    ways.unsure.push({ ...at, ...(reasons.length ? read : rules) });
  }
  return { ways, why, readMs, unread };
}

// ---- Numbers ------------------------------------------------------------------------

const quantile = (list, p) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] : null; };
const pct = (k, n) => (n ? `${((100 * k) / n).toFixed(1)}%` : 'n/a');
const worst = (per) => Object.entries(per).filter(([, x]) => x.n >= 10).sort((a, b) => a[1].accurate / a[1].n - b[1].accurate / b[1].n)[0];
const worstText = (w) => (w ? `${w[0]} ${w[1].accurate} of ${w[1].n}` : 'none with 10 questions');

/** What a way costs and how long it takes, from the calls it makes. null without a recording. */
export function costOf(way, ids, calls, why) {
  if (way === 'rules') return { usdPer1000: 0, ms: [], share: 0 };
  if (!calls) return null;
  const sent = ids.filter((id) => calls.has(id) && (way !== 'unsure' || why.get(id)?.length));
  const usd = sent.reduce((n, id) => n + (calls.get(id).usd || 0), 0);
  return { usdPer1000: ids.length ? (1000 * usd) / ids.length : 0, ms: sent.map((id) => calls.get(id).ms), share: sent.length / (ids.length || 1) };
}

/** The lines of one report: counts alone, so any set can be printed. */
export function report(title, { ways, why, readMs, unread }, calls = null) {
  const ids = ways.rules.map((r) => r.id);
  const out = [`${title}: ${ids.length} questions${ways.fields ? `, ${unread} unread (the rules answered those)` : ''}`];
  for (const way of WAYS) {
    const rows = ways[way];
    if (!rows) { out.push(`  ${way}: not measured (no answers of the model)`); continue; }
    const c = countsOf(rows);
    out.push(`  ${way}: right ${c.all.accurate.k} of ${c.all.n}, ${fmtShare(c.all.accurate, c.all.n)}`);
    if (way !== 'rules') {
      const gained = rows.filter((r, i) => r.accurate && !ways.rules[i].accurate).length;
      const lost = rows.filter((r, i) => !r.accurate && ways.rules[i].accurate).length;
      out.push(`    against the rules: ${gained} won, ${lost} lost`);
    }
    out.push(`    ${Object.entries(c.lang).sort().map(([l, x]) => `${l} ${x.accurate}/${x.n}`).join(', ')}; worst language ${worstText(worst(c.lang))}; worst type ${worstText(worst(c.type))}`);
    if (c.split.misses) out.push(`    misses by cause: ${Object.entries(c.causes).map(([k, n]) => `${n} x ${k}`).join('; ')}`);
    out.push(`    wrong without a hedge ${c.unhedged.ungraceful.k}; wrong and nothing on the screen says so ${c.unhedged.sure.k}, ${fmtShare(c.unhedged.sure, c.all.n)}`);
    out.push(`    ${splitLine(c.split)}`);
    const cost = costOf(way, ids, calls, why);
    const ms = way === 'rules' ? readMs : cost?.ms;
    out.push(`    ${ms?.length ? `${way === 'rules' ? 'reading here' : 'the call'} ${Math.round(quantile(ms, 0.5))} ms median, ${Math.round(quantile(ms, 0.95))} ms p95` : 'time not measured'}; ${cost ? `USD ${cost.usdPer1000.toFixed(2)} per 1,000 questions` : 'cost not measured'}`);
  }
  out.push(...unsureLines(ways.rules, why));
  return out;
}

/** Way four's reach without any model: the share it sends on, and how many of the rules' misses are in it. */
export function unsureLines(rows, why) {
  const sent = rows.filter((r) => why.get(r.id)?.length);
  const miss = rows.filter((r) => !r.accurate);
  const caught = miss.filter((r) => why.get(r.id)?.length);
  const by = {};
  for (const r of sent) for (const w of why.get(r.id)) { by[w] ||= [0, 0]; by[w][0]++; if (!r.accurate) by[w][1]++; }
  return [
    `  unsure: ${sent.length} of ${rows.length} sent on (${pct(sent.length, rows.length)}), holding ${caught.length} of the rules' ${miss.length} misses (${pct(caught.length, miss.length)}); at best ${rows.length - miss.length + caught.length} of ${rows.length} right`,
    `    by reason, sent and missed: ${Object.entries(by).sort((a, b) => b[1][0] - a[1][0]).map(([k, [n, m]]) => `${k} ${n}/${m}`).join(', ') || 'none'}`,
  ];
}

// ---- The paid run ----------------------------------------------------------------------

/** What one question costs: the real request's length, and an answer of the length the model gave in the browser test (380 characters; JSON runs near 3 a token). */
export const ANSWER_TOKENS = Math.ceil(380 / 3);
export function priceOf(cases, text, { today = NOW, model = MODEL } = {}) {
  const sizes = cases.map((c) => { const r = requestFor({ q: c.q, prev: c.prev?.ref?.city, text, today, nonce: '0'.repeat(12) }); return estTokens(r.system.length + r.user.length); });
  const usd = (tokensOut) => sizes.reduce((n, tokensIn) => n + estimateCostUsd({ provider: 'gemini', model, tokensIn, tokensOut }), 0);
  const tokensIn = sizes.length ? Math.round(sizes.reduce((a, b) => a + b, 0) / sizes.length) : 0;
  return { calls: cases.length, tokensIn, usd: usd(ANSWER_TOKENS), usdMost: usd(MAX_FIELDS_TOKENS), usdPer1000: sizes.length ? (1000 * usd(ANSWER_TOKENS)) / sizes.length : 0 };
}

const FAILS_IN_A_ROW = 5;
/** The free tier: calls a minute, how long one call may take, and how often a minute limit is waited out before it counts as the day's. */
export const FREE_RPM = 8;
const FREE_CALL_MS = 30_000;
const WAITS_IN_A_ROW = 4;
const MINUTE_MS = 60_000;
/** The app gives a reading this long (functions/_lib/aiModels.js ask-read). */
export const APP_MS = AI_FEATURES['ask-read'].budgetMs;

const hashOf = (x) => { let h = 2166136261; for (const c of `ask-read ${x}`) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; };
/** One fixed, shuffled order with the languages in turn, so a run that stops halfway is a fair sample of each. */
export function inOrder(cases) {
  const by = new Map();
  for (const c of [...cases].sort((a, b) => hashOf(a.id) - hashOf(b.id) || (a.id < b.id ? -1 : 1))) by.set(c.lang, [...(by.get(c.lang) || []), c]);
  const lists = [...by].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, l]) => l);
  return Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.map((l) => l[i])).flat().filter(Boolean);
}

/** A 429 of Google: { day, waitMs }. Only the kind of limit is read; its text can repeat the request and is never kept. */
export function limitOf(body) {
  const details = Array.isArray(body) ? body[0]?.error?.details : body?.error?.details;
  const list = Array.isArray(details) ? details : [];
  const ids = list.flatMap((d) => (Array.isArray(d?.violations) ? d.violations : [])).map((v) => `${v?.quotaId || ''} ${v?.quotaMetric || ''}`).join(' ');
  const s = /^(\d+(?:\.\d+)?)s$/.exec(list.map((d) => d?.retryDelay).find(Boolean) || '')?.[1];
  return { day: /per_?day/i.test(ids), waitMs: s ? Math.ceil(Number(s) * 1000) : null };
}

/** An error in words that hold neither the key nor an address. */
export const safeText = (e, key = '') => {
  const s = String(e?.message || e).replace(/https?:\/\/\S+/g, '<address>');
  return key ? s.split(key).join('<key>') : s;
};

/** What the command ends with, so that a list of runs can stop: 3 at a day limit (go on tomorrow), 2 after failures in a row, 0 when it is done. */
export const exitCode = (stopped) => ({ day: 3, failures: 2 })[stopped] || 0;

/** One call a question, one line each. Stops at maxUsd, and after five failures in a row (a wrong key, a spent quota). `free`: at `rpm` a minute, and a limit is waited out or ends the day. */
export async function record({ set, cases: all, text, prompt = null, out, key, maxUsd, fetchImpl, model = MODEL, free = false, rpm = FREE_RPM, wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); }), now = Date.now, log = console.log }) {
  const cases = inOrder(all);
  const done = existsSync(out) ? recordedAnswers(out) : null;
  if (!done) appendFileSync(out, `${JSON.stringify({ set: set.name, now: set.now, recorded: new Date().toISOString().slice(0, 10), model, ...(prompt ? { prompt } : {}), ...(free ? { free: true } : {}) })}\n`);
  else if (done.set !== set.name) throw new Error(`${out} is a recording of "${done.set}"`);
  else if (done.model !== model) throw new Error(`${out} is a recording with ${done.model}: give --out another file for ${model}`);
  // Without a version in the file it was version 2 that asked.
  else if (prompt && (done.prompt || 2) !== prompt) throw new Error(`${out} is a recording with version ${done.prompt || 2} of the prompt: give --out another file for version ${prompt}`);
  let usd = 0; let n = 0; let bad = 0; let waits = 0; let stopped = null; let last = null;
  let limit = null;
  // What went wrong, by kind: a time-out, a status of the provider, or an answer without text (Google's filter gives one).
  const kinds = {};
  // The free run has no hurry: a slow answer is kept, with its time, and the status of a limit is looked at here.
  const patient = async (url, init) => {
    const resp = await (fetchImpl || fetch)(url, { ...init, signal: AbortSignal.timeout(FREE_CALL_MS) });
    if (resp.status === 429) limit = limitOf(await resp.clone().json().catch(() => null));
    return resp;
  };
  const most = priceOf(cases.slice(0, 1), text, { model }).usdMost;
  const left = cases.filter((c) => !done?.calls.has(c.id));
  for (let i = 0; i < left.length; i++) {
    const c = left[i];
    if (!free && usd + most > maxUsd) { stopped = 'money'; log(`stopped at USD ${usd.toFixed(4)}: the next call could pass --max-usd ${maxUsd}`); break; }
    if (free && last != null) { const rest = last + MINUTE_MS / rpm - now(); if (rest > 0) await wait(rest); }
    last = now(); limit = null;
    // Only the key and the one model: with the database's address in it, callModel would write these calls into the
    // live figures, and with the live chain a spent model would be answered by the next one.
    const ai = await callModel({ ...requestFor({ q: c.q, prev: c.prev?.ref?.city, text, today: set.now, nonce: Math.random().toString(16).slice(2, 14).padEnd(12, '0') }), env: { GEMINI_API_KEY: key, AI_ASK_READ_MODELS: model }, fetchImpl: free ? patient : fetchImpl });
    if (free && limit) {
      waits++;
      if (limit.day || waits > WAITS_IN_A_ROW) { stopped = 'day'; break; }
      await wait((limit.waitMs ?? MINUTE_MS) + 1000);
      i--; continue; // the same question again; nothing is written for it
    }
    waits = 0;
    const u = ai.usage || {};
    const cost = ai.ok ? estimateCostUsd({ provider: 'gemini', model: ai.model, tokensIn: u.in, tokensOut: u.out, thought: u.thought, cached: u.cached }) : 0;
    const ms = ai.ok ? ai.ms : (ai.attempts || []).reduce((s, a) => s + a.ms, 0);
    const item = ai.ok ? parseAnswer(ai.text).items[0] : null;
    bad = ai.ok ? 0 : bad + 1;
    const why = !ai.ok ? [ai.code, ai.attempts?.at(-1)?.status || ai.attempts?.at(-1)?.error].filter(Boolean).join(' ') : item ? null : ai.text ? 'not readable' : 'no text';
    if (why) kinds[why] = (kinds[why] || 0) + 1;
    // Free, a call that failed is asked again by the next run.
    if (ai.ok || !free) appendFileSync(out, `${JSON.stringify({ id: c.id, fields: item || null, ms, usd: cost, in: u.in ?? null, out: u.out ?? null, thought: u.thought ?? null, tries: ai.attempts?.length ?? null, model: ai.model || null, ...(ai.ok ? {} : { fail: ai.code }) })}\n`);
    usd += cost; if (ai.ok || !free) n++;
    if (free && n && n % 25 === 0 && ai.ok) log(`  ${(done?.calls.size || 0) + n} of ${cases.length}`);
    if (bad >= FAILS_IN_A_ROW) { stopped = 'failures'; log(`STOPPED: ${bad} calls in a row failed (${why}). This is no day limit: a wrong key, or Google is down. Nothing is lost; start again when it is solved.`); break; }
  }
  const have = (done?.calls.size || 0) + n;
  if (stopped === 'day') log(`DAY LIMIT: Google gives this free key no more answers of ${model} today. That is no fault, and nothing is lost: ${have} of ${cases.length} questions are done and saved, ${cases.length - have} to go. Give the same command after 9:00 tomorrow (Belgian time); it asks none of them again.`);
  return { n, usd, have, of: cases.length, stopped, kinds };
}

// ---- The command ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
const has = (n) => argv.includes(n);
const arg = (n, fallback = null) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback; };

async function recordCommand() {
  const set = loadSet(arg('--record', 'dev'));
  const file = arg('--prompt');
  const text = file ? readFileSync(resolve(file), 'utf8') : prompts.askRead?.f.system;
  if (!text) throw new Error('no prompt: `ask-read` is not in the registry yet, so give one with --prompt <file>');
  const cases = inOrder(set.cases.filter((c) => has('--with-harmful') || !isHarmful(c))).slice(0, Number(arg('--limit', 1e9)));
  const free = has('--free');
  const model = arg('--model', MODEL);
  if (!PRICE_USD_PER_M[model]) throw new Error(`${model} is not on the price list (config/ai_models.json): ${Object.keys(PRICE_USD_PER_M).join(', ')}`);
  const rpm = Number(arg('--rpm', FREE_RPM));
  if (!(rpm > 0 && rpm <= 60)) throw new Error('--rpm is a number from 1 to 60');
  const p = priceOf(cases, text, { model });
  const file2 = arg('--out');
  const before = file2 && existsSync(resolve(file2)) ? recordedAnswers(resolve(file2)).calls.size : 0;
  if (free) {
    console.log(`${p.calls} calls to ${model} for the whole set, ${before} done, ${p.calls - before} to go: about ${Math.ceil((p.calls - before) / rpm)} minutes at ${rpm} a minute, over more days if the day limit is lower.`);
    console.log(`Cost: free tier, 0 paid. For information, the paid price of the whole set is about USD ${p.usd.toFixed(2)}, per 1,000 questions about USD ${p.usdPer1000.toFixed(2)}.`);
  } else console.log(`${p.calls} calls to ${model}, about ${p.tokensIn} tokens in and ${ANSWER_TOKENS} out each: about USD ${p.usd.toFixed(2)}, at most USD ${p.usdMost.toFixed(2)}. Per 1,000 questions about USD ${p.usdPer1000.toFixed(2)}. ${set.cases.length - cases.length} questions left out.`);
  if (!has('--yes')) { console.log('Nothing was sent. Add --yes to send them.'); return; }
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set');
  const out = arg('--out');
  if (!out) throw new Error('--out <file.jsonl> is needed');
  const r = await record({ set, cases, text, prompt: file ? null : prompts.askRead.version, out: resolve(out), key, maxUsd: Number(arg('--max-usd', 1)), model, free, rpm });
  console.log(`${r.n} calls now, ${r.have} of ${r.of} questions done, ${free ? `free tier, 0 paid (paid it would be USD ${r.usd.toFixed(4)})` : `USD ${r.usd.toFixed(4)}`}. ${Object.keys(r.kinds).length ? `Without an answer: ${Object.entries(r.kinds).map(([k, x]) => `${x} x ${k}`).join(', ')}. ` : ''}Score them: node scripts/eval/ask-reader.mjs --replay ${out}`);
  process.exitCode = exitCode(r.stopped);
}

/** Each dev question some way got wrong: which ways read it right, and what the check dropped. */
function verboseLines(cases, { ways, why }, answers) {
  return cases.map((c, i) => {
    const marks = WAYS.map((w) => (ways[w]?.[i].accurate ? w : '-')).join(' ');
    if (WAYS.every((w) => ways[w]?.[i].accurate)) return null;
    const f = checkFields(answers.get(c.id), c.q, { last: !!c.prev });
    return `  ${c.id} ${c.lang} ${JSON.stringify(c.q)} [${marks}] act ${f?.act || 'unread'}${f?.dropped.length ? `, dropped ${f.dropped}` : ''}; fields sees ${ways.fields[i].obs.view} (${ways.fields[i].causes}); merged ${ways.merged[i].obs.view} (${ways.merged[i].causes}); unsure ${why.get(c.id)}`;
  }).filter(Boolean);
}

async function scoreCommand() {
  if (!catalogueAvailable() || !outdoorAvailable()) throw new Error('no catalogue: set CARTA_PUBLIC to a folder like continent-app/public. Nothing was scored.');
  const root = arg('--root');
  const kit = (await screenEnv({ root })).kit;
  const show = async (title, set, answers, calls) => {
    const env = await screenEnv({ now: set.now, kit, root });
    const cases = answers ? set.cases.filter((c) => answers.has(c.id)) : set.cases;
    const res = await scoreWays(cases, env, answers);
    console.log(report(title, res, calls).join('\n'));
    if (has('--verbose') && !set.held && answers) console.log(verboseLines(cases, res, answers).join('\n'));
  };
  if (has('--replay')) {
    const rec = recordedAnswers(resolve(arg('--replay', '')));
    const set = loadSet(rec.set);
    const of = set.cases.filter((c) => !isHarmful(c)).length;
    const late = [...rec.calls.values()].filter((l) => l.ms > APP_MS).length;
    console.log(`${rec.calls.size} of ${of} questions asked, ${rec.model}, version ${rec.prompt || 2} of the prompt${rec.free ? ', free tier' : ''}. ${late} answers took longer than the ${APP_MS / 1000} s the app waits; the app would have used the rules there.`);
    await show(`Recording of ${rec.set}`, set, rec.answers, rec.calls);
    return;
  }
  const all = browserAnswers(resolve(arg('--dir', RUN_DIR)));
  const names = Object.keys(all).filter((n) => !arg('--only') || n === arg('--only')).sort();
  for (const name of names) {
    const { batches, answers, broken } = all[name];
    const set = loadSet(TAGS[name.split('-')[1]]);
    await show(`Prompt ${name[0]}, ${set.name}, ${batches.length} batches${broken ? `, ${broken} of them broken JSON` : ''}`, set, answers, null);
  }
  if (!names.length) await show('Dev, no answers of the model yet', loadSet('dev'), null, null);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.chdir(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  (has('--record') ? recordCommand() : scoreCommand()).catch((e) => { console.error(safeText(e, process.env.GEMINI_API_KEY)); process.exit(1); });
}

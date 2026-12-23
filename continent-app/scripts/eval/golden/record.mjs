#!/usr/bin/env node
/**
 * Record real answers of the three Gemini features, once per prompt version (golden-labels
 * program, wave 6, audit row t1). Replay (adapters/golden-replay.mjs) scores them in CI with no
 * model, so a prompt or model change is judged on what Gemini actually returned.
 *
 *   node scripts/eval/golden/record.mjs <plan-day|parse-booking|suggest-city>
 *        [--set dev|heldout|all] [--limit n] [--url <function url>] [--provider gemini]
 *        [--out <file>] [--dry-run] [--estimate] [--allow-remote] [--verbose]
 *
 *   plan-day       the 20 cases of plan-day/cases.json (no dev or held-out split: --set is ignored)
 *   parse-booking  the golden booking set, text imports: dev 162 rows, heldout 38, all 200
 *   suggest-city   the 6 decks of suggest-city/set.json (no split). The audit asks for 30 decks;
 *                  that set is NOT built yet, so a recording today covers 6.
 *
 *   --dry-run      print every request, send nothing, write nothing, need no key
 *   --estimate     print the call count and a token and cost estimate from the built prompts
 *                  (no network, no key); also part of --dry-run output
 *   --out          where to write; default evals/golden/recordings/<feature>/<prompt-id>@<version>-<sha12>/<date>.json
 *
 * Serve the function locally first (see docs/owner/golden-labels.md, "Paid recording run (t1)"),
 * then, from continent-app/:
 *
 *   SUPABASE_ANON_KEY=<local anon key> CARTA_JWT=<local user token> \
 *   node scripts/eval/golden/record.mjs plan-day
 *
 * Quota. Every case spends one plan unit through the function's own quota check, and the local
 * database ships a free tier of 2 plans (supabase/migrations/007_passes.sql, 021, 044) and a global
 * cap of AI_GLOBAL_DAILY_CAP (default 200). A run of 226 calls hits both unless you raise them
 * locally first: AI_GLOBAL_DAILY_CAP=1000 in supabase/.env.local and, on the LOCAL database only,
 * `update public.plan_tiers set ai_plans = 1000 where tier = 'free'`. Steps, the anon key and the
 * test user token: docs/owner/golden-labels.md, "Paid recording run (t1)". A failed case with
 * `user_cap` or `global_cap` is a quota limit, not a model failure; the recorder stops at the first one.
 *
 * Only a local or preview function: a *.supabase.co URL is refused without --allow-remote, since
 * each case spends a quota unit on the live function. The recorder calls the project's function
 * only, never a provider and never the Claude API: the provider call is the function's, through
 * aiModels (Gemini). No new dependency.
 *
 * What a function returns is its guarded answer (the shipped path already ran sanitize and the
 * guard), not the raw model text. A recording keeps exactly that, as the replay scorer takes it:
 * the guard runs again and changes nothing it already cleaned.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCases, referencePlan } from '../plan-day/plan-day-lib.mjs';
import { recordAll as recordPlanDay, requestFor as planDayRequest } from '../plan-day/record.mjs';
import { buildPrompt as planDayPrompt } from '../../../../supabase/functions/plan-day/prompt.mjs';
import { buildPrompt as bookingPrompt } from '../../../../supabase/functions/parse-booking/prompt.mjs';
import { sanitizeTripContext } from '../../../../supabase/functions/parse-booking/logic.mjs';
import { buildPrompt as cityPrompt } from '../../../../supabase/functions/suggest-city/prompt.mjs';
import { sanitizeTownCandidates } from '../../../../supabase/functions/suggest-city/logic.mjs';
import { cleanText } from '../../../../supabase/functions/plan-day/logic.mjs';
import { systemRules } from '../../../../supabase/functions/_shared/aiGuard.mjs';
import { loadPrompt } from '../../../../scripts/prompts/lib.mjs';
import { goldenDir, loadSurface, today } from './lib/rows.mjs';
import { FEATURES, FORMAT, currentPrompt, recordingDir, recordingsRoot } from './lib/recordings.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const EVAL = resolve(here, '..');
const NONCE = '0123456789ab';

export const DEFAULT_URLS = Object.fromEntries(FEATURES.map((f) => [f, `http://127.0.0.1:54321/functions/v1/${f}`]));

/**
 * Gemini API prices in US dollars per 1M tokens, standard paid tier, text input and output (output
 * includes thinking tokens). Read from the official page on 2026-12-07. The two aliases in the
 * model chain (gemini-flash-lite-latest, gemini-flash-latest) are not listed on the page: their
 * price is not verified, so a cost is given only when every model seen has a price here.
 */
export const PRICE_SOURCE = { url: 'https://ai.google.dev/gemini-api/docs/pricing (redirects to https://aistudio.google.com/docs/pricing)', read_on: '2026-12-07' };
export const PRICES = {
  'gemini-3.5-flash-lite': { in: 0.3, out: 2.5 },
  'gemini-3.1-flash-lite': { in: 0.25, out: 1.5 },
};
/** The thinking budget the suggest-city function's own comment reports for a 120-candidate call; billed as output. Used only for the upper estimate. */
export const THINKING_TOKENS_PER_CALL = 2000;

/* ---- the cases of each feature and the request each one sends ---- */

/** Items to record: [{ id, split, ... }]. */
export function selectItems(feature, { set = 'all', limit = null, dir = goldenDir() } = {}) {
  if (!FEATURES.includes(feature)) throw new Error(`unknown feature ${feature} (one of ${FEATURES.join(', ')})`);
  if (!['dev', 'heldout', 'all'].includes(set)) throw new Error(`--set must be dev, heldout or all, not ${set}`);
  let items;
  if (feature === 'plan-day') items = loadCases().cases.map((c) => ({ id: c.id, split: 'dev', c }));
  else if (feature === 'suggest-city') items = JSON.parse(readText(join(EVAL, 'suggest-city', 'set.json'))).cases.map((c) => ({ id: c.id, split: 'dev', c }));
  else {
    const s = loadSurface('booking', dir);
    const rows = set === 'dev' ? s.set.rows : set === 'heldout' ? s.heldout.rows : [...s.set.rows, ...s.heldout.rows];
    items = rows.map((r) => ({ id: r.id, split: r.split, row: r }));
  }
  return limit != null ? items.slice(0, limit) : items;
}

function readText(p) { return readFileSync(p, 'utf8'); }

/** The request body one item sends, as the app would send it. */
export function requestOf(feature, item) {
  if (feature === 'plan-day') return planDayRequest(item.c);
  if (feature === 'parse-booking') {
    const i = item.row.input;
    return { text: i.text, context: i.context, lang: i.lang };
  }
  const c = item.c;
  return { stay: c.stay, focus: c.focus, interests: c.interests || [], freeText: c.freeText || '', lang: c.lang, candidates: c.candidates };
}

/** The answer text kept for replay, or { reason } when the response is no answer. Pure. */
export function answerOf(feature, status, body) {
  if (feature === 'parse-booking') {
    if (status === 200 && body?.code === 'nothing_found') return { answer: JSON.stringify({ summary: body.summary || '', bookings: [], activities: [] }), model: body.meta?.model };
    if (status >= 200 && status < 300 && Array.isArray(body?.bookings)) return { answer: JSON.stringify({ summary: body.summary || '', bookings: body.bookings, activities: body.activities || [] }), model: body.meta?.model, meta: body.meta };
  } else if (feature === 'suggest-city') {
    if (status >= 200 && status < 300 && Array.isArray(body?.suggestions)) return { answer: JSON.stringify({ suggestions: body.suggestions }), model: body.meta?.model, meta: body.meta };
  }
  return { reason: `${status} ${body?.code || 'no answer'}` };
}

/**
 * Send every item. fetchImpl is injected so a test answers for the function. Returns
 * { answers, meta } with meta { models, cached, failed, tokens }; never throws on one bad case.
 * plan-day goes through plan-day/record.mjs's recordAll unchanged.
 */
export async function recordFeature({ feature, items, url, anonKey = '', jwt = '', fetchImpl = fetch, log = () => {} }) {
  const meta = { models: {}, cached: [], failed: {}, tokens: null, grounded: 0, stopped: null };
  const answers = {};
  if (feature === 'plan-day') {
    const r = await recordPlanDay({ cases: items.map((i) => i.c), url, anonKey, jwt, fetchImpl, log });
    for (const [k, v] of Object.entries(r)) if (k !== '_meta') answers[k] = v;
    return { answers, meta: { ...meta, models: r._meta.models, cached: r._meta.cached, failed: r._meta.failed } };
  }
  for (const it of items) {
    let res;
    let body = null;
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: anonKey, authorization: `Bearer ${jwt}` },
        body: JSON.stringify(requestOf(feature, it)),
      });
      try { body = await res.json(); } catch { body = null; }
    } catch (e) {
      meta.failed[it.id] = `network: ${e.message}`;
      log(`fail ${it.id} network ${e.message}`);
      continue;
    }
    const a = answerOf(feature, res.status, body);
    if (a.reason) {
      meta.failed[it.id] = a.reason;
      log(`fail ${it.id} ${a.reason}`);
      // A quota refusal is the same for every case after it: stop instead of sending the rest into the wall.
      if (/user_cap|global_cap/.test(a.reason)) { meta.stopped = a.reason; log(`stopping: ${a.reason} is a quota limit, not the model (see "Paid recording run (t1)")`); break; }
      continue;
    }
    answers[it.id] = a.answer;
    const model = a.model || 'unknown';
    meta.models[model] = (meta.models[model] || 0) + 1;
    if (a.meta?.cached) meta.cached.push(it.id);
    if (a.meta?.grounded) meta.grounded += 1;
    const u = a.meta?.usage;
    if (u && Number.isFinite(u.in) && Number.isFinite(u.out)) meta.tokens = { in: (meta.tokens?.in || 0) + u.in, out: (meta.tokens?.out || 0) + u.out };
    log(`ok   ${it.id} ${model}${a.meta?.cached ? ' (cached)' : ''}`);
  }
  return { answers, meta };
}

/* ---- the estimate ---- */

/** The user prompt and system rules a function builds for one item, as text. Never throws: { error } instead. */
export function builtPrompt(feature, item) {
  const security = systemRules(NONCE);
  try {
    if (feature === 'plan-day') {
      const r = planDayRequest(item.c);
      const month = Number(String(r.date).slice(5, 7));
      const user = planDayPrompt({
        city: r.dest.city, country: r.dest.country, dateISO: r.date, month, groupSize: r.groupSize, pace: r.pace, vibe: r.vibe, avoidHills: false, freeText: '', lang: r.lang,
        hasStay: !!r.stay, candidates: r.candidates, wantEvents: false, refine: false, prevStops: [], profile: r.profile, mustInclude: r.mustInclude, days: 1, nonce: NONCE,
      });
      return { security, user };
    }
    if (feature === 'parse-booking') {
      const i = item.row.input;
      return { security, user: bookingPrompt({ context: sanitizeTripContext(i.context), lang: i.lang, hasFiles: false, text: cleanText(i.text, 20000), nonce: NONCE }) };
    }
    const c = item.c;
    return { security, user: cityPrompt({ stayLabel: 'their stay', focus: c.focus, interests: c.interests || [], freeText: cleanText(c.freeText || '', 160), lang: c.lang, candidates: sanitizeTownCandidates(c.candidates), groundedFormat: true, nonce: NONCE }) };
  } catch (e) {
    return { security, user: '', error: String(e.message || e) };
  }
}

/** The answer the eval already holds for an item: its size is the output-token assumption. */
function referenceAnswerChars(feature, item) {
  if (feature === 'plan-day') return JSON.stringify(referencePlan(item.c)).length;
  if (feature === 'parse-booking') return JSON.stringify(item.row.expect).length;
  const ref = JSON.parse(readText(join(EVAL, 'suggest-city', 'answers.json')));
  return String(ref.answers?.[item.id] ?? '').length;
}

/** Calls, characters and tokens (characters divided by 4) of a feature's items. Pure given the repo files. */
export function estimateFeature(feature, items) {
  let inChars = 0; let outChars = 0; let errors = 0;
  for (const it of items) {
    const p = builtPrompt(feature, it);
    if (p.error) errors += 1;
    inChars += p.security.length + p.user.length;
    outChars += referenceAnswerChars(feature, it);
  }
  const calls = items.length;
  return { feature, calls, in_chars: inChars, out_chars: outChars, in_tokens: Math.ceil(inChars / 4), out_tokens: Math.ceil(outChars / 4), build_errors: errors };
}

/** Dollars at a model's price for an estimate, with and without the thinking allowance; null when the model has no verified price. */
export function costOf(est, model) {
  const p = PRICES[model];
  if (!p) return null;
  const usd = (inT, outT) => (inT * p.in + outT * p.out) / 1e6;
  return { model, base: usd(est.in_tokens, est.out_tokens), with_thinking: usd(est.in_tokens, est.out_tokens + THINKING_TOKENS_PER_CALL * est.calls) };
}

/** The usd cost of a finished recording from the tokens it saw, or null when the response carried none or a model has no price. */
export function recordedCost(models, tokens) {
  if (!tokens) return { cost_usd: null, cost_note: 'the responses carry no token counts' };
  const seen = Object.keys(models);
  if (!seen.length || seen.some((m) => !PRICES[m])) return { cost_usd: null, cost_note: `price not verified for ${seen.filter((m) => !PRICES[m]).join(', ') || 'any model'}` };
  const total = seen.reduce((t, m) => t + models[m], 0);
  let usd = 0;
  for (const m of seen) usd += (models[m] / total) * ((tokens.in * PRICES[m].in + tokens.out * PRICES[m].out) / 1e6);
  return { cost_usd: Math.round(usd * 10000) / 10000, cost_note: `prices read on ${PRICE_SOURCE.read_on}; calls split across models by count` };
}

/** The `_meta` of a recording. */
export function buildMeta({ feature, prompt, set, limit, url, provider, items, recorded, date = today(), at = new Date().toISOString() }) {
  const { cost_usd, cost_note } = recordedCost(recorded.meta.models, recorded.meta.tokens);
  return {
    format: FORMAT, feature,
    prompt_id: prompt.id, prompt_version: prompt.version, prompt_sha256: prompt.sha256, prompt_sha12: prompt.sha12, prompt_file: prompt.file, prompt_deps: prompt.deps,
    provider, models: recorded.meta.models, date, at, url, set, limit,
    cases: { asked: items.length, answered: Object.keys(recorded.answers).length },
    failed: recorded.meta.failed, stopped: recorded.meta.stopped ?? null, cached: recorded.meta.cached, grounded: recorded.meta.grounded || 0,
    tokens: recorded.meta.tokens, cost_usd, cost_note,
  };
}

/** The registry entry, checked against the prompt file: a registry that disagrees with its file is not "current". */
export function checkedPrompt(feature, registryPath) {
  const cur = currentPrompt(feature, registryPath);
  if (!cur) throw new Error(`prompts/registry.json has no prompt "${feature}"`);
  if (!registryPath) {
    const file = loadPrompt(cur.id);
    if (file.sha256 !== cur.sha256 || file.version !== cur.version) throw new Error(`the registry says ${cur.id} v${cur.version} ${cur.sha12} but its file hashes to v${file.version} ${file.sha256.slice(0, 12)}: run node scripts/prompts/registry.mjs check`);
    for (const [d, v] of Object.entries(cur.deps)) {
      const df = loadPrompt(d);
      if (df.sha256 !== v.sha256 || df.version !== v.version) throw new Error(`the registry says ${d} v${v.version} but its file differs: run node scripts/prompts/registry.mjs check`);
    }
  }
  return cur;
}

/* ---- the command ---- */

const argOf = (argv, k) => (argv.includes(k) && argv[argv.indexOf(k) + 1] && !argv[argv.indexOf(k) + 1].startsWith('--') ? argv[argv.indexOf(k) + 1] : null);

export function fmtEstimate(est) {
  const usd = (x) => (x == null ? 'price not verified' : `$${x.toFixed(4)}`);
  const lines = [`estimate for ${est.feature}: ${est.calls} calls, about ${est.in_tokens} input and ${est.out_tokens} output tokens (characters divided by 4; output sized from the reference answers)`];
  for (const m of Object.keys(PRICES)) {
    const c = costOf(est, m);
    lines.push(`  at ${m} ($${PRICES[m].in} in, $${PRICES[m].out} out per 1M): ${usd(c.base)}, or ${usd(c.with_thinking)} with ${THINKING_TOKENS_PER_CALL} thinking tokens per call`);
  }
  lines.push(`  gemini-flash-lite-latest and gemini-flash-latest: price not verified (aliases, not on the pricing page). Prices read ${PRICE_SOURCE.read_on} from ${PRICE_SOURCE.url}.`);
  return lines.join('\n');
}

export async function main(argv) {
  const feature = argv.find((a, i) => !a.startsWith('--') && !['--set', '--limit', '--url', '--out', '--provider'].includes(argv[i - 1]));
  if (!FEATURES.includes(feature)) { console.error(`usage: record.mjs <${FEATURES.join('|')}> [--set dev|heldout|all] [--limit n] [--url u] [--out file] [--dry-run] [--estimate] [--allow-remote]`); return 2; }
  const set = argOf(argv, '--set') || 'all';
  const limit = argOf(argv, '--limit') ? Number(argOf(argv, '--limit')) : null;
  if (limit != null && !(Number.isInteger(limit) && limit >= 1)) { console.error('--limit must be a whole number from 1'); return 2; }
  const url = argOf(argv, '--url') || DEFAULT_URLS[feature];
  let items;
  try { items = selectItems(feature, { set, limit }); } catch (e) { console.error(e.message); return 2; }
  if (feature !== 'parse-booking' && argOf(argv, '--set')) console.log(`note: ${feature} has no dev or held-out split; --set ${set} is ignored and every case is used.`);
  if (feature === 'suggest-city') console.log('note: this is the existing 6 decks. The audit\'s 30-deck set is not built yet.');
  let prompt;
  try { prompt = checkedPrompt(feature); } catch (e) { console.error(e.message); return 2; }

  if (argv.includes('--dry-run') || argv.includes('--estimate')) {
    if (argv.includes('--dry-run')) {
      let chars = 0;
      for (const it of items) {
        const body = JSON.stringify(requestOf(feature, it));
        chars += body.length;
        const extra = feature === 'plan-day' ? `${it.c.city}, ${it.c.candidates.length} candidates` : feature === 'parse-booking' ? `${it.row.input.lang} ${it.row.input.format}, ${it.row.input.text.length} text characters, ${it.split}` : `${it.c.lang}, ${it.c.candidates.length} candidates, focus ${it.c.focus ?? '-'}`;
        console.log(`${it.id}: ${extra}, request ${body.length} characters`);
        if (argv.includes('--verbose')) console.log(body);
      }
      console.log(`\ndry run: ${items.length} requests (${chars} characters) for ${url}, prompt ${prompt.id} v${prompt.version} ${prompt.sha12}. Nothing sent, nothing written.`);
    }
    console.log(fmtEstimate(estimateFeature(feature, items)));
    return 0;
  }

  if (/\.supabase\.co\b/.test(url) && !argv.includes('--allow-remote')) {
    console.error('refusing a hosted Supabase URL: every case spends a quota unit on the live function. Serve the function locally, or pass --allow-remote for a preview project.');
    return 2;
  }
  const { SUPABASE_ANON_KEY = '', CARTA_JWT = '' } = process.env;
  if (!CARTA_JWT) { console.error('Set CARTA_JWT (a local test user token) and SUPABASE_ANON_KEY (see the header).'); return 2; }
  const provider = argOf(argv, '--provider') || 'gemini';
  const recorded = await recordFeature({ feature, items, url, anonKey: SUPABASE_ANON_KEY, jwt: CARTA_JWT, log: console.log });
  const meta = buildMeta({ feature, prompt, set: feature === 'parse-booking' ? set : 'all', limit, url, provider, items, recorded });
  const outPath = argOf(argv, '--out') ? resolve(argOf(argv, '--out')) : join(recordingDir(recordingsRoot(), feature, prompt), `${meta.date}.json`);
  mkdirSync(dirname(outPath), { recursive: true });
  if (existsSync(outPath) && !argv.includes('--out')) console.log(`note: replacing the recording of the same day, ${outPath}`);
  writeFileSync(outPath, `${JSON.stringify({ _meta: meta, answers: recorded.answers }, null, 1)}\n`);
  console.log(`\n${meta.cases.answered} of ${meta.cases.asked} answers recorded in ${outPath}; models ${JSON.stringify(meta.models)}.`);
  if (meta.cached.length) console.log(`warning: ${meta.cached.length} answer(s) came from ai_plan_cache, not a fresh call: ${meta.cached.join(', ')}. Clear them and record again.`);
  if (Object.keys(meta.failed).length) console.log(`failed: ${JSON.stringify(meta.failed)}`);
  console.log(`cost: ${meta.cost_usd == null ? meta.cost_note : `$${meta.cost_usd} (${meta.cost_note})`}`);
  console.log('Score it: node scripts/eval/run.mjs golden-replay');
  return meta.cases.answered === meta.cases.asked ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}

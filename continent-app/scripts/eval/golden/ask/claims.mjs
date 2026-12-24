#!/usr/bin/env node
/*
 * The Ask claim sheet (golden-labels program, wave 2, items a2 and a3).
 *
 * An answer is cut into atomic claims, and each claim gets two labels:
 *   faithful  is the claim stated in the notes the answer was built from (the context pack)?
 *   correct   is it true in the real world today, by an outside source?
 * The owner fills both on a verify sheet; the draft columns are kept out of it.
 *
 *   node scripts/eval/golden/ask/claims.mjs                      the offline path: no model, 30 dev cases
 *   node scripts/eval/golden/ask/claims.mjs --answers file.json  live model answers, from
 *                                                                node scripts/ask-eval-live.mjs --endpoint ... --out file.json
 *   node scripts/eval/golden/ask/claims.mjs --apply filled.csv [--key <the sheet's key file>] [--claims file.json]
 *                                                                reads a filled sheet back into the claims file it
 *                                                                was made from (the key names it) and prints the shares
 *
 * The offline path is the one scripts/ask-eval-live.mjs builds the pack with (parseIntent, answerFacts,
 * composeAnswer, buildPack) and needs the shipped catalogue: continent-app/public, or CARTA_PUBLIC
 * (default: the main checkout's copy, read only). Without it the script says so and writes nothing.
 * It uses no retrieval, so the notes are the fact rows and the composed answer only. The answer
 * text is the composed facts answer (lead, picks with their reasons, table cells, notes).
 *
 * Outputs: evals/golden/ask/claims.json, or --out, and sheets/<date>-<that name>.csv (+ its private key file).
 * No model, no network.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REPO } from '../../lib/results.mjs';
import { goldenDir, guidelineSha, loadSurface, readJson, today, validateRow, writeJson } from '../lib/rows.mjs';
import { parseCsv, toCsv } from '../lib/sheet.mjs';
import { VERIFY_NOTE, claimsOf, draftCorrect, draftFaithful, pickCases } from './claims-lib.mjs';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'src');
const DEFAULT_PUBLIC = 'C:/Users/Gebruiker/Documents/Portfolio/Travel App/continent-app/public';
export const publicDir = () => resolve(process.env.CARTA_PUBLIC || DEFAULT_PUBLIC);

export const catalogueMissing = () => ['app_data.json', 'search_index.json', 'search/guided.json', 'search/ask/lexicon.json'].filter((f) => !existsSync(join(publicDir(), f)));

const gitSha = () => {
  const r = spawnSync('git', ['rev-parse', '--short=10', 'HEAD'], { cwd: REPO, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : 'unknown';
};

const imp = (p) => import(pathToFileURL(join(SRC, p)).href);

/** The offline kit: what scripts/ask-eval-live.mjs builds once, from the shipped catalogue. */
export async function offlineKit() {
  const J = (p) => JSON.parse(readFileSync(join(publicDir(), p), 'utf8'));
  const [{ buildAskVocab, parseIntent }, { answerFacts }, { composeAnswer, unknownNote }, { buildPack }, { makeLabels }, { priceDays, DEFAULT_PRICE_REQUEST }, { bindFollowUp }] = await Promise.all([
    imp('lib/ask/intent.js'), imp('lib/ask/rank.js'), imp('lib/ask/compose.js'), imp('lib/ask/context.js'), imp('lib/guidedSearch.js'), imp('lib/price/index.js'), imp('lib/ask/followup.js'),
  ]);
  const data = J('app_data.json');
  const costs = priceDays(data.destinations, DEFAULT_PRICE_REQUEST);
  const rows = Object.values(data.destinations).map((d) => ({ ...d, cost: costs.get(d.id) }));
  const byId = new Map(rows.map((p) => [p.id, p]));
  const guided = J('search/guided.json');
  const index = J('search_index.json');
  const lexicon = J('search/ask/lexicon.json');
  const countries = [...new Map(rows.map((p) => [p.iso2, p.country])).entries()];
  const catalogs = {};
  for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) catalogs[lang] = (await imp(`i18n/${lang}.js`))[lang];
  const tFor = (lang) => (k, v) => String(catalogs[lang][k] ?? catalogs.en[k] ?? k).replace(/\{(\w+)\}/g, (m, x) => (v && v[x] != null ? String(v[x]) : m));
  const vocabs = {};
  for (const lang of Object.keys(catalogs)) vocabs[lang] = buildAskVocab({ rows, guided, index, lexicon, countries, t: tFor(lang), lang });
  // The wire's date: app_data.json carries no _asof of its own, so its generated_at day stands in for it.
  const asof = data.meta?._asof ?? data.meta?.generated_at?.slice(0, 10) ?? null;
  return { rows, byId, guided, countries, tFor, vocabs, asof, schema: data.meta?.schema_version ?? null, parseIntent, answerFacts, composeAnswer, unknownNote, buildPack, makeLabels, bindFollowUp };
}

/** One case through the offline path: the answer text, its parts, and the pack notes it was built from. */
export function answerOffline(c, kit, today0) {
  const t = kit.tFor(c.lang);
  const labels = { ...kit.makeLabels({ t, lang: c.lang, guided: kit.guided, countries: kit.countries }), place: (id) => kit.byId.get(id)?.city || id };
  const raw = kit.parseIntent(c.q, { vocab: kit.vocabs[c.lang], lang: c.lang, now: today0 });
  const ref = c.prev?.ref || null;
  const intent = ref ? kit.bindFollowUp(c.q, raw, ref) : raw;
  const facts = kit.answerFacts(intent, { rows: kit.rows, byId: kit.byId, guided: kit.guided, today: today0, limit: 6 });
  if (!facts.picks.length) return null;
  const answer = kit.composeAnswer(facts, intent, { t, lang: c.lang, labels });
  const cant = kit.unknownNote(intent, t);
  const pack = kit.buildPack({
    question: c.q, lang: c.lang, facts, answer: cant ? { ...answer, notes: [cant, ...answer.notes] } : answer, passages: [],
    labels: { monthsText: (d) => (d.climate?.best || []).map((m) => labels.month(m)).join(', '), estWord: t('money.est') },
  });
  return { answer, pack, intentType: intent.type };
}

/* ---- rows ---- */

const gSha = (dir) => guidelineSha('ask', dir);

export function claimRow(caseRow, claim, n, ans, ctx) {
  const faithful = draftFaithful(claim.text, ans.notes, claim.part);
  const correct = draftCorrect(claim, caseRow, ctx.lang);
  const sourced = correct.value !== null && correct.urls.length > 0;
  const id = `claim-${caseRow.id}-${String(n).padStart(2, '0')}`;
  const row = {
    id,
    input: { case_id: caseRow.id, question: caseRow.input.q, lang: caseRow.input.lang, answer_text: ans.text, claim: claim.text, claim_part: claim.part, answered_by: ctx.answeredBy },
    expect: { faithful: null, correct: null, draft_faithful: faithful.value, draft_correct: correct.value },
    source_url: sourced ? correct.urls : [],
    evidence: sourced ? correct.evidence : '',
    label: 'draft',
    drafted_by: 'claude-code 2026-12-06',
    verified_by: null,
    verified_on: null,
    guideline_sha: ctx.guideSha,
    split: 'dev',
    provenance: 'drafted',
    slice: { ...caseRow.slice },
    why: `claim ${n} of the ${ctx.answeredBy} answer to ${caseRow.id}`,
    relevance: caseRow.relevance,
    confidence: sourced ? 'normal' : 'low',
    notes: [faithful.why, correct.why].filter(Boolean).join('; '),
  };
  return row;
}

const COLUMNS = ['code', 'question', 'answer', 'claim', 'notes_the_answer_was_built_from', 'source_url', 'evidence', 'faithful', 'correct', 'note'];

export function claimsSheet(claims, answers, date = today(), claimsFile = null) {
  const byCase = new Map(answers.map((a) => [a.case_id, a]));
  const key = { surface: 'ask', mode: 'claims', date, ...(claimsFile ? { claims: claimsFile } : {}), codes: {} };
  const body = claims.map((r, i) => {
    const code = `C${String(i + 1).padStart(3, '0')}`;
    key.codes[code] = r.id;
    const a = byCase.get(r.input.case_id);
    return [code, r.input.question, r.input.answer_text, r.input.claim, (a?.notes || []).map((x, k) => `[${k + 1}] ${x}`).join(' '), (r.source_url || []).join(' '), r.evidence, '', '', ''];
  });
  return { csv: toCsv([COLUMNS, COLUMNS.map((c, i) => (i === 0 ? '#' : c === 'question' ? VERIFY_NOTE : '')), ...body]), key };
}

/* ---- main ---- */

export async function build({ answersFile = null, per = 4, n = 30, dir = goldenDir() } = {}) {
  const s = loadSurface('ask', dir);
  const devRows = s.set.rows;
  const guideSha = gSha(dir);
  const out = { surface: 'ask', kind: 'claims', version: 1 };
  let answers = [];
  const picked = [];
  let asof = null;
  let path;
  if (answersFile) {
    const live = readJson(answersFile);
    path = 'recorded model answers';
    const byQ = new Map(devRows.map((r) => [`${r.input.lang}|${r.input.q}`, r]));
    (live.results || []).filter((r) => r.raw).forEach((r, i) => {
      const row = byQ.get(`${r.lang}|${r.q}`) || { id: `live-${String(i + 1).padStart(3, '0')}`, input: { q: r.q, lang: r.lang, type: r.type || 'unknown' }, expect: {}, slice: { country: 'none', place: 'none', persona: 'none', language: r.lang, type: r.type || 'unknown' }, relevance: 'common' };
      picked.push({ row, text: r.raw, notes: r.notes || [], parts: null });
    });
    asof = live.summary?.asof ?? null;
  } else {
    const missing = catalogueMissing();
    if (missing.length) throw new Error(`the offline path cannot run: ${missing.join(', ')} not found in ${publicDir()}. Set CARTA_PUBLIC to a copy of continent-app/public (read only). Nothing was written.`);
    const kit = await offlineKit();
    asof = kit.asof;
    path = 'offline rules path (no model, no retrieval)';
    const now = new Date('2026-11-22T12:00:00');
    const cases = pickCases(devRows, n, (r) => answerOffline({ q: r.input.q, lang: r.input.lang, prev: r.input.prev }, kit, now) !== null);
    for (const row of cases) {
      const a = answerOffline({ q: row.input.q, lang: row.input.lang, prev: row.input.prev }, kit, now);
      picked.push({ row, answer: a.answer, notes: a.pack.notes.map((x) => x.text) });
    }
  }
  const claims = [];
  for (const p of picked) {
    const parts = p.answer ? claimsOf(p.answer, per) : claimsOf({ text: p.text }, per);
    const text = p.answer ? answerText(p.answer) : p.text;
    const ans = { case_id: p.row.id, question: p.row.input.q, lang: p.row.input.lang, text, notes: p.notes };
    answers.push(ans);
    parts.forEach((c, i) => claims.push(claimRow(p.row, c, i + 1, ans, { guideSha, lang: p.row.input.lang, answeredBy: answersFile ? 'live model' : 'offline rules path' })));
  }
  Object.assign(out, {
    about: 'Ask answer claims: each claim of a recorded answer, labelled faithful (stated in the notes it was built from) and correct (true by an outside source). Draft values are hidden from the owner sheet.',
    path, git: gitSha(), wire_asof: asof, built: today(),
    answers,
    rows: claims,
  });
  return out;
}

// The picks as the app composes them, the day price included, so every pick claim can be found in the answer the owner reads.
const reasons = (p) => p.whyAll || p.why || [];

export function answerText(a) {
  const L = [a.lead];
  for (const p of a.picks || []) L.push([p.title, p.sub].filter(Boolean).join(', ') + (reasons(p).length ? `: ${reasons(p).join('; ')}` : '') + (p.blurb ? `. ${p.blurb}` : ''));
  if (a.table) {
    if (a.table.head) L.push(a.table.head.filter(Boolean).join(' | '));
    for (const r of a.table.rows) L.push(r.filter(Boolean).join(': '));
  }
  for (const n of a.notes || []) L.push(n);
  return L.filter(Boolean).join('\n');
}

export function validateClaims(file, dir = goldenDir()) {
  const guideSha = gSha(dir);
  const errors = [];
  const seen = new Set();
  for (const r of file.rows) {
    const v = validateRow(r, { guideSha });
    errors.push(...v.errors.map((e) => `${r.id}: ${e}`));
    if (seen.has(r.id)) errors.push(`${r.id}: duplicate id`);
    seen.add(r.id);
  }
  return errors;
}

/** k of n with its 95% Wilson interval; the lower bound is what a bar is held against. */
export function shareOf(k, n) {
  if (!n) return { k, n, share: null, low: null, high: null };
  const z = 1.96;
  const p = k / n;
  const mid = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  return { k, n, share: p, low: Math.max(0, mid - half), high: Math.min(1, mid + half) };
}

/** What the owner's labels of a claims file say, in lines. A claim marked irrelevant is not right and not wrong. */
export function ownerShares(file) {
  const done = file.rows.filter((r) => r.label === 'verified');
  const real = done.filter((r) => r.expect.correct !== 'irrelevant');
  const say = (name, s) => (s.n ? `${name}: ${s.k} of ${s.n}, ${(s.share * 100).toFixed(2)}% (95%: ${(s.low * 100).toFixed(2)} to ${(s.high * 100).toFixed(2)}%)` : `${name}: nothing labelled yet`);
  return [
    say('faithful to the notes', shareOf(done.filter((r) => r.expect.faithful).length, done.length)),
    say('right in the world', shareOf(real.filter((r) => r.expect.correct === 'right').length, real.length)),
  ];
}

/** Read a filled claims sheet back into claims.json: the owner's two labels, next to the drafts. */
export function applyClaims(file, csvText, key, date = today()) {
  const t = parseCsv(csvText);
  const head = t[0].map((h) => h.trim());
  const col = (n) => head.indexOf(n);
  const sum = { faithful_agree: 0, faithful_n: 0, correct_agree: 0, correct_n: 0, labelled: 0, skipped: 0 };
  for (const r of t.slice(1)) {
    const code = (r[col('code')] || '').trim();
    if (!code || code.startsWith('#')) continue;
    const f = (r[col('faithful')] || '').trim().toLowerCase();
    const c = (r[col('correct')] || '').trim().toLowerCase();
    const row = file.rows.find((x) => x.id === key.codes[code]);
    if (!row || !['yes', 'no'].includes(f) || !['right', 'wrong', 'irrelevant'].includes(c)) { sum.skipped++; continue; }
    row.expect.faithful = f === 'yes';
    row.expect.correct = c;
    row.owner = { mode: 'verify', values: { faithful: f === 'yes', correct: c }, ...((r[col('note')] || '').trim() ? { note: r[col('note')].trim() } : {}), at: date };
    row.label = 'verified';
    row.verified_by = 'owner';
    row.verified_on = date;
    sum.labelled++;
    if (row.expect.draft_faithful != null) { sum.faithful_n++; if (row.expect.draft_faithful === row.expect.faithful) sum.faithful_agree++; }
    if (row.expect.draft_correct != null) { sum.correct_n++; if ((row.expect.draft_correct ? 'right' : 'wrong') === c) sum.correct_agree++; }
  }
  return sum;
}

export async function main(argv) {
  const arg = (n, d = null) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const dir = goldenDir();
  const base = join(dir, 'ask');
  if (arg('--apply')) {
    const key = readJson(resolve(arg('--key', arg('--apply').replace(/\.csv$/i, '.key.json'))));
    // The key names its claims file; a sheet from before that belongs to claims.json.
    const claimsPath = arg('--claims') ? resolve(arg('--claims')) : key.claims ? (isAbsolute(key.claims) ? key.claims : resolve(REPO, key.claims)) : join(base, 'claims.json');
    const file = readJson(claimsPath);
    const sum = applyClaims(file, readFileSync(resolve(arg('--apply')), 'utf8'), key);
    if (!sum.labelled) { console.error(`no label could be read into ${claimsPath} (${sum.skipped} rows skipped): nothing was written`); process.exit(1); }
    writeJson(claimsPath, file);
    console.log(`applied to ${claimsPath}: ${JSON.stringify(sum)}\n${ownerShares(file).join('\n')}`);
    return;
  }
  const file = await build({ answersFile: arg('--answers'), per: Number(arg('--per', '4')), n: Number(arg('--n', '30')), dir });
  const errors = validateClaims(file, dir);
  if (errors.length) { console.error(`claims are not valid: ${errors.slice(0, 5).join('; ')}`); process.exit(1); }
  const live = !!arg('--answers');
  const claimsPath = live ? resolve(arg('--out', join(base, 'claims-live.json'))) : join(base, 'claims.json');
  if (existsSync(claimsPath) && readJson(claimsPath).rows.some((r) => r.label !== 'draft')) { console.error(`${basename(claimsPath)} has rows the owner labelled: not overwritten. Pass --answers with another --out to build a separate file.`); process.exit(1); }
  mkdirSync(dirname(claimsPath), { recursive: true });
  writeJson(claimsPath, file);
  const inRepo = relative(REPO, claimsPath).replace(/\\/g, '/');
  const { csv, key } = claimsSheet(file.rows, file.answers, today(), inRepo.startsWith('..') ? claimsPath : inRepo);
  const sheetsDir = join(base, 'sheets');
  mkdirSync(sheetsDir, { recursive: true });
  const csvPath = join(sheetsDir, `${today()}-${basename(claimsPath, '.json')}.csv`);
  writeFileSync(csvPath, csv);
  writeJson(csvPath.replace(/\.csv$/i, '') + '.key.json', key);
  const fa = file.rows.filter((r) => r.expect.draft_faithful === false).length;
  const co = file.rows.filter((r) => r.expect.draft_correct != null).length;
  console.log(`${file.answers.length} answers, ${file.rows.length} claims (${fa} drafted unfaithful, ${co} with a drafted correct), git ${file.git}, wire _asof ${file.wire_asof}\nwrote ${claimsPath}\nwrote ${csvPath}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message || e); process.exit(1); });
}

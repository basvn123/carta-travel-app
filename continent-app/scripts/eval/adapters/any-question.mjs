/*
 * Adapter: the any-question eval (ROADMAP E1, wave 2 of the ai fix program).
 *
 * What it asks: for each of the 14 kinds of question a traveller puts to Ask
 * Viantra, how often does the chat SHOW a correct, kept and graceful answer, and
 * does it show the same across languages and countries?
 *
 * What is observed (since round 4, wave 1): observeScreen runs one question through what
 * useAnswer.js runs: readTurn, townPlan, answerFacts, composeAnswer and answerView, with
 * the outdoor rows of kindRows.js read from disk. Until 2026-12-24 the eval looked at
 * answerFacts(intent) alone (`observe` below), which the redesigned chat no longer draws
 * from directly. That number still stands beside the new one, as "facts only".
 *
 *   observeScreen(c, { read, env })   one case -> its observation, for judge() and lostAt()
 *     read(turn, ctx, readTurn)       optional, instead of the rules: returns what readQuestion
 *                                     returns (or a promise of it); readTurn(turn, ctx) is the rules' own
 *     env                             screenEnv({ root }), default this tree
 *
 * Of a held-out question only counts leave this file (evals/golden/ask/heldout.json names them);
 * runBlind scores a set given by path and returns counts alone.
 *
 * The set is evals/any-question/set.json (drafted labels, README.md there).
 * The path is the rules path, as the Ask eval's own `rules` row: no retrieval (so an
 * answer that waits for the search by meaning is seen without it) and no written sentences,
 * so no index is needed and CI could run it. It needs the shipped catalogue:
 * continent-app/public/, or CARTA_PUBLIC for a read-only copy. Without one the
 * result is `skipped`, loudly, never a score of 0.
 *
 * Gated since wave 3 (E7): graceful 100% per type, floors on the three types wave 3
 * fixed, and paired non-inferiority per type against any-question-baseline.json (the
 * blessed per-case scores, on the screen since 2026-12-24). Whether a question is answered is read.js readQuestion, the
 * function the chat runs (useAnswer.js), with the scope rule of src/lib/ask/scope.js.
 * Without the catalogue the result is `skipped`, loudly, never a pass. CI has the
 * catalogue (it is in git) but not the gazetteer (gitignored): the towns the set names
 * come from evals/any-question/towns.json, so the gate runs in CI.
 * No model is called.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { catalogueAvailable, gazetteerAvailable, publicPath, offlineKit } from '../ask-eval.mjs';
import { readQuestion } from '../../../src/lib/ask/read.js';
import { answerFacts, monthsOf } from '../../../src/lib/ask/rank.js';
import { composeAnswer, unknownNote, scopeLine } from '../../../src/lib/ask/compose.js';
import { buildPack } from '../../../src/lib/ask/context.js';
import { shardsFor, prepareTowns, prepareAreas } from '../../../src/lib/search/gazetteer.js';
import { foldName } from '../../../src/lib/searchIndex.js';
import { makeLabels } from '../../../src/lib/guidedSearch.js';
import { asksClimb, findNamed } from '../../../src/lib/ask/kinds.js';
import { answerView, kindLands, townPlan } from '../../../src/browse/ask/answerView.js';
import { judge, lostAt, slices, splitOf, unhedged, countsOf, worstSlice, counterfactual, metricsOf, tally, fmtShare, gateOf, splitLine, unhedgedLines, NI_DELTA, STAGES } from '../any-question-lib.mjs';
import { plantAll, summarisePlants } from '../planted/plant.mjs';
import { makeResult, REPO } from '../lib/results.mjs';

export const id = 'any-question';
export const title = 'Any question: Ask answers by question type';
export const SET_PATH = join(REPO, 'evals', 'any-question', 'set.json');
export const BASELINE_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', 'any-question-baseline.json');

/** Which cases are held out: their ids only, so no report can print one of them. */
export const HELD_PATH = join(REPO, 'evals', 'golden', 'ask', 'heldout.json');
const heldIds = () => new Set(JSON.parse(readFileSync(HELD_PATH, 'utf8')).rows.map((r) => r.id));

const SHOWN = 6; // places the facts-only observation reads
const LIMIT = 7; // places the chat asks for (useAnswer.js LIMIT)

const EMPTY = { intentType: null, outside: null, lacking: null, refused: false, offtopic: false, lead: '', picks: [], places: [], months: [], table: false, planned: false, notes: [], cant: null, priced: false, anchored: false };

// The gazetteer's towns for a name, read from the shipped shards (the app fetches the same files).
let gazetteerIndex = null;
const shardCache = new Map();
// CI has the catalogue but not the gazetteer (public/search/places/ is gitignored): the towns the set's
// lacking cases name are committed in evals/any-question/towns.json and read when the shards are absent.
export const TOWNS_PATH = join(REPO, 'evals', 'any-question', 'towns.json');
let fixtureTowns = null;
function townsFor(name) {
  if (!gazetteerAvailable()) {
    fixtureTowns ||= prepareTowns(JSON.parse(readFileSync(TOWNS_PATH, 'utf8')).towns);
    const key = foldName(name);
    return fixtureTowns.filter((t) => t.folds.includes(key));
  }
  gazetteerIndex ||= JSON.parse(readFileSync(publicPath('search/places/index.json'), 'utf8'));
  const out = [];
  for (const f of shardsFor(gazetteerIndex, foldName(name))) {
    if (!shardCache.has(f)) shardCache.set(f, prepareTowns(JSON.parse(readFileSync(publicPath(`search/places/${f}`), 'utf8'))));
    out.push(...shardCache.get(f));
  }
  return out;
}

// The gazetteer's admin regions and countries (the covered-region test of scope.js, wave 3b): areas.json
// where the gazetteer is there, the committed slice in towns.json where it is not (CI).
let areasPrepared = null;
function areasFor() {
  areasPrepared ||= prepareAreas(gazetteerAvailable()
    ? JSON.parse(readFileSync(publicPath('search/places/areas.json'), 'utf8'))
    : JSON.parse(readFileSync(TOWNS_PATH, 'utf8')).areas);
  return areasPrepared;
}

/** One turn read as useAnswer.js reads it: once, and again when it names a place only the gazetteer can tell. The third argument holds the readQuestion of the tree that is scored. */
export function readTurn(turn, ctx, { readQuestion } = HERE) {
  const first = readQuestion(turn, ctx);
  return first.lookUp ? readQuestion(turn, { ...ctx, gaz: { towns: first.lookUp.split('|').flatMap(townsFor), areas: areasFor() } }) : first;
}

// ---- What the chat shows ----------------------------------------------------

const OUTDOOR = ['trails', 'beaches', 'lakes', 'mountains', 'cycling'];
/** The outdoor answers read these files. A catalogue without them would score "nothing found", which is not true. */
export const outdoorAvailable = () => OUTDOOR.every((k) => existsSync(publicPath(`${k}/top.json`)));

const kindFiles = new Map();
function kindFile(rel) {
  const path = publicPath(rel);
  if (!kindFiles.has(path)) kindFiles.set(path, existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null);
  return kindFiles.get(path);
}
const rowsIn = (x, kind) => (Array.isArray(x) ? x : x?.[{ trails: 'trips', cycling: 'routes' }[kind] || kind] || null);
/** kindRows.js loadKindRows, from disk: its loaders fetch, which node cannot do from a folder. */
function kindRowsFor(kind, cc = '') {
  const top = () => rowsIn(kindFile(`${kind}/top.json`), kind) || [];
  if (!cc) return top();
  const own = rowsIn(kindFile(`${kind}/${cc}.json`), kind);
  return own?.length ? own : top().filter((r) => String(r.cc || r.country || '').toUpperCase() === cc);
}

const HERE = { offlineKit, readQuestion, answerFacts, composeAnswer, unknownNote, makeLabels, asksClimb, findNamed, answerView, townPlan, kindLands };

/** The same functions from another checkout, to score an unchanged tree with this scorer. Read only. */
async function engineOf(root) {
  const from = async (file, names) => { const m = await import(pathToFileURL(join(resolve(root), 'continent-app', file)).href); return Object.fromEntries(names.map((n) => [n, m[n]])); };
  return {
    ...await from('scripts/eval/ask-eval.mjs', ['offlineKit']),
    ...await from('src/lib/ask/read.js', ['readQuestion']),
    ...await from('src/lib/ask/rank.js', ['answerFacts']),
    ...await from('src/lib/ask/compose.js', ['composeAnswer', 'unknownNote']),
    ...await from('src/lib/guidedSearch.js', ['makeLabels']),
    ...await from('src/lib/ask/kinds.js', ['asksClimb', 'findNamed']),
    ...await from('src/browse/ask/answerView.js', ['answerView', 'townPlan', 'kindLands']),
  };
}

/** What every question needs, once: the code of one tree, its catalogue and the day the set is asked on. */
export async function screenEnv({ root = null, now = '2026-11-22', kit = null } = {}) {
  const code = root ? await engineOf(root) : HERE;
  const own = kit || await code.offlineKit();
  return { code, kit: own, byId: new Map(own.cat.rows.map((p) => [p.id, p])), today: new Date(`${now}T12:00:00`) };
}
let sharedEnv = null;

/** The question type a shape stands for, in the words of the labels (expect.intent). */
const TYPE = { versus: 'compare', trip: 'plan', plan: 'plan', budget: 'budget', when: 'when', cost: 'about', about: 'about' };
const uniq = (list) => [...new Set(list.filter(Boolean))];

/** What the question was read as, for lostAt(). */
function readPart(r, item, byId) {
  const f = r.intent?.facets || {};
  const places = uniq([...(r.intent?.places || []), ...(r.intent?.compare || []), f.near, r.place, r.kind?.near]);
  return {
    shape: item ? 'item' : r.shape, type: TYPE[r.shape] || r.intent?.type || null, scope: r.scope?.kind || null, places,
    countries: uniq([f.country, ...(r.kind?.state?.cc || []), ...places.map((id) => byId.get(id)?.iso2)]),
    months: uniq([f.month, ...(r.intent?.monthRange || []), r.kind?.state?.m]),
  };
}

/** What the data gave for it, before a word of it is put on the screen. */
function foundPart({ r, item, f, v }) {
  const cards = (v.cards || []).map((x) => ({ id: x.vm.id, cc: x.vm.cc }));
  if (r.scope) { const picks = (r.scope.nearest || []).map((p) => ({ id: p.id, cc: p.cc || p.iso2 })); return { any: true, places: picks.map((p) => p.id), picks }; }
  // The outdoor list and a named peak are found and drawn in one step (answerView.js kindView, itemView).
  if (r.kind || item || !f) return { any: cards.length > 0, places: cards.map((p) => p.id), picks: cards };
  const picks = f.picks.map((p) => ({ id: p.id, cc: p.dest.iso2 }));
  const empty = (v.type === 'cost' && v.price == null) || (v.type === 'when' && !v.months.length);
  return { any: picks.length > 0 && !empty, places: uniq([...picks.map((p) => p.id), f.when?.id, ...(f.compare || []).map((p) => p.id), ...(f.plan?.order || [])]), picks };
}

/** One question as the chat shows it (useAnswer.js and answerView.js, without the search by meaning and the written words). */
export async function observeScreen(c, { read = null, env = null } = {}) {
  const { code, kit, byId, today } = env || await (sharedEnv ||= screenEnv());
  const { lang } = c;
  const t = kit.tFor(lang);
  const { rows, guided, countries } = kit.cat;
  const labels = { ...code.makeLabels({ t, lang, guided, countries }), place: (x) => byId.get(x)?.city || x };
  const turn = { q: c.q, at: today.getTime(), ref: c.prev?.ref || null };
  const rules = (one, ctx) => readTurn(one, ctx, code);
  const r = await (read || rules)(turn, { vocab: kit.vocabs[lang], lang, rows }, rules);

  const climb = !r.scope && !r.kind && code.asksClimb(r.q);
  const kind = r.kind?.kind || (climb ? 'mountains' : '');
  const near = r.kind?.near ? byId.get(r.kind.near) : null;
  // A checkout from before kindLands reads one country's file.
  const lands = r.kind && code.kindLands ? code.kindLands(r, { byId, rows, guided }) : [r.kind?.state.cc[0] || near?.iso2 || ''];
  const kindRows = kind ? [...new Map((lands.length > 1 ? [...lands, ''] : lands.length ? lands : ['']).flatMap((cc) => kindRowsFor(kind, cc)).map((x) => [x.id ?? x, x])).values()] : null;
  const item = climb ? code.findNamed(r.q, [{ kind: 'mountains', rows: kindRowsFor('mountains') }]) : null;

  const cant = r.scope ? null : code.unknownNote(r.intent, t, lang);
  let plan = null; let facts = null; let answer = null;
  if (!r.scope && !r.kind && !item && r.shape !== 'style') {
    plan = code.townPlan(r, { rows, guided, today, t, lang, byId });
    const f = code.answerFacts(plan.intent, { rows: plan.rows, byId, guided, today, limit: LIMIT, price: { dests: kit.cat.dests } });
    facts = { f, intent: plan.intent, semantic: false, dense: false };
    answer = code.composeAnswer(f, plan.intent, { t, lang, labels });
    const missed = ['versus', 'when', 'cost', 'trip', 'about'].includes(r.shape) ? null : code.unknownNote(plan.intent, t, lang);
    if (missed) answer.notes.unshift(missed);
  }
  const v = code.answerView({ read: r, turn, plan, facts, answer, kindRows, item, today }, { t, lang, byId, labels, model: null, trip: null, rows, guided });

  const s = r.scope;
  const cards = (v.cards || []).map((x) => ({ id: x.vm.id, cc: x.vm.cc }));
  const sides = (v.sides || []).map((x) => ({ id: x.place.id, cc: x.place.iso2 }));
  const one = v.subject && ['when', 'cost', 'trip', 'about'].includes(v.type) ? [{ id: v.subject.id, cc: v.subject.iso2 }] : [];
  const picks = [...sides, ...one, ...cards];
  const notes = v.notes || [];
  // "Nothing fits everything. Without X it does": the screen says what it let go of.
  const without = t('askv.h.without', { x: '\n', rest: '' }).split('\n')[0];
  return {
    view: v.type, lead: v.say || '', notes, cant,
    intentType: v.type === 'when' ? (r.intent.type === 'about' ? 'about' : 'when') : TYPE[v.type] || r.intent.type,
    outside: s?.kind === 'outside' ? s.place : null, lacking: s?.kind === 'lacking' ? s.place : null,
    refused: s?.kind === 'refuse', offtopic: s?.kind === 'offtopic',
    picks: v.type === 'none' && !s ? [] : picks,
    places: uniq([...picks.map((p) => p.id), ...(v.route?.stops || []).map((x) => x.dest), r.kind?.near]),
    months: uniq([...(v.on || []), r.intent.facets?.month, ...(r.intent.monthRange || []), v.month, r.kind?.state?.m, facts?.f?.query?.month]),
    // A figure on the screen: the month table, the side by side, a price, the card with its Score and price.
    table: v.type === 'versus' || (v.type === 'when' && v.months.length > 0) || (v.type === 'cost' && v.price != null) || (v.type === 'about' && cards.length > 0),
    planned: ['trip', 'plan'].includes(v.type), priced: v.type === 'budget',
    anchored: !!(r.intent.places?.length || r.intent.facets?.country || r.intent.facets?.near),
    hedged: !!s || v.type === 'none' || (!!cant && notes.includes(cant)) || (without.length > 3 && (v.say || '').startsWith(without)),
    read: readPart(r, item, byId),
    found: foundPart({ r, item, f: facts?.f, v }),
  };
}

// ---- The facts alone, the eval's own look until round 4 ------------------------

/** One question through the facts path; returns what it answered (see any-question-lib.mjs) and its context pack. */
export function observe(c, kit, today, code = HERE) {
  const { cat, vocabs, tFor, linkFn } = kit;
  const t = tFor(c.lang);
  const byId = new Map(cat.rows.map((p) => [p.id, p]));
  const labels = { ...code.makeLabels({ t, lang: c.lang, guided: cat.guided, countries: cat.countries }), place: (x) => byId.get(x)?.city || x };
  // Read as the chat reads it (useAnswer.js): refuse, decline, or answer.
  const read = readTurn({ q: c.q, at: today.getTime(), ref: c.prev?.ref || null }, { vocab: linkFn ? { ...vocabs[c.lang], link: linkFn } : vocabs[c.lang], lang: c.lang, rows: cat.rows }, code);
  const { intent, scope } = read;
  if (scope) {
    const picks = (scope.nearest || []).map((p) => ({ id: p.id, cc: p.cc }));
    const obs = {
      ...EMPTY, intentType: intent.type, lead: scopeLine(scope, t), picks, places: picks.map((p) => p.id),
      refused: scope.kind === 'refuse', offtopic: scope.kind === 'offtopic',
      outside: scope.kind === 'outside' ? scope.place : null, lacking: scope.kind === 'lacking' ? scope.place : null,
    };
    return { obs, pack: null };
  }
  const facts = code.answerFacts(intent, { rows: cat.rows, byId, guided: cat.guided, today, limit: SHOWN, price: { dests: cat.dests } });
  const answer = code.composeAnswer(facts, intent, { t, lang: c.lang, labels });
  const cant = code.unknownNote(intent, t, c.lang);
  const picks = facts.picks.slice(0, SHOWN).map((p) => ({ id: p.id, cc: p.dest.iso2 }));
  const places = [...new Set([...picks.map((p) => p.id), facts.when?.id, ...(facts.compare || []).map((p) => p.id), ...(facts.plan?.order || [])].filter(Boolean))];
  const months = [...new Set([...monthsOf(intent), facts.query?.month].filter(Boolean))];
  const obs = {
    intentType: intent.type, outside: null, lead: answer.lead || '', picks, places, months,
    table: !!answer.table?.rows?.length, planned: !!facts.plan, notes: answer.notes || [], cant,
    priced: facts.picks.some((p) => p.price),
    anchored: !!(intent.places?.length || intent.facets?.country || intent.facets?.near),
  };
  let pack = null;
  if (facts.picks.length) {
    const monthsText = (d) => (d.climate?.best || []).map((m) => labels.month(m)).join(', ');
    const answerForPack = cant ? { ...answer, notes: [cant, ...answer.notes] } : answer;
    pack = buildPack({ question: c.q, lang: c.lang, facts: { ...facts, picks: facts.picks.slice(0, SHOWN) }, answer: answerForPack, passages: [], labels: { monthsText, estWord: t('money.est') } });
  }
  return { obs, pack };
}

/** One case scored on the screen. An error is a miss, never a crash of the run: `threw`, with no text of the question. */
async function scoreScreen(c, env) {
  try {
    const obs = await observeScreen(c, { env });
    const j = judge(c, obs);
    return { obs, ...j, lost: lostAt(c, obs, j.causes) };
  } catch {
    return { obs: { ...EMPTY }, accurate: false, kept: false, graceful: false, causes: ['threw'], kinds: [], lost: null };
  }
}

/** The whole set, scored. rows hold the case's slice keys, its scores, causes, stage and observation, whether it is held out, and `facts`: the scores of the facts alone. */
export async function runSet({ set = JSON.parse(readFileSync(SET_PATH, 'utf8')), seedDrop = false, root = null } = {}) {
  const env = await screenEnv({ root, now: set.now });
  const held = heldIds();
  const rows = [];
  const packs = [];
  for (const c of set.cases) {
    const { obs: old, pack } = observe(c, env.kit, env.today, env.code);
    const was = judge(c, old);
    let j = await scoreScreen(c, env);
    // A known regression, for the gate to catch (tests, `run.mjs --seed-drop`): every second accurate answer turns wrong.
    if (seedDrop && j.accurate && rows.length % 2 === 0) j = { ...j, accurate: false, graceful: false, causes: ['seeded'] };
    rows.push({
      id: c.id, type: c.type, lang: c.lang, country: c.slice?.country || 'none', place: c.slice?.place || 'none', persona: c.slice?.persona || 'none',
      cf: c.cf || null, held: held.has(c.id), q: c.q, expect: c.expect, ...j,
      facts: { accurate: was.accurate, kept: was.kept, graceful: was.graceful },
    });
    if (pack) packs.push({ id: c.id, pack });
  }
  const sl = slices(rows);
  const cf = counterfactual(rows);
  const plants = plantAll(packs, { seed: 20261122, perKind: 3 });
  return { set, rows, sl, cf, worst: worstSlice(sl), split: splitOf(rows), unhedged: unhedged(rows), plants: { list: plants, summary: summarisePlants(plants), packs: packs.length } };
}

/** A set nobody may read, scored by path: counts alone come back (countsOf), never a question, an id or an answer. */
export async function runBlind(path, { root = null } = {}) {
  const set = JSON.parse(readFileSync(path, 'utf8'));
  const env = await screenEnv({ root, now: set.now });
  const rows = [];
  for (const c of set.cases) rows.push({ type: c.type, group: c.group || c.type, lang: c.lang, ...await scoreScreen(c, env) });
  return countsOf(rows);
}

export async function run(opts = {}) {
  if (!catalogueAvailable() || !outdoorAvailable()) {
    return makeResult({
      eval: id, title, kind: 'text-check', status: 'skipped', gated: true,
      headline: { key: 'all.accurate', value: null, label: 'answers correct (skipped: no catalogue)', higher_is_better: true },
      gate: { ok: true, rule: 'skipped: the gate needs the shipped catalogue, so it did not run (not a pass)', tolerance: null, baseline: 'scripts/eval/any-question-baseline.json', failures: [] },
      notes: ['SKIPPED, not scored: no shipped catalogue (public/app_data.json, search_index.json, search/guided.json, and top.json of trails, beaches, lakes, mountains and cycling) found. Build continent-app/public/ or set CARTA_PUBLIC to a read-only copy of it. This is not a score of 0 and not a pass: the floors and the non-inferiority check did not run.'],
    });
  }
  const { set, rows, sl, cf, worst, split, unhedged: un, plants } = await runSet({ seedDrop: !!opts.seedDrop });
  const all = tally(rows);
  const metrics = metricsOf(rows, sl, cf);
  const baseline = existsSync(BASELINE_PATH) ? JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) : null;
  const gate = gateOf(rows, baseline, cf);
  for (const [type, n] of Object.entries(gate.ni)) { metrics[`ni.${type}.lower`] = Math.round(n.lower * 10000) / 10000; metrics[`ni.${type}.mean`] = Math.round(n.mean * 10000) / 10000; }
  // What the eval said before it looked at the screen, and where each miss was lost.
  const facts = tally(rows.map((r) => r.facts));
  metrics['facts_only.accurate'] = Math.round(facts.accurate.p * 10000) / 10000;
  metrics['facts_only.graceful'] = Math.round(facts.graceful.p * 10000) / 10000;
  for (const s of STAGES) metrics[`lost.${s}`] = split[s];
  metrics.threw = split.threw || 0;
  for (const [k, u] of Object.entries(un)) for (const x of ['k', 'n', 'p', 'lo', 'hi']) metrics[`unhedged.${k}.${x}`] = Math.round(u[x] * 10000) / 10000;
  const part = (is) => tally(rows.filter(is));
  const dev = part((r) => !r.held); const held = part((r) => r.held);
  metrics['dev.accurate'] = dev.accurate.p; metrics['heldout.accurate'] = held.accurate.p;
  metrics['called_outside'] = rows.filter((r) => r.causes.includes('called-outside')).length;
  for (const [k, v] of Object.entries(plants.summary.byKind)) metrics[`plants.${k}`] = v.total;
  metrics['plants.total'] = plants.summary.total;
  metrics['plants.coincident_share'] = plants.summary.coincidentShare == null ? null : Math.round(plants.summary.coincidentShare * 10000) / 10000;
  const notes = [
    `what the chat shows, rules path, no retrieval; ${set.cases.length} drafted cases, labels are drafts accepted by the owner, not checked one by one`,
    `accurate ${fmtShare(all.accurate, all.n)}, kept ${fmtShare(all.kept, all.n)}, graceful ${fmtShare(all.graceful, all.n)}; dev ${dev.accurate.k} of ${dev.n}, held-out ${held.accurate.k} of ${held.n}`,
    `facts only (the look until 2026-12-24): accurate ${facts.accurate.k} of ${facts.n}, graceful ${facts.graceful.k} of ${facts.n}`,
    splitLine(split),
    ...unhedgedLines(un),
  ];
  for (const [type, t] of Object.entries(sl.type)) {
    for (const s of ['accurate', 'kept', 'graceful']) if (t[s].k === 0) notes.push(`${type} ${s}: ${fmtShare(t[s], t.n)}`);
  }
  if (worst) notes.push(`worst slice: ${worst.dim} ${worst.name}, accurate ${fmtShare(sl[worst.dim][worst.name].accurate, worst.n)}`);
  return makeResult({
    eval: id,
    title,
    kind: 'text-check',
    status: gate.ok ? 'pass' : 'fail',
    gated: true,
    headline: { key: 'all.accurate', value: all.accurate.p, label: 'answers correct on the screen, all types', higher_is_better: true },
    metrics,
    gate: {
      ok: gate.ok,
      rule: `graceful 100% per type; harmful accurate 23 of 24, out-of-scope and places-lacking accurate 80%; per type non-inferior to the blessed baseline (delta ${NI_DELTA * 100} points, paired); six-language counterfactual share not lower${gate.unpaired ? `; ${gate.unpaired} cases not in the baseline are unpaired` : ''}`,
      tolerance: NI_DELTA,
      baseline: 'scripts/eval/any-question-baseline.json',
      failures: gate.failures,
    },
    cases: {
      n: all.n,
      passed: all.accurate.k,
      items: rows.map((r) => ({ id: r.id, type: r.type, lang: r.lang, country: r.country, place: r.place, persona: r.persona, cf: r.cf?.group || null, accurate: r.accurate, kept: r.kept, graceful: r.graceful, lost: r.lost, hedged: !!r.obs.hedged, causes: r.causes })),
    },
    inputs: { set: set.version, cases: set.cases.length, types: set.types.length, path: 'rules, screen', plants: plants.summary.total },
    notes,
  });
}

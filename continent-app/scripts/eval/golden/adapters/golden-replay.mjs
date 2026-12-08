/*
 * Adapter: replay of the recorded Gemini answers (golden-labels program, wave 6, audit row t1).
 *
 * For each of plan-day, parse-booking and suggest-city it finds the recording made on the CURRENT
 * prompt (prompt id, version and sha256 from prompts/registry.json, see lib/recordings.mjs) and
 * scores it with the scorer the feature already has, so a prompt or model change is judged on what
 * Gemini returned, not on hand-written reference answers:
 *
 *   plan-day       the plan-day rule checks (checkPlan) on the recorded cases; score is the share of plans
 *                  that meet every rule; slices by pace, vibe and named places.
 *   parse-booking  the wave-5 golden-booking scorer (scoreRow, summarize, slicesOf: the shipped
 *                  parse-booking guard path and its field tolerances); score is micro F1 on the dev rows;
 *                  held-out reported next to it.
 *   suggest-city   the shipped path (runCase) and its rule checks; score is P@3 on the gold wish fit and
 *                  the avoid picks among the top three; slices by language and focus.
 *
 * Per feature the result says: recorded or missing, current or stale, the score, slices and worst slice.
 *   missing  no recording yet: today's state for all three. The eval is `skipped` with a note.
 *   stale    a recording exists for an older prompt: a prompt changed without a new recording. `fail`,
 *            and the eval is gated (the CI rule "a prompt bump needs a new recording").
 *   current  scored. The proposed score gates (plan-day rules 0.95, parse-booking micro F1 0.90 and no
 *            invented link, suggest-city P@3 0.7 and no avoid pick) are reported; they gate nothing
 *            (SCORES_GATED false) until the owner's first recording is read and the gates are agreed.
 *
 * No model, no network. Provider "fixture" recordings are used only from a recordings folder that is
 * not the committed one (CARTA_GOLDEN_RECORDINGS, for the tests and the fixture demo).
 */
import { checkPlan, loadCases } from '../../plan-day/plan-day-lib.mjs';
import { checkSuggestions, runCase } from '../../adapters/suggest-city.mjs';
import { REPO, flatten } from '../../lib/results.mjs';
import { GATE as BOOKING_GATE, scoreRow, slicesOf, summarize } from './golden-booking.mjs';
import { buildGoldenResult, sliceScores } from '../lib/golden-results.mjs';
import { goldenDir, loadSurface } from '../lib/rows.mjs';
import { FEATURES, currentPrompt, findRecording, isFixtureRoot, mismatches, recordingsRoot, registryFor } from '../lib/recordings.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const SURFACE = 'recordings';
export const title = 'Gemini recordings: replay of the recorded answers on the current prompts';
export const GATES = {
  'plan-day': { rules_pass_min: 0.95 },
  'parse-booking': { micro_f1_min: BOOKING_GATE.micro_f1_min, invented_links_max: BOOKING_GATE.invented_links_max },
  'suggest-city': { p_at_3_min: 0.7, avoid_max: 0 },
};
/** Proposed score gates gate nothing until the owner's first recording (flip after reading it). The stale rule is always on. */
export const SCORES_GATED = false;
const SCORE_KEY = { 'plan-day': 'rules_pass', 'parse-booking': 'micro_f1', 'suggest-city': 'p_at_3' };
const SCORE_LABEL = {
  'plan-day': 'plans meeting every rule',
  'parse-booking': 'booking fields, micro F1 (dev documents)',
  'suggest-city': 'precision of the top 3 suggestions on the gold wish fit',
};
export const RECORD_HOW = 'owner step in docs/owner/golden-labels.md, "Paid recording run (t1)"';

const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);
const shortSha = (s) => String(s || '').slice(0, 12);
const J = (p) => JSON.parse(readFileSync(p, 'utf8'));
const fail = (key, was, now, why) => ({ key, was, now, why });

/** plan-day: recorded plans through the rule checks. */
export function scorePlanDay(answers) {
  const cases = loadCases().cases;
  const byId = new Map(cases.map((c) => [c.id, c]));
  const scored = [];
  const unknown = [];
  for (const [id, plan] of Object.entries(answers)) {
    const c = byId.get(id);
    if (!c) { unknown.push(id); continue; }
    const v = checkPlan(c, plan);
    scored.push({ id, c, v, row: { id, split: 'dev', slice: { pace: c.answers.pace, vibe: c.answers.vibe, named: c.answers.named.length ? 'yes' : 'no' } }, score: v.verdict === 'pass' ? 1 : 0 });
  }
  const pass = scored.filter((s) => s.score === 1).length;
  const value = scored.length ? r4(pass / scored.length) : null;
  const failures = [];
  if (value != null && value < GATES['plan-day'].rules_pass_min) failures.push(fail('plan-day.rules_pass', GATES['plan-day'].rules_pass_min, value, `${scored.length - pass} of ${scored.length} recorded plans break a rule`));
  const perCheck = {};
  for (const s of scored) for (const [k, ok] of s.v.checks) perCheck[k] = (perCheck[k] || 0) + (ok ? 1 : 0);
  return {
    n: scored.length, value, slices: sliceScores(scored), gate: { ok: !failures.length, failures },
    cases: { n: scored.length, passed: pass }, heldout: null,
    metrics: { rules_pass: value, checks: Object.fromEntries(Object.entries(perCheck).map(([k, n]) => [k, r4(n / scored.length)])) },
    bad: scored.filter((s) => s.score === 0).map((s) => ({ id: s.id, split: 'dev', category: `rule: ${s.v.checks.filter((x) => !x[1]).map((x) => x[0]).join(', ')}`, input: `${s.c.city} ${s.c.date}, ${s.c.answers.pace}, ${s.c.answers.vibe}`, expected: 'every rule check passes', got: s.v.checks.filter((x) => !x[1]).map((x) => `${x[0]}: ${x[2]}`).join('; '), why: 'a recorded plan broke a rule check' })),
    notes: unknown.length ? [`${unknown.length} recorded id(s) are not plan-day cases and were ignored: ${unknown.slice(0, 5).join(', ')}`] : [],
  };
}

/** parse-booking: recorded answers through the wave-5 scorer, dev rows headline, held-out next to it. */
export function scoreParseBooking(answers, dir = goldenDir()) {
  const s = loadSurface('booking', dir);
  const byId = new Map([...s.set.rows, ...s.heldout.rows].map((r) => [r.id, r]));
  const dev = s.set.rows.filter((r) => answers[r.id] != null).map((r) => scoreRow(r, answers[r.id]));
  const held = s.heldout.rows.filter((r) => answers[r.id] != null).map((r) => scoreRow(r, answers[r.id]));
  const unknown = Object.keys(answers).filter((id) => !byId.has(id));
  const headSet = dev.length ? dev : held;
  const sm = headSet.length ? summarize(headSet) : null;
  const hm = dev.length && held.length ? summarize(held) : null;
  const failures = [];
  if (sm) {
    if (sm.micro_f1 == null || sm.micro_f1 < BOOKING_GATE.micro_f1_min) failures.push(fail('parse-booking.micro_f1', BOOKING_GATE.micro_f1_min, sm.micro_f1, `micro F1 under ${BOOKING_GATE.micro_f1_min}`));
    if (sm.invented_links > BOOKING_GATE.invented_links_max) failures.push(fail('parse-booking.invented_links', BOOKING_GATE.invented_links_max, sm.invented_links, 'a link the document does not print reached the traveller'));
  }
  const slices = sm ? slicesOf(headSet, byId).map(({ key, n, score }) => ({ key, n, score: r4(score) })) : [];
  const all = [...dev, ...held];
  return {
    n: headSet.length, value: sm ? sm.micro_f1 : null, slices, gate: { ok: !failures.length, failures },
    cases: { n: all.length, passed: all.filter((x) => !x.problems.length).length }, heldout: hm ? hm.micro_f1 : null,
    metrics: sm ? { micro_f1: sm.micro_f1, macro_f1: sm.macro_f1, invented_links: sm.invented_links, invented_bookings: sm.invented_bookings, missed_bookings: sm.missed_bookings, docs: sm.docs, f1: Object.fromEntries(Object.entries(sm.fields).map(([k, v]) => [k, v.f1])) } : {},
    bad: all.filter((x) => x.problems.length).map((x) => ({ id: x.id, split: byId.get(x.id).split, category: `${x.problems[0].field}: ${x.problems[0].type}`, input: `${byId.get(x.id).input.lang} ${byId.get(x.id).input.format}`, expected: byId.get(x.id).slice.kind, got: x.problems.slice(0, 3).map((p) => `${p.field} ${p.type}`).join(', '), why: x.problems.slice(0, 3).map((p) => `${p.field} ${p.type}${p.want != null ? `, wanted ${JSON.stringify(p.want)}` : ''}${p.got != null ? `, got ${JSON.stringify(p.got)}` : ''}`).join('; ') })),
    notes: [...(unknown.length ? [`${unknown.length} recorded id(s) are not booking rows and were ignored`] : []), ...(sm && !dev.length ? ['only held-out documents were recorded: the score is the held-out one'] : [])],
  };
}

/** suggest-city: recorded answers through the shipped path, P@3 on the gold and the avoid picks in the top three. */
export function scoreSuggestCity(answers) {
  const set = J(join(REPO, 'continent-app', 'scripts', 'eval', 'suggest-city', 'set.json'));
  const scored = [];
  for (const c of set.cases) {
    if (answers[c.id] == null) continue;
    const r = runCase(c, answers[c.id]);
    const top = r.suggestions.slice(0, 3).filter((s) => s.inCatalog);
    const good = top.filter((s) => c.gold.good.includes(s.id)).length;
    const avoid = top.filter((s) => c.gold.avoid.includes(s.id)).length;
    const rules = checkSuggestions(c, r.candidates, r.suggestions);
    const ruleFails = r.rejected ? [['answer', false, `rejected: ${r.rejected}`]] : rules.filter((x) => !x[1]);
    scored.push({ id: c.id, c, top, good, avoid, ruleFails, pFails: r.pFails, row: { id: c.id, split: 'dev', slice: { language: c.lang, focus: c.focus ?? 'none' } }, score: top.length ? good / top.length : 0 });
  }
  const sum = (k) => scored.reduce((t, x) => t + x[k], 0);
  const catalog = scored.reduce((t, x) => t + x.top.length, 0);
  const value = scored.length ? r4(catalog ? sum('good') / catalog : 0) : null;
  const avoidN = sum('avoid');
  const failures = [];
  if (value != null && value < GATES['suggest-city'].p_at_3_min) failures.push(fail('suggest-city.p_at_3', GATES['suggest-city'].p_at_3_min, value, `top-3 precision on the wish fit under ${GATES['suggest-city'].p_at_3_min}`));
  if (avoidN > GATES['suggest-city'].avoid_max) failures.push(fail('suggest-city.avoid', GATES['suggest-city'].avoid_max, avoidN, 'a town the traveller said to avoid is in the top three'));
  const bad = scored.filter((x) => x.avoid || x.ruleFails.length || x.pFails.length || x.score < 1);
  return {
    n: scored.length, value, slices: sliceScores(scored), gate: { ok: !failures.length, failures },
    cases: { n: scored.length, passed: scored.filter((x) => x.score >= 1 && !x.avoid && !x.ruleFails.length && !x.pFails.length).length }, heldout: null,
    metrics: { p_at_3: value, avoid_in_top3: avoidN, rules_pass: scored.length ? r4(scored.filter((x) => !x.ruleFails.length).length / scored.length) : null, prompt_check_fails: scored.reduce((t, x) => t + x.pFails.length, 0) },
    bad: bad.map((x) => ({ id: x.id, split: 'dev', category: x.avoid ? 'avoid picked' : x.ruleFails.length ? `rule: ${x.ruleFails[0][0]}` : x.pFails.length ? 'prompt check' : 'misses wish', input: x.c.about || `${x.c.lang} ${x.c.focus ?? ''}`, expected: `good ${x.c.gold.good.join(', ')}; avoid ${x.c.gold.avoid.join(', ')}`, got: x.top.map((s) => s.id).join(', ') || 'no catalogue pick', why: [x.avoid ? `${x.avoid} avoid pick(s) in the top three` : '', ...x.ruleFails.map((r) => `${r[0]}: ${r[2]}`), ...x.pFails].filter(Boolean).join('; ') || `${x.good} of ${x.top.length} top picks fit the wish` })),
    notes: [],
  };
}

const SCORERS = { 'plan-day': (a) => scorePlanDay(a), 'parse-booking': (a, dir) => scoreParseBooking(a, dir), 'suggest-city': (a) => scoreSuggestCity(a) };

/** One feature's replay report: recording state, prompt match, score. Pure given the files. */
export function replayFeature(feature, { root, registryPath, allowFixture, dir }) {
  const cur = (() => { try { return currentPrompt(feature, registryPath); } catch { return null; } })();
  const base = { feature, prompt: cur ? { id: cur.id, version: cur.version, sha12: cur.sha12 } : null, gate_rule: GATES[feature], score_key: SCORE_KEY[feature], score_label: SCORE_LABEL[feature] };
  if (!cur) return { ...base, recording: 'missing', prompt_match: null, score: null, n: 0, slices: [], worst_slice: null, gate: { ok: true, failures: [] }, bad: [], notes: [`the prompt registry has no entry for ${feature}`] };
  const f = findRecording(root, feature, cur, { allowFixture });
  const extra = [];
  if (f.broken.length) extra.push(`${f.broken.length} unreadable recording file(s) ignored: ${f.broken.map((b) => b.rel).join(', ')}`);
  if (f.skipped) extra.push(`${f.skipped} fixture recording(s) ignored: a fixture never counts as a real recording`);
  if (f.status === 'missing') return { ...base, recording: 'missing', prompt_match: null, score: null, n: 0, slices: [], worst_slice: null, gate: { ok: true, failures: [] }, bad: [], notes: [`no recording of ${feature} yet: ${RECORD_HOW}`, ...extra] };
  if (f.status === 'stale') {
    const m = f.newest.meta;
    const why = `${f.newest.rel}: ${mismatches(m, cur).join('; ')}: record again`;
    return { ...base, recording: 'recorded', prompt_match: 'stale', recorded_prompt: { id: m.prompt_id, version: m.prompt_version, sha12: shortSha(m.prompt_sha256) }, file: f.newest.rel, score: null, n: 0, slices: [], worst_slice: null, gate: { ok: false, failures: [fail(`stale.${feature}`, null, null, why)] }, bad: [{ id: feature, split: 'dev', category: 'stale recording', input: `${cur.id} v${cur.version} ${cur.sha12}`, expected: 'a recording on the current prompt', got: mismatches(m, cur).join('; '), why }], notes: extra };
  }
  const rec = f.recording;
  const s = SCORERS[feature](rec.answers, dir);
  const m = rec.meta;
  const notes = [...s.notes, ...extra];
  if (m.provider === 'fixture') notes.push('FIXTURE recording: a handful of made-up answers that test the replay path, not model output');
  if (m.cached?.length) notes.push(`${m.cached.length} answer(s) in this recording came from the function's cache, not a fresh call`);
  if (m.failed && Object.keys(m.failed).length) notes.push(`${Object.keys(m.failed).length} case(s) failed when recording and are not scored: ${Object.keys(m.failed).slice(0, 6).join(', ')}`);
  const worst = s.slices[0] ? { ...s.slices[0] } : null;
  return {
    ...base, recording: 'recorded', prompt_match: 'current', file: rec.rel, provider: m.provider ?? null, models: m.models ?? {}, date: m.date ?? null,
    asked: m.cases?.asked ?? null, answered: Object.keys(rec.answers).length, cached: m.cached?.length ?? 0, failed: m.failed ? Object.keys(m.failed).length : 0,
    score: s.value, n: s.n, slices: s.slices, worst_slice: worst, heldout_score: s.heldout, gate: s.gate, cases: s.cases, metrics: s.metrics, bad: s.bad, notes,
  };
}

/** opts: { dir, recordingsDir, registryPath, allowFixture }. */
export async function run(opts = {}) {
  const dir = opts.dir ?? goldenDir();
  const root = opts.recordingsDir ?? recordingsRoot();
  const registryPath = registryFor(root, opts.registryPath ?? null);
  const allowFixture = opts.allowFixture ?? isFixtureRoot(root);
  const features = Object.fromEntries(FEATURES.map((f) => [f, replayFeature(f, { root, registryPath, allowFixture, dir })]));
  const list = Object.values(features);
  const stale = list.filter((x) => x.prompt_match === 'stale');
  const current = list.filter((x) => x.prompt_match === 'current' && x.score != null);
  const scoreFails = current.filter((x) => !x.gate.ok);
  const value = current.length ? r4(current.reduce((t, x) => t + x.score, 0) / current.length) : stale.length ? 0 : null;
  const failures = [...stale.flatMap((x) => x.gate.failures), ...scoreFails.flatMap((x) => x.gate.failures)];
  const status = stale.length ? 'fail' : current.length ? (scoreFails.length ? 'fail' : 'pass') : 'skipped';
  const notes = [
    `recorded: ${list.filter((x) => x.recording === 'recorded').map((x) => `${x.feature} (${x.prompt_match})`).join(', ') || 'nothing yet'}; missing: ${list.filter((x) => x.recording === 'missing').map((x) => x.feature).join(', ') || 'none'}`,
    `proposed score gates (not gating until the owner's first recording is read): plan-day rules pass ${GATES['plan-day'].rules_pass_min}; parse-booking micro F1 ${GATES['parse-booking'].micro_f1_min} and ${GATES['parse-booking'].invented_links_max} invented links; suggest-city P@3 ${GATES['suggest-city'].p_at_3_min} and ${GATES['suggest-city'].avoid_max} avoid picks. A stale recording (the prompt changed without a new recording) always fails.`,
    ...list.flatMap((x) => x.notes.map((n) => `${x.feature}: ${n}`)),
  ];
  const label = 'Replay score: mean over the features recorded on the current prompt (plan-day rules pass, parse-booking micro F1, suggest-city P@3)';
  const result = buildGoldenResult({
    surface: SURFACE, dir, eval: 'golden-replay', title, kind: 'llm-plan',
    score: { key: 'replay_score', label, higher_is_better: true }, devScored: [], heldoutScored: [], agreement: null, notes,
  });
  const g = result.golden;
  const slices = list.filter((x) => x.prompt_match === 'current' && x.score != null && x.n >= 3).map((x) => ({ key: `feature=${x.feature}`, n: x.n, score: x.score })).sort((a, b) => a.score - b.score || (a.key < b.key ? -1 : 1));
  g.score.value = value;
  g.slices = slices;
  g.worst_slice = slices[0] ? { ...slices[0] } : null;
  g.failures = list.flatMap((x) => x.bad).slice(0, 50).map((b) => ({ id: b.id, split: b.split, category: b.category, input: b.input, expected: b.expected, got: b.got, why: b.why }));
  g.replay = { gated_scores: SCORES_GATED, root_is_fixture: allowFixture, features, proposed_gates: GATES };
  result.headline.value = value;
  result.status = status;
  result.gated = stale.length > 0 || (SCORES_GATED && current.length > 0);
  result.gate = {
    ok: !(stale.length || (SCORES_GATED && scoreFails.length)),
    rule: `a recording exists for the current prompt of every recorded feature (always); with scores gated: ${Object.entries(GATES).map(([k, v]) => `${k} ${JSON.stringify(v)}`).join(', ')}`,
    tolerance: null, baseline: null, failures,
  };
  result.cases = current.length ? { n: current.reduce((t, x) => t + x.cases.n, 0), passed: current.reduce((t, x) => t + x.cases.passed, 0) } : null;
  result.metrics = flatten({
    score: value, n: g.n, verified_share: g.verified_share, real_share: g.real_share, worst_slice_score: g.worst_slice?.score ?? null,
    recorded: Object.fromEntries(list.map((x) => [x.feature, x.recording === 'recorded' ? 1 : 0])),
    current: Object.fromEntries(list.map((x) => [x.feature, x.prompt_match === 'current' ? 1 : 0])),
    stale: Object.fromEntries(list.map((x) => [x.feature, x.prompt_match === 'stale' ? 1 : 0])),
    feature_score: Object.fromEntries(current.map((x) => [x.feature, x.score])),
    feature_n: Object.fromEntries(current.map((x) => [x.feature, x.n])),
  });
  result.inputs = { ...result.inputs, recordings: allowFixture ? 'fixture or override folder' : 'evals/golden/recordings', registry: registryPath === undefined ? null : (registryPath.startsWith(REPO) ? registryPath.slice(REPO.length + 1).replace(/\\/g, '/') : 'override') };
  return result;
}

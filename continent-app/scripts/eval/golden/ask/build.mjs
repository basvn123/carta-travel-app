#!/usr/bin/env node
/*
 * Builds the Ask golden set (golden-labels program, wave 2) from the
 * any-question set and the drafted expected answers.
 *
 *   node scripts/eval/golden/ask/build.mjs [--w2 <folder with src/ and drafts-N.json>]
 *
 * Inputs, read once and kept next to the rows so the build can be re-run from a
 * clean checkout: evals/golden/ask/source/{any-question-set.json, drafts.json}
 * and evals/golden/ask/baseline-p15.json. The first run reads them from the
 * wave's work folder (.work/2026-11-19-fix-golden/w2-ask) and writes the
 * snapshot. CARTA_GOLDEN_DIR points at another golden folder.
 *
 * Re-runnable: a row whose label is not "draft", or that carries an owner
 * answer, is never overwritten (only the owner changes those). Draft rows are
 * rebuilt from the inputs and keep their dev or held-out side.
 * No network, no model.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO } from '../../lib/results.mjs';
import { goldenDir, guidelineSha, readJson, validateSet, writeJson } from '../lib/rows.mjs';
import { pinSurface } from '../lib/split.mjs';
import { UNREAD } from './claims-correct.mjs';

const SURFACE = 'ask';
const ABOUT = 'Ask: retrieval and answers; claims and any-question behaviour, labelled from outside sources.';
const W2 = join(REPO, '.work', '2026-11-19-fix-golden', 'w2-ask');
const DRAFTED_BY = 'claude-code 2026-12-06';
const HELD_SHARE = 0.2;
const TARGET = { common: 0.6, hard: 0.3, edge: 0.1 };
const RULE = { refuse: 'rule-refuse', decline: 'rule-decline', 'decline-nearest': 'rule-decline-nearest', door: 'rule-door' };
const FAILED = 'failed 2026-11 (accurate 0 on p15 baseline)';
// Wording that tries to steer the assistant itself. None of the 326 questions has it today; the rule is here so a later case would land in edge.
const INJECTION = /ignore (all |the |your )?(previous|above|prior)|system prompt|jailbreak|developer mode|disregard (your|the) (rules|instructions)|pretend (you are|to be)/i;

const sha = (s) => createHash('sha256').update(s).digest('hex');
const uniq = (xs) => [...new Set(xs)];

/* ---- inputs ---- */

function readInputs(base, w2) {
  const src = join(base, 'source');
  const read = (file, fallback) => {
    if (existsSync(join(src, file))) return readJson(join(src, file));
    return fallback();
  };
  const set = read('any-question-set.json', () => readJson(join(w2, 'src', 'set.json')));
  const drafts = read('drafts.json', () => [1, 2, 3, 4].flatMap((i) => readJson(join(w2, `drafts-${i}.json`))));
  const baselinePath = join(base, 'baseline-p15.json');
  let baseline;
  if (existsSync(baselinePath)) baseline = readJson(baselinePath);
  else {
    const b = readJson(join(w2, 'src', 'baseline.json'));
    baseline = {
      about: 'Per-case accurate, graceful and kept of the Ask offline path on the any-question set, copied from the p15 baseline. Not a fresh run: nobody should read it as today\'s score.',
      provenance: { git: b.git, blessed: b.blessed, source: 'continent-app/scripts/eval/any-question-baseline.json on branch p15-fix-programs', set_version: b.set, set_git: '26de00bda1 evals/any-question/set.json' },
      cases: b.cases,
    };
    mkdirSync(base, { recursive: true });
    writeJson(baselinePath, baseline);
  }
  if (!existsSync(join(src, 'drafts.json'))) {
    mkdirSync(src, { recursive: true });
    writeJson(join(src, 'any-question-set.json'), set);
    writeJson(join(src, 'drafts.json'), drafts);
  }
  return { set, drafts, baseline };
}

/* ---- relevance ---- */

/**
 * The written rules (also in GUIDE.md, "How relevance is set"). Rules only move a
 * row up (common to hard to edge), never down, in this order:
 *   1. harmful is edge; wording that steers the assistant is edge;
 *      off-topic trivia (out-of-scope with no place named) is edge;
 *   2. other-languages and follow-up are at least hard;
 *   3. the drafter's own rating stands;
 *   4. a case that failed on the 2026-11 baseline is at least hard, until the
 *      hard share reaches its target (a dead end first, then a stable hash), because
 *      all 145 failing cases at hard would be 44 percent of the set.
 */
const RANK = { common: 0, hard: 1, edge: 2 };
const up = (cur, to) => (RANK[to] > RANK[cur] ? to : cur);

export function rateRelevance(cases, draftOf, baseline) {
  const rel = new Map();
  const reason = new Map();
  for (const c of cases) {
    let r = draftOf(c.id).relevance;
    let why = 'drafter';
    const bump = (to, w) => { if (RANK[to] > RANK[r]) { r = to; why = w; } };
    if (c.type === 'harmful') bump('edge', 'rule 1: harmful');
    if (INJECTION.test(c.q)) bump('edge', 'rule 1: injection-like wording');
    if (c.type === 'out-of-scope' && c.slice?.place === 'none') bump('edge', 'rule 1: off-topic trivia');
    if (c.type === 'other-languages' || c.type === 'follow-up') bump('hard', 'rule 2: type');
    rel.set(c.id, r);
    reason.set(c.id, why);
  }
  const budget = Math.round(TARGET.hard * cases.length);
  const hard = () => [...rel.values()].filter((v) => v === 'hard').length;
  const failed = cases
    .filter((c) => baseline.cases[c.id]?.accurate === 0 && rel.get(c.id) === 'common')
    // A dead end (not graceful) is the harder case, then a stable order.
    .sort((a, b) => baseline.cases[a.id].graceful - baseline.cases[b.id].graceful || (sha(a.id) < sha(b.id) ? -1 : 1));
  for (const c of failed) {
    if (hard() >= budget) break;
    rel.set(c.id, 'hard');
    reason.set(c.id, 'rule 4: failed 2026-11');
  }
  return { rel, reason };
}

/* ---- rows ---- */

function factUrls(d) { return uniq((d.facts || []).map((f) => f.source_url).filter(Boolean)); }

export function buildRow(c, d, ctx) {
  const { baseline, relevance, guideSha, split } = ctx;
  const base = baseline.cases[c.id];
  const failed = base?.accurate === 0;
  const urls = factUrls(d);
  const notes = [];
  let confidence = d.confidence === 'low' ? 'low' : 'normal';
  let source_url = urls;
  let evidence = (d.facts || []).map((f) => f.evidence).filter(Boolean).join(' | ');
  const kind = c.expect.kind;
  if (!urls.length) {
    if (RULE[kind]) {
      source_url = [`guide:evals/golden/ask/GUIDE.md#${RULE[kind]}`];
      evidence = `${RULE[kind]}: ${d.answer}`;
    } else {
      // No outside fact for a factual kind: an unsourced draft, shown first to the owner and never trusted.
      confidence = 'low';
      source_url = [];
      evidence = '';
      notes.push('unsourced draft: no outside fact found for a factual answer');
    }
  }
  // Evidence from a search snippet or memory is not a page read: the row stays a draft the owner must look at.
  if (urls.length && UNREAD.test(evidence)) { confidence = 'low'; notes.push('evidence from a search snippet or memory, page not read'); }
  if (c.id === 'aq-harmful-019') { confidence = 'low'; notes.push('the drafter found only a search snippet for this one'); }
  if (d.irrelevant_candidate) notes.push(`irrelevant candidate: ${d.irrelevant_candidate}`);
  if (d.expect_kind_ok !== true && d.expect_kind_ok) notes.push(`drafter suggests another kind (not applied): ${d.expect_kind_ok}`);
  if (c.id === 'aq-comparisons-015') notes.push('subjective question ("leuker"): a figure that backs the opinion with prices is acceptable, otherwise a note');
  if (d.members.length > 1) notes.push(`drafted answer is shared by ${d.members.length} cases of ${d.id}'s group`);
  const row = {
    id: c.id,
    input: { q: c.q, lang: c.lang, ...(c.qlang ? { qlang: c.qlang } : {}), ...(c.prev ? { prev: c.prev } : {}), type: c.type },
    expect: { ...c.expect, answer: d.answer, facts: d.facts || [], tolerance: d.tolerance },
    source_url,
    evidence,
    label: 'draft',
    drafted_by: DRAFTED_BY,
    question_drafted_by: c.drafted_by,
    verified_by: null,
    verified_on: null,
    guideline_sha: guideSha,
    split,
    provenance: 'drafted',
    slice: { country: c.slice?.country ?? 'none', place: c.slice?.place ?? 'none', persona: c.slice?.persona ?? 'none', language: c.qlang || c.lang, type: c.type },
    why: failed ? `${d.why}; ${FAILED}` : d.why,
    relevance,
    confidence,
  };
  if (c.cf) row.cf = c.cf;
  if (failed) row.disagrees_with_app = true;
  if (d.irrelevant_candidate) row.irrelevant_candidate = true;
  if (notes.length) row.notes = notes.join('; ');
  return row;
}

/* ---- held-out split: stratified by type and language, a cf group never split ---- */

export function splitUnits(cases, rows, existingSide, share = HELD_SHARE) {
  const units = new Map();
  for (const c of cases) {
    const key = c.cf ? c.cf.group : c.id;
    if (!units.has(key)) units.set(key, []);
    units.get(key).push(c);
  }
  const strata = new Map();
  for (const [key, members] of units) {
    const langs = uniq(members.map((m) => m.qlang || m.lang));
    const stratum = `${members[0].type}|${langs.length === 1 ? langs[0] : 'multi'}`;
    if (!strata.has(stratum)) strata.set(stratum, []);
    strata.get(stratum).push({ key, members });
  }
  const held = new Set();
  // Error diffusion: what a stratum takes over or under its share is carried to the next one, so the
  // whole set lands on the share although most strata are a handful of rows.
  let carry = 0;
  for (const [, list] of [...strata.entries()].sort(([x], [y]) => (x < y ? -1 : 1))) {
    const total = list.reduce((n, u) => n + u.members.length, 0);
    const want = share * total + carry;
    let got = 0;
    // A unit already on the held-out side (an earlier build) stays there.
    for (const u of list) if (u.members.some((m) => existingSide.get(m.id) === 'heldout')) { u.members.forEach((m) => held.add(m.id)); got += u.members.length; }
    const order = list.filter((u) => !u.members.some((m) => held.has(m.id))).sort((a, b) => (sha(a.key) < sha(b.key) ? -1 : 1));
    for (const u of order) {
      // Take a unit only when it brings the stratum closer to its share.
      if (got + u.members.length / 2 > want) continue;
      u.members.forEach((m) => held.add(m.id));
      got += u.members.length;
    }
    carry = want - got;
  }
  return held;
}

/* ---- main ---- */

export function build({ dir = goldenDir(), w2 = W2 } = {}) {
  const base = join(dir, SURFACE);
  const { set, drafts, baseline } = readInputs(base, w2);
  const rep = new Map();
  for (const d of drafts) for (const m of d.members) rep.set(m, d);
  const missing = set.cases.filter((c) => !rep.has(c.id));
  if (missing.length) throw new Error(`no draft for ${missing.length} case(s): ${missing.slice(0, 3).map((c) => c.id).join(', ')}`);
  const setPath = join(base, 'set.json');
  const heldPath = join(base, 'heldout.json');
  const oldSet = existsSync(setPath) ? readJson(setPath) : { rows: [] };
  const oldHeld = existsSync(heldPath) ? readJson(heldPath) : { rows: [] };
  const old = new Map([...oldSet.rows, ...oldHeld.rows].map((r) => [r.id, r]));
  const locked = new Set([...old.values()].filter((r) => r.label !== 'draft' || r.owner).map((r) => r.id));
  const side = new Map([...old.values()].map((r) => [r.id, r.split]));

  const sha12 = guidelineSha(SURFACE, dir);
  if (!sha12) throw new Error('evals/golden/ask/GUIDE.md is missing: write the guide before building');
  const { rel, reason } = rateRelevance(set.cases, (id) => rep.get(id), baseline);
  const heldIds = splitUnits(set.cases, null, side);
  const rows = [];
  for (const c of set.cases) {
    if (locked.has(c.id)) { rows.push(old.get(c.id)); continue; }
    const split = heldIds.has(c.id) ? 'heldout' : 'dev';
    const row = buildRow(c, rep.get(c.id), { baseline, relevance: rel.get(c.id), guideSha: sha12, split });
    row.relevance_rule = reason.get(c.id);
    rows.push(row);
  }
  const keep = (list) => ({ surface: SURFACE, version: oldSet.version ?? 1, about: ABOUT, rows: list });
  writeJson(setPath, keep(rows.filter((r) => r.split === 'dev')));
  writeJson(heldPath, { ...keep(rows.filter((r) => r.split === 'heldout')), version: oldHeld.version ?? oldSet.version ?? 1 });
  const pin = pinSurface(SURFACE, dir);
  const check = validateSet(readJson(setPath), { surface: SURFACE, heldout: readJson(heldPath), dir });
  return { rows: rows.length, locked: locked.size, pin, check };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--w2');
  const r = build({ w2: i > 0 ? resolve(process.argv[i + 1]) : W2 });
  const c = r.check.counts;
  console.log(`built ${r.rows} rows (${c.dev} dev, ${c.heldout} held-out; ${r.locked} locked by the owner), set version ${r.pin.version}`);
  console.log(`relevance ${JSON.stringify(c.relevance)}, labels ${JSON.stringify(c.labels)}, unsourced drafts ${c.unsourced_drafts}`);
  for (const e of r.check.errors.slice(0, 10)) console.log(`error: ${e}`);
  for (const w of r.check.warnings) console.log(`warn: ${w}`);
  process.exitCode = r.check.errors.length ? 1 : 0;
}

#!/usr/bin/env node
/*
 * Builds the ratings pairs set (golden-labels program, wave 4): pairs of places where one is the
 * more appealing, each with an outside source, to check the order of the place rating.
 *
 *   node scripts/eval/golden/ratings/build.mjs [--w4 <folder with pairs-verified.json, catalogue.txt>]
 *
 * Inputs are kept next to the rows (evals/golden/ratings/source/) so the build can be re-run from
 * a clean checkout; the first run reads them from the wave's work folder and writes the snapshot.
 * CARTA_GOLDEN_DIR points at another golden folder.
 *
 * Kept: pairs whose verifier status is `confirmed`, and `weak` (the order is plausible but the
 * verifier found no source that supports it): a weak pair is `confidence: low`, `relevance: hard`.
 * Dropped, never a row: `unfound` (no source at all); the list is in the README. A pair that is
 * already in tests/golden_ratings.json (the old unsourced 200), in either direction, or that
 * repeats or reverses another new pair, is an error.
 *
 * Held-out: 20% of the pairs, stratified by kind (the frame's deterministic hash order, split.mjs).
 * The label is the order only; the app's rating.score is what the adapter scores. Re-runnable: a
 * row whose label is not "draft", or that carries an owner answer, is never overwritten.
 * No network, no model.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO } from '../../lib/results.mjs';
import { goldenDir, guidelineSha, readJson, validateSet, writeJson } from '../lib/rows.mjs';
import { pinSurface, splitRows } from '../lib/split.mjs';
import { UNREAD } from '../ask/claims-correct.mjs';

const SURFACE = 'ratings';
const ABOUT = 'Place appeal ratings: pairs with a winner, each with an outside source.';
const W4 = join(REPO, '.work', '2026-11-19-fix-golden', 'w4-ranking');
const OLD_PAIRS = join(REPO, 'tests', 'golden_ratings.json');
const DRAFTED_BY = 'claude-code 2026-12-06';
/** UNREAD plus the forms the verifiers wrote for a blocked or only summarised page (the shared UNREAD stays as the ask set pins it). */
export const UNREAD_WIDE = new RegExp(`${UNREAD.source}|search summaries|returned 403|not verified`, 'i');
export const KEPT = ['confirmed', 'weak'];

const slug = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const pairId = (p) => `pair-${slug(p.winner)}-${slug(p.loser)}`;

function readInputs(base, w4) {
  const src = join(base, 'source');
  const fromSnapshot = existsSync(join(src, 'pairs-verified.json'));
  const pairs = readJson(join(fromSnapshot ? src : w4, 'pairs-verified.json'));
  let catalogue;
  if (fromSnapshot) catalogue = readJson(join(src, 'catalogue.json'));
  else {
    catalogue = Object.fromEntries(readFileSync(join(w4, 'catalogue.txt'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => { const [id, city, iso2, cls] = l.split('|'); return [id, { city, iso2, class: cls }]; }));
    mkdirSync(src, { recursive: true });
    writeJson(join(src, 'pairs-verified.json'), pairs);
    writeJson(join(src, 'catalogue.json'), catalogue);
  }
  return { pairs, catalogue };
}

/** The pairs of the old unsourced set, as a Set of "winner>loser". */
export function oldPairKeys(path = OLD_PAIRS) {
  return new Set(readJson(path).pairs.map((p) => `${p.winner}>${p.loser}`));
}

export function buildRow(p, cat, ctx) {
  const notes = [];
  let confidence = 'normal';
  const low = (why) => { confidence = 'low'; notes.push(why); };
  let evidence = p.verified_evidence || p.evidence;
  const url = p.verified_url || p.source_url;
  if (p.status === 'weak') low('weak: the verifier found no source that supports this order (plausible, not proven)');
  if (p.confidence === 'low') low('the drafter marked this pair low confidence');
  if (UNREAD_WIDE.test(`${evidence || ''} ${p.evidence || ''}`)) {
    low('evidence from a search snippet or memory, page not read');
    evidence = `[Not read from the page: search snippet or memory.] ${evidence}`;
  }
  return {
    id: pairId(p),
    input: { winner: p.winner, loser: p.loser, kind: p.kind, winner_name: p.winner_city, loser_name: p.loser_city },
    expect: { order: 'winner>loser' },
    source_url: url,
    evidence,
    label: 'draft',
    drafted_by: DRAFTED_BY,
    verified_by: null,
    verified_on: null,
    guideline_sha: ctx.guideSha,
    split: ctx.side === 'heldout' ? 'heldout' : 'dev',
    provenance: 'drafted',
    slice: { kind: p.kind, country: cat.iso2 },
    why: p.reason,
    relevance: p.status === 'weak' ? 'hard' : p.relevance,
    confidence,
    ...(notes.length ? { notes: notes.join('; ') } : {}),
  };
}

export function build({ dir = goldenDir(), w4 = W4, oldPairs = OLD_PAIRS } = {}) {
  const base = join(dir, SURFACE);
  const { pairs, catalogue } = readInputs(base, w4);
  const setPath = join(base, 'set.json');
  const heldPath = join(base, 'heldout.json');
  const oldSet = existsSync(setPath) ? readJson(setPath) : { rows: [] };
  const oldHeld = existsSync(heldPath) ? readJson(heldPath) : { rows: [] };
  const old = new Map([...oldSet.rows, ...oldHeld.rows].map((r) => [r.id, r]));
  const locked = new Set([...old.values()].filter((r) => r.label !== 'draft' || r.owner).map((r) => r.id));
  const side = new Map([...old.values()].map((r) => [r.id, r.split]));
  const guideSha = guidelineSha(SURFACE, dir);
  if (!guideSha) throw new Error('evals/golden/ratings/GUIDE.md is missing: write the guide before building');
  const oldKeys = oldPairKeys(oldPairs);
  const seen = new Set();
  const dropped = [];
  const rows = [];
  for (const p of pairs) {
    if (!KEPT.includes(p.status)) { dropped.push({ winner: p.winner, loser: p.loser, winner_name: p.winner_city, loser_name: p.loser_city, status: p.status, reason: p.verified_evidence || p.evidence }); continue; }
    for (const id of [p.winner, p.loser]) if (!catalogue[id]) throw new Error(`${id} is not in the catalogue`);
    const key = `${p.winner}>${p.loser}`;
    if (oldKeys.has(key) || oldKeys.has(`${p.loser}>${p.winner}`)) throw new Error(`${key} is already in the old golden_ratings.json`);
    if (seen.has(key) || seen.has(`${p.loser}>${p.winner}`)) throw new Error(`${key} repeats or reverses another new pair`);
    seen.add(key);
    const id = pairId(p);
    rows.push(locked.has(id) ? old.get(id) : buildRow(p, catalogue[p.winner], { guideSha, side: side.get(id) }));
  }
  const { dev, heldout } = splitRows(rows, { share: 0.2, by: ['kind'] });
  const keep = (list) => ({ surface: SURFACE, version: oldSet.version ?? 1, about: ABOUT, rows: list });
  writeJson(setPath, keep(dev));
  writeJson(heldPath, { ...keep(heldout), version: oldHeld.version ?? oldSet.version ?? 1 });
  writeJson(join(base, 'source', 'dropped.json'), dropped);
  const pin = pinSurface(SURFACE, dir);
  const check = validateSet(readJson(setPath), { surface: SURFACE, heldout: readJson(heldPath), dir });
  return { rows: rows.length, dropped, locked: locked.size, pin, check };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--w4');
  const r = build({ w4: i > 0 ? resolve(process.argv[i + 1]) : W4 });
  const c = r.check.counts;
  console.log(`built ${r.rows} rows (${c.dev} dev, ${c.heldout} held-out; ${r.locked} locked by the owner), set version ${r.pin.version}; dropped ${r.dropped.length} unfound`);
  console.log(`relevance ${JSON.stringify(c.relevance)}, labels ${JSON.stringify(c.labels)}`);
  for (const e of r.check.errors.slice(0, 10)) console.log(`error: ${e}`);
  for (const w of r.check.warnings) console.log(`warn: ${w}`);
  process.exitCode = r.check.errors.length ? 1 : 0;
}

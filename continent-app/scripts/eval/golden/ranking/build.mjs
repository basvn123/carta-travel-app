#!/usr/bin/env node
/*
 * Builds the ranking set (golden-labels program, wave 4): one row per persona and place grade
 * (0 to 3), from outside-sourced drafts.
 *
 *   node scripts/eval/golden/ranking/build.mjs [--w4 <folder with pool.json, grades-*-verified.json, catalogue.txt>]
 *
 * Inputs are kept next to the rows (evals/golden/ranking/source/) so the build can be re-run from
 * a clean checkout; the first run reads them from the wave's work folder and writes the snapshot.
 * CARTA_GOLDEN_DIR points at another golden folder.
 *
 * Per grade: the verifier's grade, url and evidence win where there are any (verified_*), else the
 * draft's. A grade is `confidence: low` when the draft said so, when the verifier did not find a
 * source (unfound), when nobody checked it (it was neither in the app's top 10 nor an outside 3),
 * or when the evidence is a search snippet or memory (UNREAD): such a row is never shown as read.
 *
 * Held-out: 3 whole personas, one per kind (beach, outdoor, city), the one whose id has the lowest
 * sha256 in its kind (the frame's own ordering, split.mjs). Whole personas, so a persona's order
 * is never half in the tuning set. The label is the grade only; the app's rank or match percent is
 * what the adapter scores and is never written here.
 *
 * Re-runnable: a row whose label is not "draft", or that carries an owner answer, is never
 * overwritten. No network, no model.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO } from '../../lib/results.mjs';
import { goldenDir, guidelineSha, readJson, sha256Hex, validateSet, writeJson } from '../lib/rows.mjs';
import { pinSurface } from '../lib/split.mjs';
import { UNREAD } from '../ask/claims-correct.mjs';

const SURFACE = 'ranking';
const ABOUT = 'Recommendation ranking: places graded 0 to 3 per persona.';
const W4 = join(REPO, '.work', '2026-11-19-fix-golden', 'w4-ranking');
const DRAFTED_BY = 'claude-code 2026-12-06';
const GRADE_FILES = ['grades-a-verified.json', 'grades-b-verified.json'];
const SOURCE_FILES = ['pool.json', ...GRADE_FILES];

/** What each persona is mostly about; the held-out personas are one per kind. */
export const PERSONA_KIND = {
  'family-toddler': 'beach', 'beach-family': 'beach', 'island-hopper': 'beach',
  'hiking-couple': 'outdoor', cyclist: 'outdoor', skier: 'outdoor', wellness: 'outdoor',
  'friends-out': 'city', 'slow-culture': 'city', backpacker: 'city', foodie: 'city', 'no-car-rail': 'city',
};
export const KINDS = ['beach', 'outdoor', 'city'];

/** UNREAD plus the forms the verifiers wrote for a blocked or only summarised page (the shared UNREAD stays as the ask set pins it). */
export const UNREAD_WIDE = new RegExp(`${UNREAD.source}|search summaries|returned 403|not verified`, 'i');

const slug = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** One held-out persona per kind: the lowest sha256 of the persona id (the frame's order). Deterministic. */
export function heldoutPersonas(personaIds, kindOf = PERSONA_KIND) {
  return KINDS.map((k) => personaIds.filter((p) => kindOf[p] === k).map((p) => [sha256Hex(p), p]).sort((a, b) => (a[0] < b[0] ? -1 : 1))[0]?.[1]).filter(Boolean);
}

function readCatalogue(text) {
  return new Map(text.split(/\r?\n/).filter(Boolean).map((l) => { const [id, city, iso2, cls] = l.split('|'); return [id, { city, iso2, class: cls }]; }));
}

function readInputs(base, w4) {
  const src = join(base, 'source');
  const fromSnapshot = existsSync(join(src, 'pool.json'));
  const folder = fromSnapshot ? src : w4;
  const pool = readJson(join(folder, 'pool.json'));
  const grades = GRADE_FILES.flatMap((f) => readJson(join(folder, f)));
  let catalogue;
  if (fromSnapshot) catalogue = new Map(Object.entries(readJson(join(src, 'catalogue.json'))));
  else {
    catalogue = readCatalogue(readFileSync(join(folder, 'catalogue.txt'), 'utf8'));
    mkdirSync(src, { recursive: true });
    for (const f of SOURCE_FILES) writeJson(join(src, f), readJson(join(folder, f)));
    writeJson(join(src, 'catalogue.json'), Object.fromEntries(catalogue));
  }
  return { pool, grades, catalogue };
}

/** One row. `g` is one grade entry, `persona` the pool's persona record, `place` the pool's entry (or null for an outside pick). */
export function buildRow(persona, g, place, cat, ctx) {
  const p = persona.persona;
  const notes = [];
  const checked = g.status !== undefined;
  const useVerified = g.verified_grade !== undefined && g.verified_grade !== null;
  const grade = useVerified ? g.verified_grade : g.grade;
  const url = useVerified && g.verified_url ? g.verified_url : g.source_url;
  let evidence = useVerified && g.verified_evidence ? g.verified_evidence : g.evidence;
  let confidence = 'normal';
  const low = (why) => { confidence = 'low'; notes.push(why); };
  if (g.confidence === 'low') low('the drafter marked this grade low confidence');
  if (g.status === 'unfound') low('the verifier found no source for this grade; it is the draft only');
  else if (!checked) low('not checked by a second read (it was neither in the app\'s top 10 nor an outside grade of 3): the draft grade stands');
  if (g.status === 'changed') notes.push(`the verifier changed the grade from ${g.grade} to ${g.verified_grade}`);
  if (UNREAD_WIDE.test(`${evidence || ''} ${g.evidence || ''}`)) {
    low('evidence from a search snippet or memory, page not read');
    evidence = `[Not read from the page: search snippet or memory.] ${evidence}`;
  }
  if (g.id === 'FCO') notes.push('FCO (Rome (Fiumicino)) is graded as the city of Rome, as the drafter did (GUIDE: the FCO note)');
  return {
    id: `rank-${slug(p.id)}-${slug(g.id)}`,
    input: { persona: p.id, month: p.month, taste: p.taste, place_id: g.id, city: g.city },
    expect: { grade },
    source_url: url,
    evidence,
    label: 'draft',
    drafted_by: DRAFTED_BY,
    verified_by: null,
    verified_on: null,
    guideline_sha: ctx.guideSha,
    split: ctx.heldout.includes(p.id) ? 'heldout' : 'dev',
    provenance: 'drafted',
    slice: { persona: p.id, kind: PERSONA_KIND[p.id], country: cat.iso2, class: cat.class, from: g.from },
    why: g.reason,
    // The app's own top 20 are the common test; a place a guide names that the app did not list is the hard one.
    relevance: place ? 'common' : 'hard',
    confidence,
    ...(notes.length ? { notes: notes.join('; ') } : {}),
  };
}

export function build({ dir = goldenDir(), w4 = W4 } = {}) {
  const base = join(dir, SURFACE);
  const { pool, grades, catalogue } = readInputs(base, w4);
  const setPath = join(base, 'set.json');
  const heldPath = join(base, 'heldout.json');
  const oldSet = existsSync(setPath) ? readJson(setPath) : { rows: [] };
  const oldHeld = existsSync(heldPath) ? readJson(heldPath) : { rows: [] };
  const old = new Map([...oldSet.rows, ...oldHeld.rows].map((r) => [r.id, r]));
  const locked = new Set([...old.values()].filter((r) => r.label !== 'draft' || r.owner).map((r) => r.id));
  const guideSha = guidelineSha(SURFACE, dir);
  if (!guideSha) throw new Error('evals/golden/ranking/GUIDE.md is missing: write the guide before building');
  const personaIds = pool.map((x) => x.persona.id);
  const heldout = heldoutPersonas(personaIds);
  const rows = [];
  for (const rec of pool) {
    const entry = grades.find((x) => x.persona === rec.persona.id);
    if (!entry) throw new Error(`no grades for persona ${rec.persona.id}`);
    for (const g of entry.grades) {
      const cat = catalogue.get(g.id);
      if (!cat) throw new Error(`${g.id} (${rec.persona.id}) is not in the catalogue`);
      const place = rec.top.find((t) => t.id === g.id) || null;
      const id = `rank-${slug(rec.persona.id)}-${slug(g.id)}`;
      rows.push(locked.has(id) ? old.get(id) : buildRow(rec, g, place, cat, { guideSha, heldout }));
    }
  }
  const dev = rows.filter((r) => r.split === 'dev');
  const held = rows.filter((r) => r.split === 'heldout');
  const keep = (list) => ({ surface: SURFACE, version: oldSet.version ?? 1, about: ABOUT, rows: list });
  writeJson(setPath, keep(dev));
  writeJson(heldPath, { ...keep(held), version: oldHeld.version ?? oldSet.version ?? 1 });
  const pin = pinSurface(SURFACE, dir);
  const check = validateSet(readJson(setPath), { surface: SURFACE, heldout: readJson(heldPath), dir });
  return { rows: rows.length, locked: locked.size, heldout, pin, check };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--w4');
  const r = build({ w4: i > 0 ? resolve(process.argv[i + 1]) : W4 });
  const c = r.check.counts;
  console.log(`built ${r.rows} rows (${c.dev} dev, ${c.heldout} held-out; ${r.locked} locked by the owner), set version ${r.pin.version}`);
  console.log(`held-out personas: ${r.heldout.join(', ')}`);
  console.log(`relevance ${JSON.stringify(c.relevance)}, labels ${JSON.stringify(c.labels)}`);
  for (const e of r.check.errors.slice(0, 10)) console.log(`error: ${e}`);
  for (const w of r.check.warnings) console.log(`warn: ${w}`);
  process.exitCode = r.check.errors.length ? 1 : 0;
}

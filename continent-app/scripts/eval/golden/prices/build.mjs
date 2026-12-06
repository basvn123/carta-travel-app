#!/usr/bin/env node
/*
 * Builds the price truth set (golden-labels program, wave 3) from 60 chosen towns and the
 * dated outside quotes a drafter read on 2026-12-06.
 *
 *   node scripts/eval/golden/prices/build.mjs [--w3 <folder with towns.json and quotes-*.json>]
 *
 * Inputs are kept next to the rows (evals/golden/prices/source/) so the build can be re-run from
 * a clean checkout; the first run reads them from the wave's work folder and writes the snapshot.
 * quotes-fill.json wins, part by part, over the two main quote files where it has a part
 * (a part is bed.dorm_eur, bed.double_eur, food.per_day_eur). CARTA_GOLDEN_DIR points at another
 * golden folder.
 *
 * source/booking-quotes.json (Booking.com medians read in a browser for named May and August 2027
 * stays) replaces the label of the bed rows it covers: low = the lower median, high = the higher,
 * typical = their mean. Money and food follow convert.mjs: one rate per currency, one food formula.
 *
 * One row per town and measure: bed-double, bed-dorm, food-day. A measure with no quote is
 * skipped and counted (a town with no quote at all is listed). The label is the quote only; the
 * app's value is what the adapter scores and is never written here.
 *
 * Re-runnable: a row whose label is not "draft", or that carries an owner answer, is never
 * overwritten. Draft rows are rebuilt from the inputs and keep their dev or held-out side.
 * No network, no model.
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO } from '../../lib/results.mjs';
import { goldenDir, guidelineSha, readJson, validateSet, writeJson } from '../lib/rows.mjs';
import { pinSurface, splitRows } from '../lib/split.mjs';
import { UNREAD } from '../ask/claims-correct.mjs';
import { FOOD_FORMULA, RATES, RATE_DATE, foodFromMeals, recomputeQuote } from './convert.mjs';

const SURFACE = 'prices';
const ABOUT = 'Place and stay prices: bed per night and food per day, with a dated real quote and its tier.';
const W3 = join(REPO, '.work', '2026-11-19-fix-golden', 'w3-prices');
const DRAFTED_BY = 'claude-code 2026-12-06';
const QUOTE_FILES = ['quotes-0-29.json', 'quotes-30-59.json', 'quotes-fill.json'];
export const MEASURES = ['bed-double', 'bed-dorm', 'food-day'];
const UNIT = { 'bed-double': 'EUR per night', 'bed-dorm': 'EUR per night', 'food-day': 'EUR per person per day' };
const PEOPLE = { 'bed-double': 2, 'bed-dorm': 1, 'food-day': 1 };
// An exchange rate the drafter did not check against a published rate.
const FX_UNCHECKED = /assumed|not checked|unchecked/i;
const BYT = /budgetyourtrip\./i;

const slug = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* ---- inputs ---- */

function readInputs(base, w3) {
  const src = join(base, 'source');
  const fromSnapshot = existsSync(join(src, 'towns.json'));
  const folder = fromSnapshot ? src : w3;
  const towns = readJson(join(folder, 'towns.json'));
  const files = QUOTE_FILES.map((f) => ({ file: f, quotes: readJson(join(folder, f)) }));
  if (!fromSnapshot) {
    mkdirSync(src, { recursive: true });
    writeJson(join(src, 'towns.json'), towns);
    for (const f of files) writeJson(join(src, f.file), f.quotes);
  }
  return { towns, files };
}

/** The part of each quote (bed.dorm_eur, ...) with the town's note from the file it came from. The fill file wins where it has a part. */
export function mergeQuotes(files) {
  const byId = new Map();
  for (const { quotes } of files) {
    for (const q of quotes) {
      const cur = byId.get(q.id) || { id: q.id, parts: {}, meta: {} };
      for (const [key, part] of [['dorm', q.bed?.dorm_eur], ['double', q.bed?.double_eur], ['food', q.food?.per_day_eur]]) {
        if (part) cur.parts[key] = { ...part, town_note: q.notes || '' };
      }
      for (const k of ['relevance', 'why', 'confidence']) if (q[k] !== undefined && cur.meta[k] === undefined) cur.meta[k] = q[k];
      if (q.confidence === 'low') cur.meta.confidence = 'low';
      byId.set(q.id, cur);
    }
  }
  return byId;
}

/* ---- rows ---- */

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function buildRow(town, partIn, measure, meta, ctx) {
  const { guideSha, split } = ctx;
  const notes = [];
  let confidence = 'normal';
  const low = (why) => { confidence = 'low'; notes.push(why); };
  let part = partIn;
  let fxApprox = false;
  let derived = false;
  let evidence;
  let basis;
  if (part.booking) {
    // A booking-site median for named stay dates, read on the page: the strongest quote kind (GUIDE).
    evidence = part.evidence;
    basis = part.basis;
    if (part.thin) low(`thin supply: only ${part.minN} results kept in the thinner month, weak evidence`);
    if (part.note) notes.push(part.note);
  } else {
    const conv = [];
    // A drafter note about the old rate is superseded once the figure is on the one rate.
    const dropStale = () => { part = { ...part, town_note: String(part.town_note || '').split(/(?<=\.)\s+/).filter((x) => !/1\.15|converted at about|approximate rate/i.test(x)).join(' ') }; };
    if (measure === 'food-day') {
      // The one food formula, from the meal prices in the evidence; a row that does not show them is marked derived.
      const f = foodFromMeals(part.evidence, town.iso2);
      if (f) {
        conv.push(`Recomputed with the one food formula (${FOOD_FORMULA}). Conversion: ${f.conversion}.`);
        notes.push(`food recomputed with the one formula (the draft had ${part.low}/${part.typical}/${part.high})`);
        part = { ...part, low: f.low, typical: f.typical, high: f.high };
        dropStale();
        basis = `one food formula on dated meal prices: 2.5 x inexpensive meal (typical), 2.5 x its range low, 1.5 x meal + 0.5 x mid-range meal for two (high)`;
        fxApprox = f.approx;
      } else {
        derived = true;
        const rc = recomputeQuote(part);
        part = { ...part, low: rc.low, typical: rc.typical, high: rc.high };
        fxApprox = rc.approx;
        if (rc.changes.length) notes.push(`rate recomputed at USD ${RATES.USD.rate} per EUR: ${rc.changes.join('; ')}`);
        basis = `derived, not on the one food formula: ${part.basis}`;
        low('derived food figure, not on the one formula: no meal prices in the evidence (traveller-reported spend or a drafter estimate)');
        notes.push('derived: its basis is in expect.basis');
      }
    } else {
      const rc = recomputeQuote(part);
      part = { ...part, low: rc.low, typical: rc.typical, high: rc.high };
      fxApprox = rc.approx;
      if (rc.changes.length) {
        conv.push(`Recomputed at USD ${RATES.USD.rate} / GBP ${RATES.GBP.rate} per EUR (${RATE_DATE}) from the source amount: ${rc.changes.join('; ')}.`);
        notes.push(`rate recomputed on the one rate per currency: ${rc.changes.join('; ')}`);
        dropStale();
        part = { ...part, currency_note: '' };
      }
      basis = measure === 'bed-dorm' ? 'hostel dorm bed, average' : part.kind;
    }
    if (fxApprox) notes.push('currency approximate: a converted figure could not be traced to a source amount on the one dated rate');
    evidence = [part.evidence, part.currency_note ? `Conversion: ${part.currency_note}` : '', ...conv].filter(Boolean).join(' ');
    // Budget Your Trip refuses a page fetch (403): its numbers came from search snippets.
    if (BYT.test(part.source_url)) low('Budget Your Trip figure read from a search snippet, page not read');
    // Evidence from a search snippet or memory is not a page read: the row stays a draft the owner must look at.
    else if (UNREAD.test(`${part.evidence || ''} ${part.basis || ''} ${part.currency_note || ''} ${part.town_note || ''}`)) low('evidence from a search snippet or memory, page not read');
    // Never show unread evidence as if it was read: the evidence itself says so.
    if (confidence === 'low' && !derived) evidence = `[Not read from the page: search snippet or memory.] ${evidence}`;
    else if (confidence === 'low') evidence = `[Not read from the page: search snippet or memory, or a derived figure.] ${evidence}`;
    if (meta.confidence === 'low') low('the drafter marked this town low confidence');
    if (FX_UNCHECKED.test(`${part.evidence || ''} ${part.currency_note || ''}`) && fxApprox) low('exchange rate assumed, not checked against a published rate');
    if (fxApprox) confidence = 'low';
  }
  const lowEnd = num(part.low);
  const highEnd = num(part.high);
  if (lowEnd == null || highEnd == null) notes.push('the quote has no low or high end: the adapter assumes typical plus or minus 25%');
  else if (lowEnd === highEnd) notes.push('the quote is a point (low = typical = high): the adapter assumes typical plus or minus 25%');
  if (part.town_note) notes.push(`drafter note: ${part.town_note}`);
  return {
    id: `price-${slug(town.id)}-${measure}`,
    input: { place_id: town.id, name: town.name, iso2: town.iso2, measure, people: PEOPLE[measure] },
    expect: {
      low: lowEnd, typical: num(part.typical), high: highEnd, unit: UNIT[measure],
      quote_date: part.quote_date, stay_dates: part.stay_dates ?? 'average, year',
      basis: basis ?? part.kind,
    },
    source_url: part.source_url,
    evidence,
    label: 'draft',
    drafted_by: DRAFTED_BY,
    verified_by: null,
    verified_on: null,
    guideline_sha: guideSha,
    split,
    provenance: 'real',
    slice: { tier: town.tier, class: town.class, bed_q: town.bed_q, country: town.iso2, measure },
    why: `${meta.why || 'town'}; ${measure}`,
    relevance: meta.relevance || 'common',
    confidence,
    ...(fxApprox ? { fx_approx: true } : {}),
    ...(derived ? { derived: true } : {}),
    ...(notes.length ? { notes: notes.join('; ') } : {}),
  };
}

/** The Booking.com quote of a row as a part: low = lower median, high = higher, typical = their mean. */
export function bookingPart(q, meta) {
  const m = [q.may.med, q.aug.med];
  const lo = Math.min(...m);
  const hi = Math.max(...m);
  const minN = Math.min(q.may.n, q.aug.n);
  const per = (s, label, dates) => `${label} (${dates}) n=${s.n}, min ${s.min}, median ${s.med}, max ${s.max}`;
  const dorm = /dorm/.test(q.measure);
  const hostelPrivate = /hostel private room/.test(q.measure);
  return {
    booking: true,
    low: lo, typical: Math.round(((lo + hi) / 2) * 100) / 100, high: hi,
    source_url: q.url,
    evidence: `Booking.com results pages for a stay search, read ${meta.searched_on} in a signed-in browser, prices in EUR per night (${dorm ? 'per dorm bed' : 'per room'}): ${per(q.may, 'May 2027', meta.stays.may)}; ${per(q.aug, 'August 2027', meta.stays.aug)}. Method: ${meta.method} Signed-in member (Genius) prices may show, and Booking's default order is ranked, not a random sample. Label: low = the lower of the two medians, high = the higher, typical = their mean; the adapter widens that range to typical plus or minus 25% when it is narrower.${minN < 8 ? ' Thin supply: fewer than 8 results kept in a month.' : ''}`,
    quote_date: meta.searched_on,
    stay_dates: `May 2027 (${meta.stays.may}) and August 2027 (${meta.stays.aug})`,
    basis: dorm ? 'hostel dorm bed, Booking.com median of the first 20 results (hostel filter, 1 adult)' : hostelPrivate ? 'hostel private room, Booking.com median of the first 20 results (hostel filter, 2 adults)' : '3-star hotel double, Booking.com median of the first 20 results (3-star filter, 2 adults)',
    kind: hostelPrivate ? 'hostel private room' : '3-star hotel double',
    thin: minN < 8,
    minN,
    note: hostelPrivate ? 'replaces an earlier Budget Your Trip label of 17/17/17 EUR from a hostels page, a dorm-level price that could not be a private room' : null,
    town_note: '',
  };
}

/* ---- main ---- */

export function build({ dir = goldenDir(), w3 = W3 } = {}) {
  const base = join(dir, SURFACE);
  const { towns, files } = readInputs(base, w3);
  const merged = mergeQuotes(files);
  // Booking.com medians read in a browser for named stay dates: they replace the label of the rows they cover.
  const bookingPath = join(base, 'source', 'booking-quotes.json');
  const booking = existsSync(bookingPath) ? readJson(bookingPath) : { meta: null, quotes: {} };
  const setPath = join(base, 'set.json');
  const heldPath = join(base, 'heldout.json');
  const oldSet = existsSync(setPath) ? readJson(setPath) : { rows: [] };
  const oldHeld = existsSync(heldPath) ? readJson(heldPath) : { rows: [] };
  const old = new Map([...oldSet.rows, ...oldHeld.rows].map((r) => [r.id, r]));
  const locked = new Set([...old.values()].filter((r) => r.label !== 'draft' || r.owner).map((r) => r.id));
  const sha12 = guidelineSha(SURFACE, dir);
  if (!sha12) throw new Error('evals/golden/prices/GUIDE.md is missing: write the guide before building');

  const PART = { 'bed-double': 'double', 'bed-dorm': 'dorm', 'food-day': 'food' };
  const skipped = [];
  const noQuote = [];
  const drafts = [];
  for (const town of towns) {
    const q = merged.get(town.id);
    if (!q || !Object.keys(q.parts).length) { noQuote.push(town.id); continue; }
    for (const m of MEASURES) {
      let part = q.parts[PART[m]];
      const bq = booking.quotes[`price-${slug(town.id)}-${m}`];
      if (bq) part = bookingPart(bq, booking.meta);
      // A part without a typical figure cannot be scored.
      if (!part || num(part.typical) == null) { skipped.push(`${town.id}|${m}`); continue; }
      drafts.push({ town, part, m, meta: q.meta });
    }
  }
  const side = new Map([...old.values()].map((r) => [r.id, r.split]));
  const rows = drafts.map(({ town, part, m, meta }) => {
    const id = `price-${slug(town.id)}-${m}`;
    if (locked.has(id)) return old.get(id);
    return buildRow(town, part, m, meta, { guideSha: sha12, split: side.get(id) === 'heldout' ? 'heldout' : 'dev' });
  });
  const { dev, heldout } = splitRows(rows, { share: 0.2, by: ['tier', 'measure'] });
  const keep = (list) => ({ surface: SURFACE, version: oldSet.version ?? 1, about: ABOUT, rows: list });
  writeJson(setPath, keep(dev));
  writeJson(heldPath, { ...keep(heldout), version: oldHeld.version ?? oldSet.version ?? 1 });
  const pin = pinSurface(SURFACE, dir);
  const check = validateSet(readJson(setPath), { surface: SURFACE, heldout: readJson(heldPath), dir });
  return { rows: rows.length, locked: locked.size, skipped, noQuote, pin, check };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--w3');
  const r = build({ w3: i > 0 ? resolve(process.argv[i + 1]) : W3 });
  const c = r.check.counts;
  console.log(`built ${r.rows} rows (${c.dev} dev, ${c.heldout} held-out; ${r.locked} locked by the owner), set version ${r.pin.version}`);
  console.log(`skipped ${r.skipped.length} measures with no quote; towns with no quote at all: ${r.noQuote.join(', ') || 'none'}`);
  console.log(`relevance ${JSON.stringify(c.relevance)}, labels ${JSON.stringify(c.labels)}`);
  for (const e of r.check.errors.slice(0, 10)) console.log(`error: ${e}`);
  for (const w of r.check.warnings) console.log(`warn: ${w}`);
  process.exitCode = r.check.errors.length ? 1 : 0;
}

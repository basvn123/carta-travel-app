/*
 * Adapter: the price truth set (golden-labels program, wave 3).
 *
 * Each row is a dated outside quote for a town (a double room per night, a hostel dorm bed
 * per night, or food per person per day). The app's own figure is read from the current wire
 * with the app's own price functions (prices/app-values.mjs: priceDays in
 * continent-app/src/lib/price/priceDay.js with DEFAULT_PRICE_REQUEST from request.js, and
 * foodBreakdown for food) and is the thing scored; it is never a label.
 *
 * What the app shows, per measure (the mapping is written in evals/golden/prices/GUIDE.md):
 *   bed-double  stayEur x 2 at the stay tier closest to the quote's kind (tierForKind:
 *               private room -> private, budget hotel range or 2 to 3 star -> hotel2, anything
 *               else -> hotel3); the same at the default tier (home) is kept as `default`
 *   bed-dorm    stayEur for one adult at tier dorm
 *   food-day    foodBreakdown(dest, DEFAULT_PRICE_REQUEST, 1).total
 * A tier the town cannot price counts as missing, never as the fallback tier's figure.
 *
 * Per row: absolute percentage error against `typical`, and in range (the app value lies in
 * [low, high]; with no low or no high, or a point quote (low = high), the range is typical plus or minus 25% and the row is
 * flagged range_assumed). A row with no app figure is `missing`: reported, never scored as 0.
 *
 * Headline: the in-range share of measured beds (bed rows whose town had measured beds when it
 * was chosen, slice.bed_q), dev rows. Proposed gate from the audit: MdAPE 25% or less and
 * in-range 70% or more for measured beds. Not gated until the owner has checked 20 rows.
 * No model, no network.
 */
import { agreement, ownerRowsFrom } from '../lib/agreement.mjs';
import { buildGoldenResult } from '../lib/golden-results.mjs';
import { goldenDir, loadSurface, surfaceFields, validateSet } from '../lib/rows.mjs';
import { flatten } from '../../lib/results.mjs';
import { appValues, foodBasisOf, quoteMonths, readStays, readWire, tierForKind } from '../prices/app-values.mjs';

export const title = 'Price truth set: app bed and food prices against dated real quotes';
export const SURFACE = 'prices';
export const BAND = 0.25;
export const GATE = { mdape_max: 0.25, in_range_min: 0.7 };
const HEADLINE_KEY = 'in_range_measured_beds';
const HEADLINE_LABEL = 'Price truth set: share of measured-bed quotes where the app price is inside the quote range (higher is better)';

const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);
const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const isBed = (row) => row.input.measure !== 'food-day';
export const isMeasuredBed = (row) => isBed(row) && row.slice.bed_q === 'measured';

/** What the engine is asked for a row: { id, measure, tier? }. */
export const needOf = (row) => ({ id: row.input.place_id, measure: row.input.measure, ...(row.input.measure === 'bed-double' ? { tier: tierForKind(row.expect.basis) } : {}), ...(isBed(row) && quoteMonths(row.expect) ? { months: quoteMonths(row.expect) } : {}), ...(isBed(row) ? {} : { food: foodBasisOf(row.expect) }) });
export const keyOf = (row) => `${row.input.place_id}|${row.input.measure}`;

/**
 * The range a row is judged against: the quote's own, but never narrower than typical plus or
 * minus 25%. A missing end or a point quote (low = high) gets the band (`assumed`); a range
 * that is narrower than the band on either side is widened to it (`widened`), so a tight
 * range (two close medians) is not a harder test than a point.
 */
export function rangeOf(expect) {
  const t = expect.typical;
  const bandLow = t * (1 - BAND);
  const bandHigh = t * (1 + BAND);
  if (!(Number.isFinite(expect.low) && Number.isFinite(expect.high)) || expect.low === expect.high) return { low: bandLow, high: bandHigh, assumed: true, widened: false };
  const low = Math.min(expect.low, bandLow);
  const high = Math.max(expect.high, bandHigh);
  return { low, high, assumed: false, widened: low !== expect.low || high !== expect.high };
}

// A quote for a named test date or month is not a year's average; the app's default request is the year's average.
const SEASONAL = /test date|search dates|^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|^rolling, [a-z]+ 20/i;
export const seasonSpecific = (expect) => SEASONAL.test(String(expect.stay_dates || '').trim());

/** Score one row against the app's value v = { value, tier, quality, default, note }. */
export function scoreOne(row, v) {
  const e = row.expect;
  const { low, high, assumed, widened } = rangeOf(e);
  const flags = [];
  if (assumed) flags.push('range assumed');
  if (widened) flags.push('range widened');
  if (row.fx_approx === true) flags.push('currency approximate');
  if (row.derived === true) flags.push('food derived');
  if (seasonSpecific(e)) flags.push('season-specific quote');
  if (row.confidence === 'low') flags.push('low-confidence quote');
  const base = { row, flags, range: { low, high, assumed, widened } };
  if (!v || v.value == null) return { ...base, missing: true, app: null, ape: null, inRange: null, score: null, v };
  const ape = Math.abs(v.value - e.typical) / e.typical;
  const inRange = v.value >= low && v.value <= high;
  return { ...base, missing: false, app: v.value, ape, inRange, score: inRange ? 1 : 0, v };
}

/** The failure category of a row that is out of range, or missing. */
export function categoryOf(s) {
  const what = { 'bed-double': 'double', 'bed-dorm': 'dorm', 'food-day': 'food' }[s.row.input.measure];
  if (s.missing) return `app has no figure, ${what}`;
  const dir = s.app > s.range.high ? 'app above quote high' : 'app below quote low';
  return `${dir}, ${what} ${s.v.quality}`;
}

/** { n, scored, missing, mdape, in_range } over scored entries (missing ones are counted, never averaged). */
export function summarize(entries) {
  const scored = entries.filter((s) => !s.missing);
  return {
    n: entries.length,
    scored: scored.length,
    missing: entries.length - scored.length,
    mdape: r4(median(scored.map((s) => s.ape))),
    in_range: scored.length ? r4(scored.filter((s) => s.inRange).length / scored.length) : null,
  };
}

const groupBy = (entries, f) => {
  const by = {};
  for (const s of entries) { const k = f(s); if (k == null) continue; (by[k] ||= []).push(s); }
  return Object.fromEntries(Object.entries(by).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, summarize(v)]));
};

/** Every table of the report, over one list of entries. */
export function tables(entries) {
  const beds = entries.filter((s) => isBed(s.row));
  return {
    overall: summarize(entries),
    measured_beds: summarize(entries.filter((s) => isMeasuredBed(s.row))),
    modelled_beds: summarize(beds.filter((s) => s.row.slice.bed_q === 'modelled')),
    by_measure: groupBy(entries, (s) => s.row.input.measure),
    by_tier: groupBy(entries, (s) => s.row.slice.tier),
    by_bed_q: groupBy(beds, (s) => s.row.slice.bed_q),
    by_class: groupBy(entries, (s) => s.row.slice.class),
  };
}

export function gateCheck(measured) {
  if (!measured.scored) return { ...GATE, measured_beds: measured, would_pass: null };
  return { ...GATE, measured_beds: measured, would_pass: measured.mdape <= GATE.mdape_max && measured.in_range >= GATE.in_range_min };
}

const eur = (x) => (x == null ? 'n/a' : `EUR ${Math.round(x * 100) / 100}`);

/** The failure of an out-of-range or missing row, for the errors file. */
function failureOf(s) {
  const e = s.row.expect;
  if (s.missing) return { category: categoryOf(s), got: { app: null, note: s.v?.note ?? null }, why: `the app shows no figure (${s.v?.note || 'no price'}); quote ${eur(e.typical)} (${eur(s.range.low)} to ${eur(s.range.high)})` };
  return {
    category: categoryOf(s),
    got: { app: s.app, tier: s.v.tier, quality: s.v.quality, ...(s.v.default != null ? { default_tier_home: s.v.default } : {}) },
    why: `app ${eur(s.app)} vs quote typical ${eur(e.typical)} (range ${eur(s.range.low)} to ${eur(s.range.high)}), error ${Math.round(s.ape * 100)}%${s.flags.length ? `; ${s.flags.join(', ')}` : ''}`,
  };
}

/** Score every dev and held-out row. `values` is the Map from appValues(). */
export function scoreRows({ dir = goldenDir(), values }) {
  const s = loadSurface(SURFACE, dir);
  const check = validateSet(s.set, { surface: SURFACE, heldout: s.heldout, dir });
  if (check.errors.length) throw new Error(`the prices set is not valid: ${check.errors.slice(0, 3).join('; ')}`);
  const one = (row) => scoreOne(row, values.get(keyOf(row)));
  return { dev: s.set.rows.map(one), heldout: s.heldout.rows.map(one) };
}

const topMisses = (entries, n = 10) => entries.filter((s) => !s.missing).sort((a, b) => b.ape - a.ape).slice(0, n).map((s) => ({
  id: s.row.id, place: s.row.input.name, measure: s.row.input.measure, split: s.row.split, app: s.app, quote: { low: s.row.expect.low, typical: s.row.expect.typical, high: s.row.expect.high },
  error: r4(s.ape), in_range: s.inRange, app_tier: s.v.tier, quality: s.v.quality, source_url: s.row.source_url, quote_date: s.row.expect.quote_date, stay_dates: s.row.expect.stay_dates, flags: s.flags,
}));

/**
 * opts: { dir, wire, destinations, values }. `values` (a Map from appValues) lets a test
 * score a stub; otherwise the wire is read from CARTA_PUBLIC (read only) and priced.
 */
export async function run(opts = {}) {
  const dir = opts.dir ?? goldenDir();
  const s = loadSurface(SURFACE, dir);
  const all = [...s.set.rows, ...s.heldout.rows];
  let { values, wire } = opts;
  let stays = null;
  if (!values) {
    const w = opts.destinations ? { destinations: opts.destinations, wire: opts.wire ?? null } : readWire();
    wire = w.wire;
    // Without `destinations` handed in, the beds come with the stays wire, as on the screen (D10).
    stays = opts.stays ?? (opts.destinations ? null : readStays());
    values = await appValues(w.destinations, all.map(needOf), stays);
  }
  const sc = scoreRows({ dir, values });
  const scoredOnly = (list) => list.filter((x) => !x.missing);
  // Worst misses first, so the 50 the frame keeps are the largest; missing rows last.
  const byBadness = (a, b) => (b.ape ?? -1) - (a.ape ?? -1);
  const failing = (list) => list.filter((x) => x.missing || !x.inRange).sort(byBadness);
  const { drafts, owners } = ownerRowsFrom(all);
  const result = buildGoldenResult({
    surface: SURFACE, dir, eval: 'golden-prices', title, kind: 'data',
    score: { key: HEADLINE_KEY, label: HEADLINE_LABEL, higher_is_better: true },
    devScored: scoredOnly(sc.dev).map((x) => ({ row: x.row, score: x.score, failure: x.inRange ? null : failureOf(x) })),
    heldoutScored: scoredOnly(sc.heldout).map((x) => ({ row: x.row, score: x.score, failure: x.inRange ? null : failureOf(x) })),
    agreement: agreement(drafts, owners, { fields: surfaceFields(SURFACE, dir).fields }),
  });
  // Missing rows are reported as failures too (never scored as 0), after the scored misses.
  const g = result.golden;
  const worst = failing([...sc.dev, ...sc.heldout]).slice(0, 50);
  g.failures = worst.map((x) => ({ id: x.row.id, split: x.row.split, category: failureOf(x).category, input: x.row.input, expected: x.row.expect, got: failureOf(x).got, why: failureOf(x).why }));

  const devT = tables(sc.dev);
  const heldT = tables(sc.heldout);
  const gate = gateCheck(devT.measured_beds);
  // The older way of scoring, next to the new one: every quote against the year's average.
  const annualOf = (list) => summarize(list.filter((x) => isMeasuredBed(x.row)).map((x) => scoreOne(x.row, x.v ? { ...x.v, value: x.v.annual ?? x.v.value } : x.v)));
  const foodShown = (list) => summarize(list.filter((x) => !isBed(x.row)).map((x) => scoreOne(x.row, x.v ? { ...x.v, value: x.v.as_shown ?? x.v.value } : x.v)));
  const headline = devT.measured_beds.in_range;
  const heldHeadline = heldT.measured_beds.in_range;
  g.score.value = headline;
  g.heldout_score = heldHeadline;
  result.headline.value = headline;
  result.status = headline == null ? 'skipped' : 'pass';
  const defaultTier = [...sc.dev, ...sc.heldout].filter((x) => x.row.input.measure === 'bed-double' && x.v?.default != null);
  g.prices = {
    wire: wire ?? null,
    request: 'DEFAULT_PRICE_REQUEST: 2 adults, the year\'s average, 7 nights, Easygoing lifestyle',
    dev: devT,
    heldout: heldT,
    beds_source: stays ? 'app_data block plus the stays wire (months)' : 'app_data block only',
    // The older way for food: the whole food and drink day against a quote for meals alone.
    food_whole_day: { dev: foodShown(sc.dev), heldout: foodShown(sc.heldout) },
    measured_beds_year_average: { dev: annualOf(sc.dev), heldout: annualOf(sc.heldout) },
    proposed_gate: gate,
    gated: false,
    assumed_ranges: [...sc.dev, ...sc.heldout].filter((x) => x.range.assumed).length,
    widened_ranges: [...sc.dev, ...sc.heldout].filter((x) => x.range.widened).length,
    // "Measured" beds split by whether the town's dorm, private and hotel prices are its own block or shared with another town.
    measured_beds_own_block: summarize(sc.dev.filter((x) => isMeasuredBed(x.row) && x.v && !(x.v.twins?.length))),
    measured_beds_shared_block: summarize(sc.dev.filter((x) => isMeasuredBed(x.row) && x.v?.twins?.length)),
    measured_bed_rows_shared: (() => { const m = [...sc.dev, ...sc.heldout].filter((x) => isMeasuredBed(x.row) && x.v); return { n: m.length, shared: m.filter((x) => x.v.twins?.length).length }; })(),
    miss_flags: Object.fromEntries(['range assumed', 'currency approximate', 'season-specific quote', 'low-confidence quote', 'food derived', 'range widened'].map((f) => [f, [...sc.dev, ...sc.heldout].filter((x) => !x.missing && !x.inRange && x.flags.includes(f)).length])),
    misses: [...sc.dev, ...sc.heldout].filter((x) => !x.missing && !x.inRange).length,
    missing_rows: [...sc.dev, ...sc.heldout].filter((x) => x.missing).map((x) => ({ id: x.row.id, note: x.v?.note ?? 'no figure' })),
    bed_q_changed: [...sc.dev, ...sc.heldout].filter((x) => !x.missing && isBed(x.row) && x.v.quality !== x.row.slice.bed_q).length,
    default_tier_double: { n: defaultTier.length, in_range: r4(defaultTier.filter((x) => { const r = x.range; return x.v.default >= r.low && x.v.default <= r.high; }).length / (defaultTier.length || 1)) },
    // The engine repaired these beds (the wire value was outside the bound): raw value, bound, and what the traveller sees.
    repaired_beds: [...sc.dev, ...sc.heldout].filter((x) => !x.missing && x.v?.repaired).map((x) => ({ id: x.row.id, place: x.row.input.name, measure: x.row.input.measure, tier: x.v.tier, raw: x.v.raw, bound: x.v.bound, app: x.app, in_range: x.inRange })),
    // Towns whose whole bed block in the wire is the same as another town's.
    twin_blocks: [...new Map([...sc.dev, ...sc.heldout].filter((x) => x.v?.twins?.length).map((x) => [x.row.input.place_id, { place_id: x.row.input.place_id, place: x.row.input.name, twins: x.v.twins.slice(0, 5), n_twins: x.v.twins.length }])).values()],
    derived_rows: [...sc.dev, ...sc.heldout].filter((x) => x.row.derived === true).map((x) => ({ id: x.row.id, basis: x.row.expect.basis, in_range: x.missing ? null : x.inRange })),
    largest_misses: topMisses([...sc.dev, ...sc.heldout]),
  };
  const t = devT;
  result.metrics = flatten({
    score: headline, n: g.n, verified_share: g.verified_share, real_share: g.real_share, heldout_score: heldHeadline,
    worst_slice_score: g.worst_slice?.score ?? null, provenance: g.provenance, relevance: g.relevance, labels: g.labels,
    mdape: t.overall.mdape, in_range: t.overall.in_range, missing: t.overall.missing,
    measured_beds: t.measured_beds, modelled_beds: t.modelled_beds,
    mdape_by_measure: Object.fromEntries(Object.entries(t.by_measure).map(([k, v]) => [k, v.mdape])),
    in_range_by_measure: Object.fromEntries(Object.entries(t.by_measure).map(([k, v]) => [k, v.in_range])),
    mdape_by_tier: Object.fromEntries(Object.entries(t.by_tier).map(([k, v]) => [k, v.mdape])),
    in_range_by_tier: Object.fromEntries(Object.entries(t.by_tier).map(([k, v]) => [k, v.in_range])),
  });
  result.cases = devT.overall.scored ? { n: devT.overall.scored, passed: sc.dev.filter((x) => x.inRange).length } : null;
  if (wire) result.inputs = { ...result.inputs, wire_asof: wire.asof, wire_generated_at: wire.generated_at, wire_schema_version: wire.schema_version };
  result.notes = [
    `headline: in-range share of measured beds on dev rows; the other rows (modelled beds, food) are in golden.prices and the metrics`,
    `app values read with the app's own price functions from the wire (asof ${wire?.asof ?? 'unknown'}, generated ${wire?.generated_at ?? 'unknown'}) at the default request; the quote's season may differ`,
    `proposed gate (audit): MdAPE <= ${GATE.mdape_max * 100}% and in-range >= ${GATE.in_range_min * 100}% for measured beds; would pass: ${gate.would_pass}; not gated until the owner has checked 20 rows`,
    `${devT.overall.missing + heldT.overall.missing} rows have no app figure: reported as missing, not scored`,
    `real share is ${g.real_share}: every row is a dated outside quote; most Budget Your Trip quotes are search snippets (confidence low)`,
  ];
  return result;
}

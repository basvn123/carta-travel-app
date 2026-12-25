/*
 * Adapter: the ranking set (golden-labels program, wave 4).
 *
 * Each row grades one place for one persona (0 to 3, from outside sources). The app's For you
 * order is recomputed live: sortForYou from continent-app/src/lib/match.js over the wire's
 * destinations, with the same filter as scripts/persona_check_v5.mjs (not a gateway, has a
 * rating score), and scored against the grades. The grades are the label; the app's order and
 * its match percent are what is scored.
 *
 *  - nDCG@10 per persona: gain 2^grade - 1, discount log2(rank + 1), ideal order from ALL graded
 *    places of that persona. A place in the app's top 10 with no grade is "unjudged". Two numbers:
 *      strict     unjudged places count as grade 0 (the headline)
 *      condensed  unjudged places are skipped: the first 10 judged places of the full order
 *    A big gap between the two means the app's order has drifted from the graded places.
 *  - P@10 at grade 2 or more: the share of the top 10 graded 2 or 3 (unjudged count as not good).
 *  - Calibration of the match percent (fit().pct): for every graded place of the app's top 20, the percent against
 *    whether it is a good fit (grade 2 or more), by bucket; ECE is the n-weighted mean gap.
 *    The audit's rule: ECE over 0.1 means the percent should be renamed or re-bucketed.
 *
 * Headline: mean strict nDCG@10 over the dev personas. Proposed gate (audit): 0.6, not gated
 * until the owner has checked 4 personas. No model, no network.
 */
import { agreement, ownerRowsFrom } from '../lib/agreement.mjs';
import { buildGoldenResult } from '../lib/golden-results.mjs';
import { goldenDir, loadSurface, surfaceFields, validateSet } from '../lib/rows.mjs';
import { flatten } from '../../lib/results.mjs';
import { withFlags } from '../../../../src/lib/flags.js';
import { fit, sortForYou } from '../../../../src/lib/match.js';
import { readWire } from '../prices/app-values.mjs';

export const title = 'Ranking set: the app\'s For you order and match percent against graded places for 12 personas';
export const SURFACE = 'ranking';
export const K = 10;
export const GATE = { mean_ndcg_min: 0.6 };
export const ECE_RULE = 0.1;
export const BUCKETS = [
  { key: '0-49', lo: 0, hi: 49 },
  { key: '50-69', lo: 50, hi: 69 },
  { key: '70-84', lo: 70, hi: 84 },
  { key: '85-100', lo: 85, hi: 100 },
];
const HEADLINE_KEY = 'mean_ndcg_at_10';
const HEADLINE_LABEL = 'Ranking set: mean nDCG@10 of the app\'s For you order over the dev personas, unjudged places as 0 (higher is better)';

const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);
const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

/* ---- nDCG ---- */

export const gain = (g) => 2 ** g - 1;

/** DCG of a list of grades in rank order; null counts as 0. Only the first k places count. */
export function dcg(grades, k = K) {
  return grades.slice(0, k).reduce((s, g, i) => s + gain(g ?? 0) / Math.log2(i + 2), 0);
}

/** The best possible DCG@k from every graded place of a persona. */
export const idcg = (allGrades, k = K) => dcg([...allGrades].sort((a, b) => b - a), k);

/** nDCG@k of a list of grades in rank order against the grades available; null when nothing is gradable above 0. */
export function ndcg(listGrades, allGrades, k = K) {
  const ideal = idcg(allGrades, k);
  return ideal > 0 ? dcg(listGrades, k) / ideal : null;
}

/**
 * Score one persona. `ranked` is the app's full order (ids), `grades` a Map id -> grade.
 * Returns the strict and condensed nDCG@k, P@k at grade 2, and the top k with their grades.
 */
export function scorePersona(ranked, grades, k = K) {
  const all = [...grades.values()];
  const top = ranked.slice(0, k).map((id) => ({ id, grade: grades.has(id) ? grades.get(id) : null }));
  const judged = ranked.filter((id) => grades.has(id)).slice(0, k).map((id) => grades.get(id));
  return {
    ndcg: ndcg(top.map((t) => t.grade), all, k),
    ndcg_condensed: ndcg(judged, all, k),
    p_at_k: top.filter((t) => t.grade != null && t.grade >= 2).length / k,
    unjudged: top.filter((t) => t.grade == null).map((t) => t.id),
    top,
    ideal: idcg(all, k),
  };
}

/* ---- calibration ---- */

export const bucketOf = (pct) => BUCKETS.find((b) => pct >= b.lo && pct <= b.hi) ?? null;

/**
 * Reliability table from points [{ pct, grade }]: per bucket n, mean pct, observed share of
 * grade 2 or more, the gap (observed minus mean pct) and ECE, the n-weighted mean of |gap|.
 */
export function reliability(points) {
  const rows = BUCKETS.map((b) => {
    const ps = points.filter((p) => bucketOf(p.pct)?.key === b.key);
    const meanPct = mean(ps.map((p) => p.pct));
    const observed = ps.length ? ps.filter((p) => p.grade >= 2).length / ps.length : null;
    return { bucket: b.key, n: ps.length, mean_pct: r4(meanPct), observed: r4(observed), gap: ps.length ? r4(observed - meanPct / 100) : null };
  });
  const n = rows.reduce((s, r) => s + r.n, 0);
  const ece = n ? rows.reduce((s, r) => s + (r.n ? r.n * Math.abs(r.gap) : 0), 0) / n : null;
  return { n, ece: r4(ece), rows };
}

/* ---- the app's order ---- */

/** The Explore list: every rated destination that is not a gateway (scripts/persona_check_v5.mjs). */
export const explorable = (destinations) => Object.entries(destinations).filter(([, d]) => !d.gateway_of && d.rating?.score != null).map(([id, d]) => ({ id, ...d }));

/** Personas from the rows: { id, month, taste, kind, split, grades: Map, rows }. */
export function personasOf(rows) {
  const by = new Map();
  for (const r of rows) {
    const p = r.input.persona;
    if (!by.has(p)) by.set(p, { id: p, month: r.input.month, taste: r.input.taste, kind: r.slice.kind, split: r.split, grades: new Map(), rows: [] });
    const x = by.get(p);
    x.grades.set(r.input.place_id, r.expect.grade);
    x.rows.push(r);
  }
  return [...by.values()];
}

/**
 * Everything the run needs, from the rows and the destinations: per persona the order, the
 * scores and the calibration points. `destinations` is the wire's destinations object.
 * `e6` runs one path of the ranking engine ('old' or 'new'); without it config/flags.json
 * decides. It picks the order that is scored, never how it is scored.
 */
export function scoreAll(rows, destinations, { e6 = null } = {}) {
  return e6 ? withFlags({ E6: e6 }, () => scoreRows(rows, destinations)) : scoreRows(rows, destinations);
}

function scoreRows(rows, destinations) {
  const list = explorable(destinations);
  const personas = personasOf(rows);
  return personas.map((p) => {
    const ranked = sortForYou(list, p.taste, p.month).map((d) => d.id);
    const s = scorePersona(ranked, p.grades);
    const info = (id) => { const d = destinations[id]; return { city: d?.city ?? id, country: d?.country ?? null, cls: d?.place?.class ?? null }; };
    const top = s.top.map((t, i) => ({ rank: i + 1, ...t, ...info(t.id), pct: fit(p.taste, destinations[t.id]?.taste, p.month, { place: destinations[t.id] })?.pct ?? null }));
    const points = p.rows.map((r) => {
      const d = destinations[r.input.place_id];
      const f = d ? fit(p.taste, d.taste, p.month, { place: d }) : null;
      return { id: r.input.place_id, city: r.input.city, grade: r.expect.grade, from: r.slice.from, low: r.confidence === 'low', pct: f?.pct ?? null, split: p.split };
    });
    // Graded places the app ranks high that the grades call good, and are not in its top k: what the order misses.
    const topIds = new Set(s.top.map((t) => t.id));
    const rankOf = new Map(ranked.map((id, i) => [id, i + 1]));
    const missed = p.rows.filter((r) => r.expect.grade === 3 && !topIds.has(r.input.place_id)).map((r) => ({ id: r.input.place_id, city: r.input.city, rank: rankOf.get(r.input.place_id) ?? null, from: r.slice.from }));
    // The same order against the best order of the app's own top 20 only: how good the order is among what the app lists, apart from the guide places it never lists.
    const poolGrades = p.rows.filter((r) => r.slice.from === 'pool').map((r) => r.expect.grade);
    return { persona: p, ...s, ndcg_pool_ideal: ndcg(s.top.map((t) => t.grade), poolGrades), top, points, missed, n_ranked: ranked.length };
  });
}

/* ---- failures ---- */

const GRADE_WORD = ['0, wrong for this persona', '1, a weak fit'];

/** Categories of what drags a persona's nDCG down. */
export function categoryOf(f) {
  if (f.kind === 'missed') return 'grade-3 place not in the top 10';
  if (f.kind === 'unjudged') return f.cls === 'metro' ? 'unjudged top-10 place, metro or airport entry' : 'unjudged top-10 place';
  return `${f.grade === 0 ? 'grade 0' : 'grade 1'} place in the top 10${f.cls === 'metro' ? ', metro or airport entry' : ''}`;
}

/** The places that drag one persona's nDCG down, worst first (lost gain at that rank). */
export function dragsOf(r) {
  const out = [];
  const best = Math.max(...r.persona.grades.values());
  for (const t of r.top) {
    const disc = 1 / Math.log2(t.rank + 1);
    if (t.grade == null) out.push({ kind: 'unjudged', persona: r.persona.id, rank: t.rank, id: t.id, city: t.city, country: t.country, cls: t.cls, pct: t.pct, grade: null, loss: gain(best) * disc });
    else if (t.grade <= 1) out.push({ kind: 'weak', persona: r.persona.id, rank: t.rank, id: t.id, city: t.city, country: t.country, cls: t.cls, pct: t.pct, grade: t.grade, loss: (gain(best) - gain(t.grade)) * disc });
  }
  for (const m of r.missed) out.push({ kind: 'missed', persona: r.persona.id, rank: m.rank, id: m.id, city: m.city, from: m.from, cls: null, pct: null, grade: 3, loss: gain(3) / Math.log2(K + 1) });
  return out.sort((a, b) => b.loss - a.loss);
}

const whyOf = (f) => {
  if (f.kind === 'missed') return `${f.city} is graded 3 for ${f.persona} (${f.from === 'outside' ? 'a guide names it' : 'in the app\'s own top 20'}) but the app ranks it ${f.rank ?? 'unranked'}`;
  if (f.kind === 'unjudged') return `${f.city} is the app's number ${f.rank} for ${f.persona} (match ${f.pct ?? 'n/a'}%) and has no grade`;
  return `${f.city} is the app's number ${f.rank} for ${f.persona} (match ${f.pct ?? 'n/a'}%) but graded ${GRADE_WORD[f.grade]}`;
};

export const failureOf = (f) => ({ category: categoryOf(f), got: { rank: f.rank, pct: f.pct }, why: whyOf(f), input: { persona: f.persona, place_id: f.id, city: f.city }, expected: { grade: f.grade } });

/* ---- tables ---- */

export function personaTable(results) {
  return results.map((r) => ({
    persona: r.persona.id, kind: r.persona.kind, split: r.persona.split, graded: r.persona.grades.size,
    ndcg: r4(r.ndcg), ndcg_condensed: r4(r.ndcg_condensed), ndcg_pool_ideal: r4(r.ndcg_pool_ideal), p_at_10: r4(r.p_at_k), unjudged: r.unjudged.length,
    top_grades: r.top.map((t) => (t.grade == null ? '-' : String(t.grade))).join(''),
  }));
}

const meanOf = (rows, key) => r4(mean(rows.map((x) => x[key]).filter((v) => v != null)));

export function summaryOf(rows) {
  return { personas: rows.length, ndcg: meanOf(rows, 'ndcg'), ndcg_condensed: meanOf(rows, 'ndcg_condensed'), ndcg_pool_ideal: meanOf(rows, 'ndcg_pool_ideal'), p_at_10: meanOf(rows, 'p_at_10'), unjudged: rows.reduce((s, x) => s + x.unjudged, 0) };
}

/** Of the places in the apps's top 10 over these personas: by class, how many, how many unjudged, the mean grade of the judged ones. */
export function classTable(results) {
  const by = {};
  for (const r of results) {
    for (const t of r.top) {
      const c = t.cls ?? 'unknown';
      const x = (by[c] ||= { n: 0, unjudged: 0, grades: [] });
      x.n += 1;
      if (t.grade == null) x.unjudged += 1; else x.grades.push(t.grade);
    }
  }
  return Object.fromEntries(Object.entries(by).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, { n: x.n, unjudged: x.unjudged, mean_grade: r4(mean(x.grades)), good_share: x.grades.length ? r4(x.grades.filter((g) => g >= 2).length / x.grades.length) : null }]));
}

/* ---- the run ---- */

/**
 * opts: { dir, destinations, wire, e6 }; CARTA_E6 (old or new) picks the engine path of one run. A test passes `destinations` (a stub); otherwise the wire is
 * read from CARTA_PUBLIC (read only).
 */
export async function run(opts = {}) {
  const dir = opts.dir ?? goldenDir();
  const s = loadSurface(SURFACE, dir);
  const check = validateSet(s.set, { surface: SURFACE, heldout: s.heldout, dir });
  if (check.errors.length) throw new Error(`the ranking set is not valid: ${check.errors.slice(0, 3).join('; ')}`);
  const w = opts.destinations ? { destinations: opts.destinations, wire: opts.wire ?? null } : readWire();
  const rows = [...s.set.rows, ...s.heldout.rows];
  const results = scoreAll(rows, w.destinations, { e6: opts.e6 ?? process.env.CARTA_E6 ?? null });
  const dev = results.filter((r) => r.persona.split === 'dev');
  const held = results.filter((r) => r.persona.split === 'heldout');
  const asScored = (list) => list.filter((r) => r.ndcg != null).map((r) => ({ row: { id: `persona-${r.persona.id}`, split: r.persona.split, slice: { persona: r.persona.id, kind: r.persona.kind } }, score: r.ndcg }));

  const { drafts, owners } = ownerRowsFrom(rows);
  const result = buildGoldenResult({
    surface: SURFACE, dir, eval: 'golden-ranking', title, kind: 'retrieval',
    score: { key: HEADLINE_KEY, label: HEADLINE_LABEL, higher_is_better: true },
    devScored: asScored(dev), heldoutScored: asScored(held),
    agreement: agreement(drafts, owners, { fields: surfaceFields(SURFACE, dir).fields }),
  });
  const g = result.golden;

  const table = personaTable(results);
  const devT = summaryOf(table.filter((x) => x.split === 'dev'));
  const heldT = summaryOf(table.filter((x) => x.split === 'heldout'));
  const drags = results.flatMap((r) => dragsOf(r).map((d) => ({ ...d, split: r.persona.split }))).sort((a, b) => b.loss - a.loss);
  g.failures = drags.slice(0, 50).map((d) => ({ id: `rank-${d.persona}-${d.id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, split: d.split, ...failureOf(d) }));

  const pointsAll = results.flatMap((r) => r.points).filter((p) => p.pct != null);
  const noPct = results.flatMap((r) => r.points).filter((p) => p.pct == null);
  // The headline table is the app's own top 20 (pool places). The outside picks are chosen by a guide because they are good, which lifts the observed share in the low buckets by construction; they are reported apart.
  const poolPoints = pointsAll.filter((p) => p.from === 'pool');
  const rel = reliability(poolPoints);
  const calibration = {
    pool_places: rel,
    all_graded: reliability(pointsAll),
    dev_personas: reliability(poolPoints.filter((p) => p.split === 'dev')),
    heldout_personas: reliability(poolPoints.filter((p) => p.split === 'heldout')),
    outside_places: reliability(pointsAll.filter((p) => p.from === 'outside')),
    normal_confidence: reliability(poolPoints.filter((p) => !p.low)),
    without_percent: noPct.map((p) => ({ id: p.id, city: p.city })),
    rule: ECE_RULE,
    over_rule: rel.ece != null && rel.ece > ECE_RULE,
  };
  const headline = g.score.value;
  result.headline.value = headline;
  result.status = headline == null ? 'skipped' : 'pass';
  g.ranking = {
    wire: w.wire ?? null,
    k: K,
    proposed_gate: { ...GATE, mean_ndcg: headline, would_pass: headline == null ? null : headline >= GATE.mean_ndcg_min },
    gated: false,
    dev: devT,
    heldout: heldT,
    personas: table,
    class_table_dev: classTable(dev),
    calibration,
    drags: drags.slice(0, 60),
    top10: results.map((r) => ({ persona: r.persona.id, split: r.persona.split, top: r.top })),
    missed: results.map((r) => ({ persona: r.persona.id, split: r.persona.split, missed: r.missed })),
  };
  result.metrics = flatten({
    score: headline, n: g.n, verified_share: g.verified_share, real_share: g.real_share, heldout_score: g.heldout_score,
    worst_slice_score: g.worst_slice?.score ?? null, provenance: g.provenance, relevance: g.relevance, labels: g.labels,
    ndcg_strict_dev: devT.ndcg, ndcg_condensed_dev: devT.ndcg_condensed, ndcg_pool_ideal_dev: devT.ndcg_pool_ideal, p_at_10_dev: devT.p_at_10, unjudged_dev: devT.unjudged,
    ndcg_strict_heldout: heldT.ndcg, ndcg_condensed_heldout: heldT.ndcg_condensed, p_at_10_heldout: heldT.p_at_10, unjudged_heldout: heldT.unjudged,
    ndcg_by_persona: Object.fromEntries(table.map((x) => [x.persona, x.ndcg])),
    unjudged_by_persona: Object.fromEntries(table.map((x) => [x.persona, x.unjudged])),
    ece: rel.ece, ece_dev_personas: calibration.dev_personas.ece, ece_all_graded: calibration.all_graded.ece, ece_normal_confidence: calibration.normal_confidence.ece, calibration_n: rel.n,
    reliability_n: Object.fromEntries(rel.rows.map((x) => [x.bucket, x.n])),
    reliability_mean_pct: Object.fromEntries(rel.rows.map((x) => [x.bucket, x.mean_pct])),
    reliability_observed: Object.fromEntries(rel.rows.map((x) => [x.bucket, x.observed])),
    reliability_gap: Object.fromEntries(rel.rows.map((x) => [x.bucket, x.gap])),
  });
  result.cases = dev.length ? { n: dev.length, passed: dev.filter((r) => r.ndcg >= GATE.mean_ndcg_min).length } : null;
  if (w.wire) result.inputs = { ...result.inputs, wire_asof: w.wire.asof, wire_generated_at: w.wire.generated_at, wire_schema_version: w.wire.schema_version };
  result.notes = [
    `headline: mean nDCG@${K} over ${dev.length} dev personas, unjudged top-10 places counted as grade 0; the condensed mean (unjudged skipped) is ${devT.ndcg_condensed}`,
    `${devT.unjudged} of ${dev.length * K} dev top-10 places have no grade (unjudged); ${heldT.unjudged} of ${held.length * K} held-out`,
    `proposed gate (audit): mean nDCG@${K} ${GATE.mean_ndcg_min}; would pass: ${headline == null ? 'n/a' : headline >= GATE.mean_ndcg_min}; not gated until the owner has checked 4 personas`,
    `calibration: ECE ${rel.ece} over ${rel.n} graded places of the app's top 20 (all ${calibration.all_graded.n} graded places: ${calibration.all_graded.ece}; rule: over ${ECE_RULE} means rename or re-bucket the percent)`,
    `most grades are drafts: ${g.labels.draft} of ${g.n.rows} rows; ${g.n.rows ? [...s.set.rows, ...s.heldout.rows].filter((x) => x.confidence === 'low').length : 0} are confidence low`,
  ];
  return result;
}

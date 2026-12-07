/*
 * Adapter: the ratings pairs set (golden-labels program, wave 4).
 *
 * Each row is a pair (winner, loser) with an outside source for which place is the more appealing.
 * The app's rating is read from the wire (rating.score) and is the thing scored; the order is the
 * label. A pair is right when the winner's score is STRICTLY above the loser's: a tie fails, as in
 * tests/golden_ratings.json and tests/test_golden_ratings.py. A gateway airport (no rating of its
 * own, gateway_of) is rated as its city, as that test does. A pair whose place has no score is
 * `missing`: reported, never scored as a failure or a pass.
 *
 * Headline: pairwise accuracy on the dev rows. Proposed gate: 95%, as the old test; not gated.
 * The older 200 unsourced pairs (tests/golden_ratings.json) are scored with the same rule and shown
 * next to it, clearly as the old unsourced set: they are not golden rows.
 * No model, no network.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { agreement, ownerRowsFrom } from '../lib/agreement.mjs';
import { buildGoldenResult } from '../lib/golden-results.mjs';
import { goldenDir, loadSurface, surfaceFields, validateSet } from '../lib/rows.mjs';
import { REPO, flatten } from '../../lib/results.mjs';
import { readWire } from '../prices/app-values.mjs';

export const title = 'Ratings pairs: does the place rating keep the order of sourced pairs';
export const SURFACE = 'ratings';
export const GATE = { accuracy_min: 0.95 };
export const OLD_PAIRS = join(REPO, 'tests', 'golden_ratings.json');
const HEADLINE_KEY = 'pair_accuracy';
const HEADLINE_LABEL = 'Ratings pairs: share of sourced pairs where the winner scores strictly above the loser (higher is better)';

const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);

/** The rated destination of an id: a gateway airport is rated as its city. */
export function ratedOf(destinations, id) {
  const d = destinations[id];
  if (d && d.rating == null && d.gateway_of) return destinations[d.gateway_of] ?? null;
  return d ?? null;
}

/** Score one pair: { ok, outcome, w, l } where outcome is right, tie, reversed or missing. */
export function scorePair(destinations, winner, loser) {
  const w = ratedOf(destinations, winner)?.rating?.score;
  const l = ratedOf(destinations, loser)?.rating?.score;
  if (typeof w !== 'number' || typeof l !== 'number') return { ok: null, outcome: 'missing', w: w ?? null, l: l ?? null };
  if (w > l) return { ok: true, outcome: 'right', w, l };
  return { ok: false, outcome: w === l ? 'tie' : 'reversed', w, l };
}

const CATEGORY = { tie: 'tie: the winner and the loser have the same score', reversed: 'reversed: the loser scores above the winner' };

/** { n, scored, missing, right, accuracy, ties } over scored entries { outcome }. */
export function summarize(entries) {
  const scored = entries.filter((e) => e.outcome !== 'missing');
  return {
    n: entries.length, scored: scored.length, missing: entries.length - scored.length,
    right: scored.filter((e) => e.ok).length,
    ties: scored.filter((e) => e.outcome === 'tie').length,
    accuracy: scored.length ? r4(scored.filter((e) => e.ok).length / scored.length) : null,
  };
}

const groupBy = (entries, f) => {
  const by = {};
  for (const e of entries) { const k = f(e); if (k == null) continue; (by[k] ||= []).push(e); }
  return Object.fromEntries(Object.entries(by).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, summarize(v)]));
};

export function tables(entries) {
  return {
    overall: summarize(entries),
    by_kind: groupBy(entries, (e) => e.row.slice.kind),
    by_confidence: groupBy(entries, (e) => e.row.confidence ?? 'normal'),
    by_relevance: groupBy(entries, (e) => e.row.relevance),
    by_country: groupBy(entries, (e) => e.row.slice.country),
  };
}

/** The old unsourced pairs, scored with the same rule. */
export function scoreOld(destinations, path = OLD_PAIRS) {
  const pairs = JSON.parse(readFileSync(path, 'utf8')).pairs;
  const entries = pairs.map((p) => ({ pair: p, ...scorePair(destinations, p.winner, p.loser) }));
  return { entries, ...summarize(entries), failing: entries.filter((e) => e.outcome === 'tie' || e.outcome === 'reversed').map((e) => ({ winner: e.pair.winner, loser: e.pair.loser, note: e.pair.note ?? null, outcome: e.outcome, w: e.w, l: e.l })) };
}

const failureOf = (e) => ({
  category: CATEGORY[e.outcome],
  got: { winner_score: e.w, loser_score: e.l },
  why: `${e.row.input.winner_name ?? e.row.input.winner} scores ${e.w}, ${e.row.input.loser_name ?? e.row.input.loser} scores ${e.l}; the source says the first is the more appealing (${e.row.confidence === 'low' ? 'low confidence' : 'normal confidence'})`,
});

/** Score every dev and held-out row against the destinations. */
export function scoreRows(rows, destinations) {
  return rows.map((row) => ({ row, ...scorePair(destinations, row.input.winner, row.input.loser) }));
}

/**
 * opts: { dir, destinations, wire, oldPairs }. A test passes `destinations` (a stub) and `oldPairs`;
 * otherwise the wire is read from CARTA_PUBLIC (read only).
 */
export async function run(opts = {}) {
  const dir = opts.dir ?? goldenDir();
  const s = loadSurface(SURFACE, dir);
  const check = validateSet(s.set, { surface: SURFACE, heldout: s.heldout, dir });
  if (check.errors.length) throw new Error(`the ratings set is not valid: ${check.errors.slice(0, 3).join('; ')}`);
  const w = opts.destinations ? { destinations: opts.destinations, wire: opts.wire ?? null } : readWire();
  const dev = scoreRows(s.set.rows, w.destinations);
  const held = scoreRows(s.heldout.rows, w.destinations);
  const scored = (list) => list.filter((e) => e.outcome !== 'missing').map((e) => ({ row: e.row, score: e.ok ? 1 : 0, failure: e.ok ? null : failureOf(e) }));
  const all = [...s.set.rows, ...s.heldout.rows];
  const { drafts, owners } = ownerRowsFrom(all);
  const result = buildGoldenResult({
    surface: SURFACE, dir, eval: 'golden-ratings', title, kind: 'classification',
    score: { key: HEADLINE_KEY, label: HEADLINE_LABEL, higher_is_better: true },
    devScored: scored(dev), heldoutScored: scored(held),
    agreement: agreement(drafts, owners, { fields: surfaceFields(SURFACE, dir).fields }),
  });
  const g = result.golden;
  const devT = tables(dev);
  const heldT = tables(held);
  const old = scoreOld(w.destinations, opts.oldPairs ?? OLD_PAIRS);
  const headline = g.score.value;
  result.headline.value = headline;
  result.status = headline == null ? 'skipped' : 'pass';
  const failing = [...dev, ...held].filter((e) => e.outcome === 'tie' || e.outcome === 'reversed');
  g.ratings = {
    wire: w.wire ?? null,
    rule: 'the winner rating.score is strictly greater than the loser (a tie fails); a gateway airport is rated as its city',
    proposed_gate: { ...GATE, accuracy: headline, would_pass: headline == null ? null : headline >= GATE.accuracy_min },
    gated: false,
    dev: devT,
    heldout: heldT,
    all_rows: tables([...dev, ...held]),
    // The older 200 pairs have no source: not golden rows, shown only to see whether the sourced pairs behave the same.
    old_unsourced: { label: 'old unsourced set (tests/golden_ratings.json), not golden rows', n: old.n, scored: old.scored, missing: old.missing, right: old.right, ties: old.ties, accuracy: old.accuracy, failing: old.failing },
    failing: failing.map((e) => ({ id: e.row.id, split: e.row.split, kind: e.row.slice.kind, confidence: e.row.confidence, winner: e.row.input.winner_name ?? e.row.input.winner, loser: e.row.input.loser_name ?? e.row.input.loser, outcome: e.outcome, winner_score: e.w, loser_score: e.l, source_url: e.row.source_url })),
    missing: [...dev, ...held].filter((e) => e.outcome === 'missing').map((e) => ({ id: e.row.id, winner_score: e.w, loser_score: e.l })),
  };
  const t = devT;
  result.metrics = flatten({
    score: headline, n: g.n, verified_share: g.verified_share, real_share: g.real_share, heldout_score: g.heldout_score,
    worst_slice_score: g.worst_slice?.score ?? null, provenance: g.provenance, relevance: g.relevance, labels: g.labels,
    accuracy: t.overall.accuracy, ties: t.overall.ties, missing: t.overall.missing,
    accuracy_by_kind: Object.fromEntries(Object.entries(t.by_kind).map(([k, v]) => [k, v.accuracy])),
    accuracy_by_confidence: Object.fromEntries(Object.entries(t.by_confidence).map(([k, v]) => [k, v.accuracy])),
    accuracy_all_rows: g.ratings ? g.ratings.all_rows.overall.accuracy : null,
    old_unsourced_accuracy: old.accuracy, old_unsourced_n: old.n,
  });
  result.cases = t.overall.scored ? { n: t.overall.scored, passed: t.overall.right } : null;
  if (w.wire) result.inputs = { ...result.inputs, wire_asof: w.wire.asof, wire_generated_at: w.wire.generated_at, wire_schema_version: w.wire.schema_version };
  result.notes = [
    `headline: pairwise accuracy on dev rows; a tie fails (the rule of tests/golden_ratings.json)`,
    `proposed gate: ${GATE.accuracy_min * 100}% as the old test; would pass: ${headline == null ? 'n/a' : headline >= GATE.accuracy_min}; not gated`,
    `the old unsourced 200 pairs score ${old.accuracy == null ? 'n/a' : `${(old.accuracy * 100).toFixed(1)}%`} on the same wire; they are not golden rows`,
    `${all.filter((x) => x.confidence === 'low').length} of ${all.length} pairs are confidence low (weak sources); every row is a drafted pair, none is owner-verified`,
  ];
  return result;
}

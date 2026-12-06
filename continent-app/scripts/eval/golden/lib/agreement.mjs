/*
 * Agreement between the drafted labels and the owner's labels (audit section
 * 5.2 steps 4 and 6). It mirrors evals/truth/agreement.py (branch
 * p15-fix-programs; not on this branch):
 *   - raw agreement is the share of matched rows where the draft is right
 *     under the field's own tolerance;
 *   - Cohen's kappa is reported for category fields only (numbers have no
 *     classes), and only from MIN_KAPPA_ROWS matched rows;
 *   - no owner rows gives "no owner rows yet", never a number.
 * Both come with a 95% interval (kappa: kappa.mjs; agreement: Wilson).
 *
 * A field spec is { kind: 'category' } or { kind: 'number', rel: 0.15 } or
 * { kind: 'number', abs: 1 }. Rows are matched on id, values on the field path
 * ("expect.price"). An owner row is { id, values: { path: v }, relabel?: true }:
 * the owner's first label has no `relabel`, a blind second pass has
 * `relabel: true` and is compared to the first for self-agreement.
 */
import { cohenKappa } from '../../lib/kappa.mjs';
import { getPath } from './rows.mjs';

export const MIN_KAPPA_ROWS = 20;
export const RULE = 'gate_ok: kappa >= 0.8 and tolerance agreement >= 0.9 (unsampled drafts become checked); gate_with_fixes: kappa 0.6 to 0.8; ill_defined: kappa < 0.6 (audit 5.2 step 4). Without a kappa (number fields) the agreement share stands in for it.';

const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);

/** Wilson 95% interval for k of n. */
export function wilson(k, n, z = 1.96) {
  if (!n) return null;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [r4(Math.max(0, (c - m) / d)), r4(Math.min(1, (c + m) / d))];
}

const norm = (v) => String(v).trim().toLowerCase();

/** Does value a (the draft) agree with value b (the owner) under the spec? */
export function agrees(spec, a, b) {
  if (spec.kind === 'number') {
    const x = Number(a);
    const y = Number(b);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    return Math.abs(x - y) <= Math.max(spec.abs ?? 0, spec.rel != null ? spec.rel * Math.abs(y) : 0);
  }
  return norm(a) === norm(b);
}

function compareField(spec, pairs) {
  const n = pairs.length;
  const agree = pairs.filter(([a, b]) => agrees(spec, a, b)).length;
  const out = { kind: spec.kind, n, agree, agreement: n ? r4(agree / n) : null, ci95_agreement: wilson(agree, n), kappa: null, ci95_kappa: null, band: null };
  if (spec.kind === 'number') out.tolerance = spec.rel != null ? { rel: spec.rel, ...(spec.abs != null ? { abs: spec.abs } : {}) } : { abs: spec.abs ?? 0 };
  if (spec.kind === 'category') {
    if (n < MIN_KAPPA_ROWS) out.note = 'fewer than 20 owner rows';
    else {
      const k = cohenKappa(pairs.map(([a, b]) => [norm(a), norm(b)]));
      out.kappa = k.kappa;
      out.ci95_kappa = k.ci95;
      out.band = k.band;
      if (k.note) out.note = k.note;
    }
  }
  return out;
}

const minOf = (xs) => (xs.length ? Math.min(...xs) : null);

export function agreement(draftRows, ownerRows, { fields = {} } = {}) {
  const first = new Map();
  const second = new Map();
  for (const o of ownerRows || []) (o.relabel ? second : first).set(o.id, o);
  const drafts = new Map((draftRows || []).map((r) => [r.id, r]));
  const matchedIds = [...first.keys()].filter((id) => drafts.has(id));
  if (!matchedIds.length) return { status: 'no owner rows yet', drafted: drafts.size, owner_rows: first.size };

  const perField = {};
  let agreeAll = 0;
  let nAll = 0;
  for (const [path, spec] of Object.entries(fields)) {
    const pairs = [];
    for (const id of matchedIds) {
      const draft = getPath(drafts.get(id), path);
      const owner = first.get(id).values?.[path];
      if (draft == null || owner === undefined) continue;
      pairs.push([draft, owner]);
    }
    if (!pairs.length) continue;
    perField[path] = compareField(spec, pairs);
    agreeAll += perField[path].agree;
    nAll += perField[path].n;
  }
  const kappa = minOf(Object.values(perField).map((f) => f.kappa).filter((k) => k != null));
  const overall = { n: nAll, agree: agreeAll, agreement: nAll ? r4(agreeAll / nAll) : null, ci95: wilson(agreeAll, nAll) };

  let decision = null;
  let decision_note = null;
  if (matchedIds.length < MIN_KAPPA_ROWS) decision_note = 'fewer than 20 owner rows: no promotion decision yet';
  else if (overall.agreement != null) {
    const m = kappa ?? overall.agreement;
    decision = m >= 0.8 && overall.agreement >= 0.9 ? 'gate_ok' : m >= 0.6 ? 'gate_with_fixes' : 'ill_defined';
  }

  return {
    status: 'ok', drafted: drafts.size, owner_rows: first.size, matched: matchedIds.length,
    fields: perField, overall, kappa, decision, decision_note, rule: RULE,
    self_agreement: selfAgreement(first, second, fields),
  };
}

/** The owner's second, blind label of the same rows against their first one (audit 5.2 step 6). */
function selfAgreement(first, second, fields) {
  const ids = [...second.keys()].filter((id) => first.has(id));
  if (!ids.length) return null;
  const perField = {};
  for (const [path, spec] of Object.entries(fields)) {
    const pairs = [];
    for (const id of ids) {
      const a = first.get(id).values?.[path];
      const b = second.get(id).values?.[path];
      if (a == null || b == null) continue;
      pairs.push([a, b]);
    }
    if (pairs.length) perField[path] = compareField(spec, pairs);
  }
  const kappa = minOf(Object.values(perField).map((f) => f.kappa).filter((k) => k != null));
  const n = Object.values(perField).reduce((s, f) => s + f.n, 0);
  const agree = Object.values(perField).reduce((s, f) => s + f.agree, 0);
  return {
    n: ids.length, fields: perField, kappa, agreement: n ? r4(agree / n) : null,
    note: kappa != null && kappa < 0.7 ? 'owner self-agreement under 0.7: the guideline, not the model, is the problem' : kappa == null ? 'fewer than 20 relabelled rows: self-agreement kappa not reliable yet' : null,
  };
}

/** Draft rows and owner rows out of the set files: row.owner = { values, relabel_values, verdict, ... }. */
export function ownerRowsFrom(rows) {
  const drafts = [];
  const owners = [];
  for (const r of rows) {
    // Only blind labels count: a verify-sheet owner saw the claim, so "Right" there is anchored.
    if (!r.owner?.values || r.owner.mode !== 'blind') continue;
    drafts.push(r);
    owners.push({ id: r.id, values: r.owner.values });
    if (r.owner.relabel_values) owners.push({ id: r.id, values: r.owner.relabel_values, relabel: true });
  }
  return { drafts, owners };
}

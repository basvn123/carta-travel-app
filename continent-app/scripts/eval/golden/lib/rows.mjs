/*
 * The golden row format and its validator (golden-labels program, wave 1).
 * The format is documented in evals/golden/SCHEMA.md; the workflow it serves
 * is section 5 of the 2026-11-19 eval audit (draft by a session, verify a
 * blind sample, agreement decides how far the draft is trusted).
 *
 * Layout, per surface S:  evals/golden/S/{GUIDE.md, set.json, heldout.json}
 * and one evals/golden/pins.json. CARTA_GOLDEN_DIR points the code at another
 * folder with the same layout (tests use a temp copy).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { REPO } from '../../lib/results.mjs';

export const SURFACES = ['ask', 'prices', 'ranking', 'ratings', 'booking', 'recordings'];
export const LABELS = ['draft', 'checked', 'verified', 'adjudicated', 'unverifiable'];
export const SPLITS = ['dev', 'heldout'];
export const PROVENANCE = ['real', 'drafted', 'synthetic'];
export const RELEVANCE = ['common', 'hard', 'edge'];
export const CONFIDENCE = ['low', 'normal'];
export const VERIFIED_LABELS = ['verified', 'adjudicated'];
/** Ids of rows that began as a traveller's report (export-reports.mjs). People who tune have read them, so never held-out. */
export const REPORT_ID = 'aq-report-';
/** A source_url that points at the project's own data cannot back a label. */
export const OWN_SOURCE_TOKENS = ['viantra', 'carta', 'app_data', 'continent-app/public', 'r2.dev'];
export const IRRELEVANT_HEADING = '## Irrelevant rows';

/**
 * What an owner can label per surface, and how drafts and owner values are
 * compared (agreement.mjs). A surface's own `fields.json` overrides this, so
 * the wave that fills a surface can change it without touching code.
 */
const DEFAULT_FIELDS = {
  ask: { label: 'expect.correct', fields: { 'expect.correct': { kind: 'category', values: ['yes', 'no'] } } },
  prices: { label: 'expect.bed_per_night_eur', fields: { 'expect.bed_per_night_eur': { kind: 'number', rel: 0.25 }, 'expect.food_per_day_eur': { kind: 'number', rel: 0.25 } } },
  ranking: { label: 'expect.grade', fields: { 'expect.grade': { kind: 'category', values: ['0', '1', '2', '3'] } } },
  ratings: { label: 'expect.winner', fields: { 'expect.winner': { kind: 'category', values: ['a', 'b', 'tie'] } } },
  booking: { label: 'expect.kind', fields: { 'expect.kind': { kind: 'category', values: ['flight', 'stay', 'train', 'activity', 'other'] } } },
  recordings: { label: 'expect.pass', fields: { 'expect.pass': { kind: 'category', values: ['pass', 'fail'] } } },
  _selftest: { label: 'expect.double', fields: { 'expect.double': { kind: 'number', abs: 0 } } },
};

export function goldenDir() {
  return process.env.CARTA_GOLDEN_DIR ? resolve(process.env.CARTA_GOLDEN_DIR) : join(REPO, 'evals', 'golden');
}

export const sha256Hex = (buf) => createHash('sha256').update(buf).digest('hex');
/** sha256 over the text with CRLF turned into LF, so a Windows checkout (autocrlf) hashes the same. */
export const sha256Lf = (buf) => sha256Hex(Buffer.from(Buffer.from(buf).toString('utf8').replace(/\r\n/g, '\n')));
export const today = () => new Date().toISOString().slice(0, 10);

export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, ''));
}

/** Two-space JSON with a final newline: the one on-disk form, so the held-out sha is stable. */
export function writeJson(path, obj) {
  writeFileSync(path, `${JSON.stringify(obj, null, 2)}\n`);
}

export function surfaceFields(surface, dir = goldenDir()) {
  const p = join(dir, surface, 'fields.json');
  if (existsSync(p)) return readJson(p);
  return DEFAULT_FIELDS[surface] || { label: 'expect.label', fields: { 'expect.label': { kind: 'category' } } };
}

/**
 * First 12 hex of the sha256 of the surface's GUIDE.md bytes. The bytes from
 * the "## Irrelevant rows" heading on are left out: `apply` appends there, and
 * a removed row must not make every other row look stale.
 */
export function guidelineSha(surface, dir = goldenDir()) {
  const p = join(dir, surface, 'GUIDE.md');
  if (!existsSync(p)) return null;
  const text = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  const at = text.indexOf(`\n${IRRELEVANT_HEADING}`);
  return sha256Hex(Buffer.from(at >= 0 ? text.slice(0, at + 1) : text)).slice(0, 12);
}

export function loadSurface(surface, dir = goldenDir()) {
  const base = join(dir, surface);
  const read = (f) => (existsSync(join(base, f)) ? readJson(join(base, f)) : null);
  return { surface, base, set: read('set.json'), heldout: read('heldout.json'), setPath: join(base, 'set.json'), heldoutPath: join(base, 'heldout.json'), guidePath: join(base, 'GUIDE.md') };
}

export function listSurfaces(dir = goldenDir()) {
  const names = [...SURFACES];
  if (existsSync(join(dir, '_selftest', 'set.json'))) names.push('_selftest');
  return names;
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string';
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The token that makes a url the project's own data, or null. Tokens match a
 * whole host label or path segment, never a substring: wikipedia.org/wiki/Cartagena is fine.
 */
export function ownSourceHit(u) {
  let host = '';
  let path = String(u).toLowerCase();
  try { const x = new URL(String(u).trim()); host = x.hostname.toLowerCase(); path = decodeURIComponent(x.pathname).toLowerCase(); } catch { /* not a url: judge the whole text as a path */ }
  for (const label of host.split('.')) if (label === 'viantra' || label === 'carta') return label;
  if (host === 'r2.dev' || host.endsWith('.r2.dev')) return 'r2.dev';
  if (path.includes('continent-app/public')) return 'continent-app/public';
  for (const seg of path.split(/[/?#]/)) {
    const name = seg.split('.')[0];
    if (['viantra', 'carta', 'app_data'].includes(name)) return name;
  }
  if (!host && /(^|[./])r2\.dev([/:]|$)/.test(path)) return 'r2.dev';
  return null;
}

function urlList(v) {
  if (isStr(v)) return v.trim() ? [v] : [];
  if (Array.isArray(v) && v.every(isStr)) return v.filter((u) => u.trim());
  return null;
}

/** Behaviours with no outside fact to look up: their source is a rule in the surface's own GUIDE.md. */
export const GUIDE_KINDS = ['refuse', 'decline', 'decline-nearest', 'door'];
const GUIDE_REF = /^guide:evals\/golden\/([a-z_]+)\/GUIDE\.md#([a-z0-9-]+)$/;

export const isGuideRef = (u) => typeof u === 'string' && u.startsWith('guide:');

/** A draft row with no source and no evidence that says so by confidence "low". Only a draft may. */
export function isUnsourcedDraft(row) {
  const urls = urlList(row?.source_url);
  return !!row && row.provenance !== 'synthetic' && row.label === 'draft' && row.confidence === 'low' && urls !== null && urls.length === 0;
}

/**
 * A `guide:` source (evals/golden/<surface>/GUIDE.md#<rule>) is allowed only for a
 * behaviour kind that has no fact to look up, and its evidence must name the rule.
 * With ctx.guideText the rule's heading ("### <rule>") must exist in the guide.
 */
function guideRefProblem(u, row, ctx) {
  const m = GUIDE_REF.exec(u);
  if (!m) return `source_url ${u} is not a valid guide reference (guide:evals/golden/<surface>/GUIDE.md#<rule>)`;
  const kind = row.expect?.kind;
  if (!GUIDE_KINDS.includes(kind)) return `source_url ${u}: a guide source is only for expect.kind ${GUIDE_KINDS.join(', ')} (this row is ${kind ?? 'unset'})`;
  if (!isStr(row.evidence) || !row.evidence.includes(m[2])) return `evidence must name the rule ${m[2]} for a guide source`;
  if (ctx.guideText && !new RegExp(`^#{2,4} ${m[2]}\\s*$`, 'm').test(ctx.guideText)) return `source_url ${u}: the guide has no heading "${m[2]}"`;
  return null;
}

/** Problems with one row: { errors, warnings }. `ctx.guideSha` is the current guideline sha. */
export function validateRow(row, ctx = {}) {
  const errors = [];
  const warnings = [];
  if (!isObj(row)) return { errors: ['row is not an object'], warnings };
  const need = (k, ok, why) => { if (row[k] === undefined) errors.push(`${k} missing`); else if (!ok) errors.push(`${k} ${why}`); };
  need('id', isStr(row.id) && row.id.trim() !== '', 'must be a non-empty string');
  need('input', isObj(row.input), 'must be an object');
  need('expect', isObj(row.expect), 'must be an object');
  need('label', LABELS.includes(row.label), `must be one of ${LABELS.join(', ')}`);
  need('drafted_by', isStr(row.drafted_by) && row.drafted_by.trim() !== '', 'must be a non-empty string');
  need('guideline_sha', isStr(row.guideline_sha) && /^[0-9a-f]{12}$/.test(row.guideline_sha), 'must be 12 hex characters');
  need('split', SPLITS.includes(row.split), `must be one of ${SPLITS.join(', ')}`);
  need('provenance', PROVENANCE.includes(row.provenance), `must be one of ${PROVENANCE.join(', ')}`);
  need('slice', isObj(row.slice) && Object.values(row.slice).every(isStr), 'must be an object of string values');
  need('why', isStr(row.why) && row.why.trim() !== '', 'must be a one-line string');
  need('relevance', RELEVANCE.includes(row.relevance), `must be one of ${RELEVANCE.join(', ')}`);
  need('evidence', isStr(row.evidence), 'must be a string');
  if (row.source_url === undefined) errors.push('source_url missing');
  const urls = urlList(row.source_url);
  if (row.source_url !== undefined && urls === null) errors.push('source_url must be a string or a list of strings');
  if (row.confidence !== undefined && !CONFIDENCE.includes(row.confidence)) errors.push(`confidence must be one of ${CONFIDENCE.join(', ')}`);
  if (row.notes !== undefined && !isStr(row.notes)) errors.push('notes must be a string');
  if (row.disagrees_with_app !== undefined && typeof row.disagrees_with_app !== 'boolean') errors.push('disagrees_with_app must be a boolean');

  const synthetic = row.provenance === 'synthetic';
  // An unsourced draft: no outside fact was found, so the row says so (low confidence) and waits for the owner.
  // It can never be checked or verified in that state, and it is counted in validateSet.
  const unsourced = isUnsourcedDraft(row);
  if (!synthetic && !unsourced) {
    if (urls && urls.length === 0) errors.push('source_url is empty (only synthetic rows may leave it empty)');
    if (isStr(row.evidence) && row.evidence.trim() === '') errors.push('evidence is empty (only synthetic rows may leave it empty)');
  }
  for (const u of urls || []) {
    if (isGuideRef(u)) {
      const g = guideRefProblem(u, row, ctx);
      if (g) errors.push(g);
      continue;
    }
    const hit = ownSourceHit(u);
    if (hit) errors.push(`source_url ${u} points at the project's own data (${hit}): never use Carta's own value as a label's source`);
  }

  if (row.verified_by === undefined) errors.push('verified_by missing');
  if (row.verified_on === undefined) errors.push('verified_on missing');
  const verified = VERIFIED_LABELS.includes(row.label);
  if (row.verified_by !== undefined && row.verified_by !== null && row.verified_by !== 'owner') errors.push('verified_by must be null or "owner"');
  if (row.verified_on !== undefined && row.verified_on !== null && !(isStr(row.verified_on) && DATE.test(row.verified_on))) errors.push('verified_on must be null or YYYY-MM-DD');
  if (verified && (row.verified_by !== 'owner' || !row.verified_on)) errors.push(`label ${row.label} needs verified_by "owner" and verified_on`);
  if (!verified && row.label !== undefined && LABELS.includes(row.label) && (row.verified_by || row.verified_on)) errors.push(`label ${row.label} must not have verified_by or verified_on (only verified and adjudicated do)`);

  if (ctx.guideSha && isStr(row.guideline_sha) && row.guideline_sha !== ctx.guideSha) warnings.push(`guideline_sha ${row.guideline_sha} is stale (the guide is now ${ctx.guideSha})`);
  return { errors, warnings };
}

const tally = (rows, key, values) => Object.fromEntries(values.map((v) => [v, rows.filter((r) => r[key] === v).length]));

/**
 * Problems with a surface's sets. `set` is set.json (dev rows), `opts.heldout`
 * is heldout.json. Returns { errors, warnings, counts }.
 */
export function validateSet(set, opts = {}) {
  const { surface = set?.surface, heldout = null, dir = goldenDir() } = opts;
  const errors = [];
  const warnings = [];
  const files = [['set.json', set, 'dev'], ['heldout.json', heldout, 'heldout']].filter(([, f]) => f);
  const rows = [];
  for (const [name, f, split] of files) {
    if (!isObj(f)) { errors.push(`${name} is not an object`); continue; }
    if (f.surface !== surface) errors.push(`${name}: surface is ${f.surface}, want ${surface}`);
    if (!Number.isInteger(f.version) || f.version < 1) errors.push(`${name}: version must be a whole number from 1`);
    if (!isStr(f.about)) errors.push(`${name}: about must be a string`);
    if (!Array.isArray(f.rows)) { errors.push(`${name}: rows must be a list`); continue; }
    for (const r of f.rows) {
      rows.push(r);
      if (isObj(r) && split === 'heldout' && (String(r.id).startsWith(REPORT_ID) || r.input?.type === 'report' || r.reported)) errors.push(`${r.id}: a reported question cannot be held out`);
      if (isObj(r) && r.split !== undefined && r.split !== split) errors.push(`${r.id}: split is ${r.split} but the row is in ${name}`);
    }
  }
  const guideSha = surface ? guidelineSha(surface, dir) : null;
  const gp = surface ? join(dir, surface, 'GUIDE.md') : null;
  const guideText = gp && existsSync(gp) ? readFileSync(gp, 'utf8').replace(/\r\n/g, '\n') : null;
  if (surface && !guideSha) errors.push(`GUIDE.md missing for ${surface}`);
  const seen = new Set();
  let stale = 0;
  for (const r of rows) {
    const v = validateRow(r, { guideSha, guideText });
    for (const e of v.errors) errors.push(`${r?.id ?? '(no id)'}: ${e}`);
    stale += v.warnings.length;
    if (isObj(r)) {
      if (seen.has(r.id)) errors.push(`${r.id}: duplicate id`);
      seen.add(r.id);
    }
  }
  if (stale) warnings.push(`${stale} row(s) have a stale guideline_sha (the guide grew since they were drafted)`);

  const good = rows.filter(isObj);
  const n = good.length;
  const relevance = tally(good, 'relevance', RELEVANCE);
  const counts = {
    rows: n,
    dev: good.filter((r) => r.split === 'dev').length,
    heldout: good.filter((r) => r.split === 'heldout').length,
    labels: tally(good, 'label', LABELS),
    provenance: tally(good, 'provenance', PROVENANCE),
    relevance,
    relevance_share: Object.fromEntries(RELEVANCE.map((k) => [k, n ? Math.round((relevance[k] / n) * 1000) / 1000 : null])),
    stale,
    unsourced_drafts: good.filter(isUnsourcedDraft).length,
  };
  // The mix only means something once there are rows to mix.
  if (n >= 10) {
    if (relevance.common / n < 0.45) warnings.push(`relevance mix: common is ${Math.round((relevance.common / n) * 100)}% (target about 60, warn under 45)`);
    if (relevance.edge / n > 0.2) warnings.push(`relevance mix: edge is ${Math.round((relevance.edge / n) * 100)}% (target about 10, warn over 20)`);
  }
  return { errors, warnings, counts };
}

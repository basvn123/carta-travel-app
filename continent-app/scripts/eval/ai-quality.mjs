#!/usr/bin/env node
/*
 * How good the live AI answers were, per week, from the plain counts of
 * migration 091 (a7, ROADMAP E4), in the one results format
 * (lib/results.mjs, evals/golden/RESULTS.md).
 *
 *   node scripts/eval/ai-quality.mjs rows.json            print it
 *   node scripts/eval/ai-quality.mjs rows.json --write    also write latest/ai-quality.json and history.jsonl
 *
 * rows.json is what admin_ai_quality_weekly answers a signed-in admin, or the
 * query of docs/owner/ai.md AI-15 in the SQL editor. The counts hold no question, answer or person, and neither does the result.
 *
 * A share needs MIN answers before it is a number: with fewer it stays null
 * and only n shows. Nothing here is gated: online numbers start an alarm only
 * after 60 days of counts (the AI plan, decision 7.4).
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { flatten, makeResult, writeResult } from './lib/results.mjs';

const MIN = 30;

/** Wilson 95% interval of k out of n. */
export function share(k, n, min = MIN) {
  if (n < min) return { value: null, n, low: null, high: null };
  const z = 1.96;
  const p = k / n;
  const mid = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  const r = (x) => Math.round(x * 1e4) / 1e4;
  return { value: r(p), n, low: r(Math.max(0, mid - half)), high: r(Math.min(1, mid + half)) };
}

/** Counts to shares, one row per week, feature and prompt version, newest first. */
export function shares(rows) {
  const by = new Map();
  for (const x of rows) {
    const key = `${x.week}|${x.feature}|${x.version}`;
    if (!by.has(key)) by.set(key, { week: x.week, feature: x.feature, version: x.version, c: {} });
    const { c } = by.get(key);
    c[x.metric] = (c[x.metric] || 0) + Number(x.n);
  }
  return [...by.values()].map(({ c, ...id }) => {
    const n = (...keys) => keys.reduce((s, k) => s + (c[k] || 0), 0);
    if (id.feature === 'ask') {
      const written = n('ok', 'partial', 'withdrawn');
      const timed = n('first_1500', 'first_4000', 'first_8000', 'first_slow');
      return {
        ...id,
        kept: share(n('ok', 'partial'), written),
        withdrawn: share(n('withdrawn'), written),
        // No written text at all, whatever the reason: used up, off, or broken.
        unwritten: share(n('cap', 'off', 'error'), written + n('cap', 'off', 'error')),
        declined: share(n('declined'), n('turn')),
        // Of the questions read a second time: how often the fields said something else than the rules.
        reread: share(n('read_other'), n('read_same', 'read_other')),
        first_words_4s: share(n('first_1500', 'first_4000'), timed),
        why: Object.fromEntries(Object.entries(c).filter(([k]) => k.startsWith('why_')).sort((a, b) => b[1] - a[1])),
      };
    }
    const read = n('ok', 'bad_output', 'nothing');
    return {
      ...id,
      invalid: share(n('bad_output'), read),
      rules_clean: share(n('rules_clean'), n('rules_clean', 'rules_dropped')),
    };
  }).sort((a, b) => b.week.localeCompare(a.week) || a.feature.localeCompare(b.feature) || b.version.localeCompare(a.version));
}

export function toResult(rows, { at } = {}) {
  const list = shares(rows);
  // The headline is the newest week with enough Ask answers to say anything.
  const head = list.find((x) => x.feature === 'ask' && x.kept.value != null);
  const metrics = {};
  const newest = list[0]?.week;
  for (const x of list.filter((r) => r.week === newest)) {
    const { week, feature, version, ...rest } = x;
    Object.assign(metrics, flatten(rest, `${feature}.v${version}`));
  }
  return makeResult({
    eval: 'ai-quality', title: 'Live AI answers', kind: 'text-check', at, status: head ? 'pass' : 'skipped', gated: false,
    headline: { key: 'ask_kept', value: head?.kept.value ?? null, label: `written Ask answers kept, week of ${head?.week || 'none yet'}`, higher_is_better: true },
    metrics,
    cases: head ? { n: head.kept.n, passed: Math.round(head.kept.value * head.kept.n) } : null,
    inputs: { weeks: [...new Set(list.map((x) => x.week))], min_answers: MIN },
    notes: ['Counts of live answers, not a test set: a change can come from other questions as well as from the app.'],
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!file) { console.error('usage: node scripts/eval/ai-quality.mjs rows.json [--write]'); process.exit(2); }
  let got = JSON.parse(readFileSync(file, 'utf8'));
  // The SQL editor's "Copy as JSON" wraps the one cell in a row.
  if (Array.isArray(got) && got.length === 1 && got[0]?.jsonb_build_object) got = got[0].jsonb_build_object;
  const rows = Array.isArray(got) ? got : got.rows;
  if (!Array.isArray(rows) || rows.some((r) => !r?.week || !r.feature || !r.metric)) { console.error(`no rows in ${file}: ${got.error || 'not the answer of admin_ai_quality_weekly'}`); process.exit(2); }
  const pct = (s) => (s.value == null ? `too few (${s.n})` : `${(s.value * 100).toFixed(1)}% (${(s.low * 100).toFixed(1)} to ${(s.high * 100).toFixed(1)}, n ${s.n})`);
  for (const { week, feature, version, why, ...s } of shares(rows)) {
    console.log(`${week}  ${feature} v${version}  ${Object.entries(s).map(([k, v]) => `${k} ${pct(v)}`).join('  ')}`);
    if (why && Object.keys(why).length) console.log(`            left out over: ${Object.entries(why).map(([k, v]) => `${k.slice(4)} ${v}`).join(', ')}`);
  }
  if (process.argv.includes('--write')) console.log(`written to ${writeResult(toResult(rows))}`);
}

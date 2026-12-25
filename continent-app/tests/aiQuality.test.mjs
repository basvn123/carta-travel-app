// a7 (ROADMAP E4): the quality counts carry closed words and a
// version, never what was asked or answered.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { METRICS, metricsOf, countAnswer, countTurn } from '../src/lib/ai/quality.js';
import { countQuality, endedOf } from '../../supabase/functions/_shared/quality.mjs';
import { promptOf } from '../functions/_lib/aiEvents.mjs';
import { withFlags } from '../src/lib/flags.js';
import { shares, toResult } from '../scripts/eval/ai-quality.mjs';
import { validateResult } from '../scripts/eval/lib/results.mjs';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const up = read('supabase/migrations/091_ai_quality_counts.sql');

test('the words the app may send are the words migration 091 takes', () => {
  const inSql = up.slice(up.indexOf('metric         text'), up.indexOf('n              bigint'));
  const words = [...inSql.replace(/--.*$/gm, '').matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);
  assert.deepEqual([...words].sort(), [...METRICS].sort());
});

test('a result becomes at most eight words, and no name or figure gets through', () => {
  const r = {
    state: 'partial', cached: false, firstMs: 2100,
    why: ['place:Seville', 'figure:80', 'nocard:Rue de la Paix 12', 'month:5', 'something new:secret'],
    sentences: [{ text: 'My address is Rue de la Paix 12' }],
  };
  const got = metricsOf(r);
  assert.deepEqual(got, ['partial', 'first_4000', 'why_place', 'why_figure', 'why_month', 'why_other']);
  assert.ok(got.every((m) => METRICS.includes(m)));
  assert.deepEqual(metricsOf({ state: 'aborted' }), [], 'an answer the traveller left is not counted');
  assert.deepEqual(metricsOf({ state: 'done', cached: true, firstMs: 90 }), ['ok'], 'a cached answer says nothing about speed');
});

test('with ask-counts off nothing is sent (docs/owner/ai.md AI-15)', () => {
  const calls = [];
  const rpc = async (...a) => { calls.push(a); };
  assert.equal(countAnswer({ state: 'done', why: [] }, { rpc }), false);
  assert.equal(countTurn('q0', { rpc }), false);
  assert.deepEqual(calls, []);
});

const counting = (name, fn) => test(name, () => withFlags({ 'ask-counts': 'new' }, fn));
counting('what is sent: the version, the words, nothing else; a failing backend is silent', async () => {
  const calls = [];
  const rpc = async (fn, args) => { calls.push([fn, args]); };
  assert.equal(countAnswer({ state: 'done', firstMs: 900, why: [] }, { rpc }), true);
  assert.equal(countTurn('q1', { declined: true, rpc }), true);
  assert.equal(countTurn('q1', { rpc }), false, 'a question counts once');
  assert.deepEqual(calls, [
    ['ai_quality_step', { p_version: String(promptOf('ask').version), p_metrics: ['ok', 'first_1500'] }],
    ['ai_quality_step', { p_version: String(promptOf('ask').version), p_metrics: ['turn', 'declined'] }],
  ]);
  assert.doesNotThrow(() => countAnswer({ state: 'done' }, { rpc: () => { throw new Error('down'); } }));
  await assert.doesNotReject(async () => countAnswer({ state: 'done' }, { rpc: () => Promise.reject(new Error('down')) }));
});

test('an Edge Function counts its own answers', () => {
  const calls = [];
  const service = { rpc: async (fn, args) => { calls.push([fn, args]); } };
  countQuality(service, 'plan-day', ['ok', 'rules_clean']);
  countQuality(service, 'plan-day', endedOf({ code: 'too_few' }));
  countQuality(service, 'plan-day', endedOf({ code: 'ai_bad_output', reason: 'free text' }));
  assert.deepEqual(calls.map(([, a]) => a.p_metrics), [['ok', 'rules_clean'], ['bad_output']]);
  assert.ok(calls.every(([, a]) => /^\d{1,4}$/.test(a.p_version) && Object.keys(a).length === 3));
  assert.doesNotThrow(() => countQuality({ rpc: () => { throw new Error('x'); } }, 'plan-day', ['ok']));
  for (const f of ['plan-day', 'suggest-city', 'parse-booking']) {
    const src = read(`supabase/functions/${f}/index.ts`);
    assert.match(src, new RegExp(`countQuality\\(service, '${f}', endedOf`), f);
    assert.match(src, new RegExp(`countQuality\\(service, '${f}', \\['ok'`), f);
  }
});

test('migration 091 has no place for text about a person, and its down file undoes all of it', () => {
  const table = up.slice(up.indexOf('create table if not exists public.ai_quality_counts'), up.indexOf('comment on table'));
  assert.deepEqual([...table.matchAll(/^ {2}(\w+) +(?:date|text|bigint)/gm)].map((m) => m[1]), ['day', 'feature', 'prompt_version', 'metric', 'n']);
  assert.match(up, /ai_quality_counts enable row level security/);
  assert.doesNotMatch(up, /create policy/);
  const down = read('supabase/migrations/091_ai_quality_counts_down.sql');
  for (const m of up.matchAll(/create (?:or replace function|table if not exists) (public\.\w+)/g)) assert.ok(down.includes(m[1]), m[1]);
});

test('the weekly shares: with n and an interval, and silent under 30 answers', () => {
  const rows = [['turn', 200], ['declined', 20], ['ok', 80], ['partial', 10], ['withdrawn', 10], ['why_figure', 12], ['first_1500', 30], ['first_4000', 60]]
    .map(([metric, n]) => ({ week: '2026-12-21', feature: 'ask', version: '3', metric, n }));
  rows.push({ week: '2026-12-21', feature: 'plan-day', version: '2', metric: 'ok', n: 9 }, { week: '2026-12-21', feature: 'plan-day', version: '2', metric: 'bad_output', n: 1 });
  const s = shares(rows);
  const askRow = s.find((x) => x.feature === 'ask');
  assert.equal(askRow.kept.value, 0.9);
  assert.equal(askRow.kept.n, 100);
  assert.ok(askRow.kept.low < 0.9 && askRow.kept.high > 0.9);
  assert.equal(askRow.declined.value, 0.1);
  const day = s.find((x) => x.feature === 'plan-day');
  assert.equal(day.invalid.value, null, 'ten answers are too few to judge');
  assert.equal(day.invalid.n, 10);
  const r = toResult(rows, { at: '2026-12-24T00:00:00Z' });
  assert.deepEqual(validateResult(r), []);
  assert.equal(r.gated, false);
  assert.equal(r.headline.value, 0.9);
  assert.equal(toResult([], { at: '2026-12-24T00:00:00Z' }).status, 'skipped');
});

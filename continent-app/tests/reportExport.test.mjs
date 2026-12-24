// t6 (ROADMAP F8, E1): a reported answer comes back as a draft test case, with
// the traveller's tick, without personal data, and never in the held-out set.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { draftRows } from '../scripts/eval/golden/export-reports.mjs';
import { REPORT_ID, guidelineSha, loadSurface, validateRow, validateSet } from '../scripts/eval/golden/lib/rows.mjs';
import { reportArgs } from '../src/lib/aiReport.js';
import { withFlags } from '../src/lib/flags.js';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const R = (id, question, extra = {}) => ({
  id, day: '2026-12-20', feature: 'ask', reason: 'wrong_fact', question, answer: 'Ghent. 14 degrees.', note: null, lang: 'en', places: ['gem:ghent'], ...extra,
});
const opts = { date: '2026-12-24', guideSha: guidelineSha('ask') };

test('reports become drafts without an answer that pass the row check', () => {
  const { rows, skipped } = draftRows([
    R(1, 'Is Ghent warm in March?'),
    R(2, 'is ghent warm in  march'),
    R(3, 'Best beach near Faro'),
    R(4, ''),
    R(5, 'Ghent: slow day', { feature: 'plan' }),
  ], { ...opts, known: new Set(['en|best beach near faro']) });
  assert.deepEqual(rows.map((r) => r.id), [`${REPORT_ID}1`]);
  assert.deepEqual(skipped, { known: 1, twice: 1, empty: 1, plan: 1 });
  assert.deepEqual(validateRow(rows[0], opts).errors, []);
  assert.deepEqual(rows[0].expect, { kind: '', places: [], answer: '', facts: [] }, 'a report does not know the right answer');
  assert.equal(rows[0].label, 'draft');
});

test('personal data is out of the draft, and the row says it was there', () => {
  const { rows } = draftRows([R(9, 'Hotel in Ghent, mail me at jan@example.org or +32 470 12 34 56', { note: 'my card 4111 1111 1111 1111' })], opts);
  const text = JSON.stringify(rows);
  for (const s of ['jan@example.org', '470 12 34 56', '4111']) assert.ok(!text.includes(s), s);
  assert.equal(rows[0].reported.had_personal_data, true);
});

test('a reported question can never be held out', () => {
  const { set, heldout } = loadSurface('ask');
  const [row] = draftRows([R(7, 'Is Ghent warm in March?')], opts).rows;
  const sneaked = { ...heldout, rows: [...heldout.rows, { ...row, split: 'heldout' }] };
  assert.ok(validateSet(set, { heldout: sneaked }).errors.some((e) => e.includes('cannot be held out')));
  const renamed = { ...heldout, rows: [...heldout.rows, { ...row, id: 'aq-other-1', split: 'heldout' }] };
  assert.ok(validateSet(set, { heldout: renamed }).errors.some((e) => e.includes('cannot be held out')));
});

test('the tick and the places are sent for Ask only, and only with the flag on', () => {
  const report = { feature: 'ask', reason: 'other', question: 'q', answer: 'a', places: ['BRU'], keep: true };
  assert.ok(!('p_keep' in reportArgs(report)), 'the function of before migration 090 does not know it');
  withFlags({ 'ask-report-keep': 'new' }, () => {
    assert.equal(reportArgs(report).p_keep, true);
    assert.deepEqual(reportArgs(report).p_places, ['BRU']);
    assert.equal(reportArgs({ ...report, keep: undefined }).p_keep, false, 'no tick is no');
    assert.equal(reportArgs({ ...report, keep: 'yes' }).p_keep, false);
    assert.ok(!('p_keep' in reportArgs({ ...report, feature: 'plan' })));
  });
});

test('migration 090: the text goes after 30 days, one ai_report, and the down file brings 074 back', () => {
  const up = read('supabase/migrations/090_ai_reports_keep.sql');
  assert.match(up, /set question = '', answer = 'removed', note = null, text_gone_at = now\(\)\s+where created_at < now\(\) - interval '30 days'/);
  assert.match(up, /drop function if exists public\.ai_report\(text, text, text, text, text, text, text\);/);
  for (const f of ['ai_reports_export(int)', 'ai_reports_mark(bigint[], text)']) {
    assert.ok(up.includes(`revoke all on function public.${f} from public, anon, authenticated;`), f);
  }
  const body = (sql, from) => sql.replace(/\r\n/g, '\n').split(from)[1].split('$$;')[0];
  const head = 'create or replace function public.ai_report(';
  assert.equal(body(read('supabase/migrations/090_ai_reports_keep_down.sql'), head), body(read('supabase/migrations/074_ai_reports.sql'), head));
});

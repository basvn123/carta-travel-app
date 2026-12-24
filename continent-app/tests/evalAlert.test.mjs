// t3 (ROADMAP G10): the weekly quality run rings when something got worse, and only then.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { judgeHistory } from '../scripts/eval/alert.mjs';

const week = (i) => new Date(Date.UTC(2026, 10, 5 + 7 * i, 4)).toISOString();
const head = (value, up = true, key = 'k') => ({ key, value, higher_is_better: up });
const run = (name, i, value, extra = {}) => ({
  eval: name, at: week(i), status: 'pass', gated: true, headline: head(value), cases: { n: 100 }, ...extra,
});
const line = (values, name = 'ask', extra = {}) => values.map((v, i) => run(name, i, v, extra));
const judge = (history, i) => judgeHistory(history, week(i)).alerts;

test('steady numbers and small wobbles stay quiet', () => {
  assert.deepEqual(judge(line([0.9, 0.9, 0.91, 0.9, 0.89]), 4), []);
  assert.deepEqual(judge(line([0.9, 0.9, 0.9, 0.9, 0.87]), 4), [], 'three points once is a wobble');
});

test('a big fall rings at once, a small one the second time', () => {
  assert.match(judge(line([0.9, 0.9, 0.9, 0.9, 0.84]), 4)[0], /ask: pass, 84.0%, 6.0 points/);
  assert.match(judge(line([0.9, 0.9, 0.9, 0.9, 0.87, 0.87]), 5)[0], /second time/);
  const errors = [0.1, 0.1, 0.1, 0.2].map((v, i) => run('err', i, v, { headline: head(v, false) }));
  assert.equal(judge(errors, 3).length, 1, 'for an error rate, up is worse');
  assert.deepEqual(judge(line([0.9, 0.9, 0.9, 0.5], 'tiny', { cases: { n: 6 } }), 3), [], 'six cases prove nothing');
  const other = [...line([0.9, 0.9, 0.9]), run('ask', 3, 0.6, { headline: head(0.6, true, 'stricter') })];
  assert.deepEqual(judge(other, 3), [], 'another measure is a new start');
});

test('a gate that fails rings once, then is only listed', () => {
  const fail = { status: 'fail' };
  assert.equal(judge([run('dq', 0, 1), run('dq', 1, 0.99, fail)], 1).length, 1);
  const still = judgeHistory([run('dq', 0, 1), run('dq', 1, 0.99, fail), run('dq', 2, 0.99, fail)], week(2));
  assert.deepEqual(still.alerts, []);
  assert.match(still.notes[0], /was red before/);
  assert.equal(judge([run('g', 0, 1, { gated: false }), run('g', 1, 1, { gated: false, status: 'fail' })], 1).length, 0);
});

test('a missing result is not a pass', () => {
  assert.match(judge([...line([0.9, 0.9]), run('truth', 0, 1)], 1)[0], /truth: no result this time/);
});

test('a number that is gone rings once: skipped, broken without a gate, or most cases lost', () => {
  const skipped = { status: 'skipped', headline: head(null) };
  assert.match(judge([run('ask', 0, 0.9), run('ask', 1, null, skipped)], 1)[0], /skipped, no number, it had a number/);
  assert.deepEqual(judge([run('ask', 0, 0.9), run('ask', 1, null, skipped), run('ask', 2, null, skipped)], 2), []);
  assert.deepEqual(judge([run('new', 0, null, skipped)], 0), [], 'never had one');
  assert.match(judge([run('truth', 0, 0.9, { gated: false }), run('truth', 1, null, { gated: false, status: 'error' })], 1)[0], /truth: error/);
  assert.match(judge([run('ask', 0, 0.4), run('ask', 1, 0.4, { cases: { n: 5 } })], 1)[0], /only 5 cases, 100 the run before/);
  assert.deepEqual(judge([run('ask', 0, 0.9), run('ask', 1, 0.9, { cases: { n: 80 } })], 1), []);
});

test('the weekly unit is in every list of the installer', () => {
  const root = new URL('../../infra/hetzner/cron/', import.meta.url);
  const sh = fs.readFileSync(new URL('install.sh', root), 'utf8');
  for (const re of [/enable --now [^\n]*carta-evals\.timer/, /disable --now [^\n]*carta-evals\.timer/, /UNIT_DIR\/carta-evals\.service" "\$UNIT_DIR\/carta-evals\.timer/]) assert.match(sh, re);
  assert.equal((sh.match(/^for u in [^\n]*carta-evals\.service carta-evals\.timer/gm) || []).length, 2);
  assert.match(fs.readFileSync(new URL('carta-evals.service', root), 'utf8'), /ExecStart=\/bin\/bash \/home\/carta\/carta\/infra\/hetzner\/cax11\/evals_weekly\.sh/);
});

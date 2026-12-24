// E1: the scorer that compares four ways of reading a question, and the paid
// recording the owner runs. The answers are made up and the calls are stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANSWER_TOKENS, browserAnswers, costOf, idsOfBatch, loadSet, priceOf, record, recordedAnswers, report, unsureLines } from '../scripts/eval/ask-reader.mjs';

const dir = mkdtempSync(join(tmpdir(), 'ask-reader-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const FIELDS = { id: 'q', act: 'cost', places: [], sure: 'high' };
const cases = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, q: `Secret question ${i}`, lang: 'en', type: 'prices' }));
const set = { name: 'made-up', held: true, now: '2026-11-22', cases };
const gemini = (sent, status = 200) => async (url, init) => {
  sent.push(init);
  return status === 200
    ? Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify([FIELDS]) }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 2000, candidatesTokenCount: 100 } })
    : new Response('{}', { status });
};

test('browser answers: twenty ids a batch, a broken object is unread and an empty file is not there yet', () => {
  const key = Object.fromEntries([...Array.from({ length: 25 }, (_, i) => [`d${String(i + 1).padStart(3, '0')}`, `case-${i + 1}`]), ['b001', 'blind-1']]);
  assert.deepEqual([idsOfBatch(key, 'd-1').length, idsOfBatch(key, 'd-2').length, idsOfBatch(key, 'b-1')], [20, 5, ['b001']]);
  const run = join(dir, 'run');
  mkdirSync(join(run, 'browser'), { recursive: true });
  mkdirSync(join(run, 'part-a'));
  writeFileSync(join(run, 'part-a', 'browser-key.json'), JSON.stringify(key));
  writeFileSync(join(run, 'browser', 'ask-parse-raw-A-d-2.txt'), '[{"id":"d021","act":"find"},{"id":"d022","act":"cost"},{"id":"zzz","act":"cost"},{"id":"d023","act":');
  writeFileSync(join(run, 'browser', 'ask-parse-raw-B-d-1.txt'), ' ');
  const got = browserAnswers(run);
  assert.deepEqual(Object.keys(got), ['A-d']);
  const { answers, broken, batches } = got['A-d'];
  assert.deepEqual([broken, batches, answers.size, answers.get('case-21').act, answers.get('case-23')], [1, ['d-2'], 5, 'find', null]);
  assert.deepEqual(browserAnswers(join(dir, 'nothing')), {});
});

const rowOf = (id, accurate, lang = 'en') => ({ id, type: 'prices', group: 'prices', lang, obs: { hedged: false }, accurate, kept: accurate, graceful: accurate, causes: accurate ? [] : ['wrong-kind'], kinds: [], lost: accurate ? null : 'reading' });
test('a way without answers is not measured, and gets no number', () => {
  const lines = report('Dev', { ways: { rules: [rowOf('a', true), rowOf('b', false)] }, why: new Map([['b', ['words']]]), readMs: [1], unread: 0 }).join('\n');
  assert.match(lines, /rules: right 1 of 2/);
  for (const way of ['fields', 'merged', 'unsure']) assert.match(lines, new RegExp(`${way}: not measured`));
});

test('browser answers have no time and no price; a recording has both, for the questions it was asked', () => {
  const ways = Object.fromEntries(['rules', 'fields', 'merged', 'unsure'].map((w) => [w, [rowOf('a', true), rowOf('b', w !== 'rules')]]));
  const res = { ways, why: new Map([['a', []], ['b', ['words']]]), readMs: [1, 2], unread: 0 };
  const bare = report('X', res).join('\n');
  assert.equal(bare.match(/time not measured; cost not measured/g).length, 3);
  assert.match(bare, /1 won, 0 lost/);
  const calls = new Map([['a', { ms: 400, usd: 0.001 }], ['b', { ms: 800, usd: 0.003 }]]);
  assert.equal(costOf('fields', ['a', 'b'], calls, res.why).usdPer1000, 2);
  assert.deepEqual([costOf('unsure', ['a', 'b'], calls, res.why).usdPer1000, costOf('unsure', ['a', 'b'], calls, res.why).ms], [1.5, [800]]);
  assert.equal(costOf('rules', ['a'], null, res.why).usdPer1000, 0);
  assert.match(unsureLines(ways.rules, res.why)[0], /1 of 2 sent on \(50\.0%\), holding 1 of the rules' 1 misses/);
});

test('the price comes from the real request and the shared price table', () => {
  const short = priceOf(cases, 'x'.repeat(100));
  const long = priceOf(cases, 'x'.repeat(8100));
  assert.equal(short.calls, 8);
  assert.ok(long.tokensIn > short.tokensIn + 1500 && long.usd > short.usd && long.usdMost > long.usd);
  assert.ok(ANSWER_TOKENS > 100 && ANSWER_TOKENS < 200);
  assert.equal(priceOf([], 'x').usdPer1000, 0);
});

test('a recording holds ids and fields, never a question, goes on where it stopped and mixes no sets', async () => {
  const out = join(dir, 'rec.jsonl');
  const sent = [];
  const opts = { set, text: 'Fill the fields.', out, key: 'k', maxUsd: 1, fetchImpl: gemini(sent), log: () => {} };
  assert.equal((await record({ ...opts, cases: cases.slice(0, 3) })).n, 3);
  assert.equal((await record({ ...opts, cases })).n, 5);
  assert.equal(sent.length, 8);
  assert.ok(!/secret/i.test(readFileSync(out, 'utf8')));
  const back = recordedAnswers(out);
  assert.deepEqual([back.set, back.answers.size, back.answers.get('c7').act, back.calls.get('c7').in], ['made-up', 8, 'cost', 2000]);
  assert.ok(back.calls.get('c7').usd > 0);
  await assert.rejects(record({ ...opts, cases, set: { ...set, name: 'other' } }), /recording of "made-up"/);
});

test('the run stops before the money is spent, and after five failures in a row', async () => {
  const lines = [];
  const sent = [];
  const opts = { set, cases, text: 'Fill the fields.', key: 'k', log: (l) => lines.push(l) };
  const most = priceOf(cases.slice(0, 1), opts.text).usdMost;
  const r = await record({ ...opts, out: join(dir, 'cheap.jsonl'), maxUsd: most * 1.5, fetchImpl: gemini(sent) });
  assert.ok(r.n >= 1 && r.n < 8 && r.usd <= most * 1.5, String(r.n));
  assert.match(lines[0], /stopped at USD/);
  const bad = await record({ ...opts, out: join(dir, 'bad.jsonl'), maxUsd: 1, fetchImpl: gemini([], 400) });
  assert.equal(bad.n, 5);
  assert.match(lines.at(-1), /5 calls in a row failed/);
});

test('without --yes the command prints a price and sends nothing, and it never runs without a key', () => {
  const file = join(dir, 'prompt.txt');
  writeFileSync(file, 'Fill the fields.');
  const run = (args, env = {}) => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/eval/ask-reader.mjs', import.meta.url)), '--record', 'dev', '--prompt', file, '--out', join(dir, 'never.jsonl'), ...args], { encoding: 'utf8', env: { ...process.env, GEMINI_API_KEY: '', ...env } });
  const price = run([]);
  assert.equal(price.status, 0, price.stderr);
  assert.match(price.stdout, /calls to gemini-3\.5-flash-lite.*about USD/);
  assert.match(price.stdout, /Nothing was sent/);
  const noKey = run(['--yes']);
  assert.equal(noKey.status, 1);
  assert.match(noKey.stderr, /GEMINI_API_KEY is not set/);
});

test('dev is the only set whose questions may be printed', () => {
  assert.equal(loadSet('dev').held, false);
  const path = join(dir, 'set.json');
  writeFileSync(path, JSON.stringify({ cases }));
  assert.equal(loadSet(path).held, true);
});

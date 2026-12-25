// E1: the scorer that compares four ways of reading a question, and the paid
// recording the owner runs. The answers are made up and the calls are stand-ins.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANSWER_TOKENS, FREE_RPM, browserAnswers, costOf, exitCode, idsOfBatch, inOrder, limitOf, loadSet, priceOf, record, recordedAnswers, report, safeText, unsureLines } from '../scripts/eval/ask-reader.mjs';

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

// ---- the free tier ----------------------------------------------------------------------

const quota = (id, delay) => new Response(JSON.stringify({ error: { code: 429, message: 'quota https://generativelanguage.googleapis.com/?key=SECRETKEY', details: [
  { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: id }] },
  ...(delay ? [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: delay }] : [])] } }), { status: 429 });
/** A clock that only moves by waiting, and a provider that answers from a list first. */
function freeRun(out, answers = []) {
  const sent = []; const waits = []; const lines = []; let t = 0;
  const ok = gemini(sent);
  return {
    sent, waits, lines,
    opts: { set, cases, text: 'Fill the fields.', out: join(dir, out), key: 'SECRETKEY', free: true, log: (l) => lines.push(l), now: () => t, wait: async (ms) => { waits.push(ms); t += ms; }, fetchImpl: async (url, init) => { const next = answers.shift(); return next ? (sent.push(init), next) : ok(url, init); } },
  };
}

test('free: a minute limit is waited out for as long as Google says and is no failure', async () => {
  const f = freeRun('free-minute.jsonl', Array.from({ length: 4 }, () => quota('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', '34.2s')));
  const r = await record(f.opts);
  assert.deepEqual([r.n, r.have, r.of, r.stopped, f.sent.length], [8, 8, 8, null, 12]);
  assert.equal(f.waits.filter((w) => w === 35200).length, 4);
  // Eight a minute by itself: 7.5 seconds between two calls.
  assert.ok(f.waits.includes(60000 / FREE_RPM));
});

test('free: the day limit stops cleanly, and the next day asks only what is left', async () => {
  const one = freeRun('free-day.jsonl');
  const answers = [];
  one.opts.fetchImpl = async (url, init) => { if (one.sent.length === 3) { answers.push(1); return quota('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '20s'); } return gemini(one.sent)(url, init); };
  const r = await record(one.opts);
  assert.deepEqual([r.n, r.stopped, answers.length], [3, 'day', 1]);
  assert.match(one.lines.at(-1), /^DAY LIMIT: .*3 of 8 questions are done and saved, 5 to go.*after 9:00 tomorrow/);
  const two = freeRun('free-day.jsonl');
  const next = await record(two.opts);
  assert.deepEqual([next.n, next.have, next.stopped, two.sent.length], [5, 8, null, 5]);
  const file = readFileSync(two.opts.out, 'utf8');
  assert.equal(new Set(file.split('\n').filter(Boolean).slice(1).map((l) => JSON.parse(l).id)).size, 8);
  assert.ok(!/SECRETKEY|secret question|https?:/i.test(file) && !/SECRETKEY|https?:/.test([...one.lines, ...two.lines].join(' ')));
});

test('free: a limit that never lifts ends the run, and a failed call is asked again', async () => {
  const f = freeRun('free-stuck.jsonl', Array.from({ length: 20 }, () => new Response('{}', { status: 429 })));
  assert.equal((await record(f.opts)).stopped, 'day');
  assert.deepEqual(['day', 'failures', 'money', null].map(exitCode), [3, 2, 0, 0]);
  const down = freeRun('free-down.jsonl', Array.from({ length: 20 }, () => new Response('{}', { status: 400 })));
  assert.equal((await record(down.opts)).stopped, 'failures');
  assert.match(down.lines.at(-1), /^STOPPED: 5 calls in a row failed \(ai_error 400\)\. This is no day limit/);
  const bad = freeRun('free-bad.jsonl', [new Response('{}', { status: 400 })]);
  const first = await record(bad.opts);
  assert.deepEqual([first.n, first.kinds, (await record(freeRun('free-bad.jsonl').opts)).n], [7, { 'ai_error 400': 1 }, 1]);
});

test('one run file holds one model, and the model asked is the only one that answers', async () => {
  const f = freeRun('free-model.jsonl', [new Response('{}', { status: 404 })]);
  const urls = [];
  const inner = f.opts.fetchImpl;
  await record({ ...f.opts, cases: cases.slice(0, 2), model: 'gemini-3.1-flash-lite', fetchImpl: (url, init) => { urls.push(url); return inner(url, init); } });
  assert.ok(urls.length && urls.every((x) => x.includes('gemini-3.1-flash-lite')));
  await assert.rejects(record(f.opts), /recording with gemini-3\.1-flash-lite/);
  const v = freeRun('free-version.jsonl');
  await record({ ...v.opts, prompt: 3 });
  await assert.rejects(record({ ...v.opts, prompt: 4 }), /version 3 of the prompt/);
});

test('the kind of limit is read from its id alone, and an error text holds no key and no address', () => {
  assert.deepEqual(limitOf({ error: { details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }, { retryDelay: '7s' }] } }), { day: true, waitMs: 7000 });
  assert.deepEqual([limitOf(null), limitOf({ error: {} })], [{ day: false, waitMs: null }, { day: false, waitMs: null }]);
  assert.equal(safeText(new Error('failed https://x.googleapis.com/?key=abc with abc'), 'abc'), 'failed <address> with <key>');
});

test('the questions go in one fixed order with the languages in turn', () => {
  const list = ['en', 'nl', 'de'].flatMap((lang) => Array.from({ length: 10 }, (_, i) => ({ id: `${lang}-${i}`, lang })));
  const a = inOrder(list).map((c) => c.id);
  assert.deepEqual(a, inOrder([...list].reverse()).map((c) => c.id));
  assert.equal(new Set(a).size, 30);
  for (const lang of ['en', 'nl', 'de']) assert.equal(a.slice(0, 9).filter((id) => id.startsWith(lang)).length, 3);
  assert.notDeepEqual(a.filter((id) => id.startsWith('en')), list.slice(0, 10).map((c) => c.id));
});

test('--free prints how many calls, no paid cost, and takes only a model of the price list', () => {
  const file = join(dir, 'prompt.txt');
  writeFileSync(file, 'Fill the fields.');
  const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/eval/ask-reader.mjs', import.meta.url)), '--record', 'dev', '--free', '--prompt', file, '--out', join(dir, 'never.jsonl'), ...args], { encoding: 'utf8', env: { ...process.env, GEMINI_API_KEY: '' } });
  assert.match(run().stdout, /calls to gemini-3\.5-flash-lite for the whole set, 0 done[\s\S]*free tier, 0 paid[\s\S]*Nothing was sent/);
  assert.match(run('--model', 'gemini-nope').stderr, /not on the price list/);
});

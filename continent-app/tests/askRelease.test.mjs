// a7 (ROADMAP E6): a sentence the traveller has read is never taken back,
// changed or moved. Checked on 10,000 made-up streams and through writeAnswer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRelease } from '../src/lib/ask/release.js';
import { writeAnswer } from '../src/lib/ask/generate.js';
import { WITHDRAW } from '../src/lib/ask/verify.js';

// Seeded, so a failing stream can be made again (mulberry32).
function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const rising = (list) => list.every((s, i) => i === 0 || !s.rank || !list[i - 1].rank || s.rank > list[i - 1].rank);
const stream = (rand) => Array.from({ length: Math.floor(rand() * 9) }, (_, i) => {
  const ok = rand() > 0.25;
  return { text: `s${i}`, cites: [1], ok, why: ok ? [] : ['figure:8'], rank: rand() < 0.5 ? Math.ceil(rand() * 4) : 0 };
});

test('10,000 streams: what was shown stays, in order, and only checked sentences show', () => {
  const rand = rng(20261224);
  let kept = 0;
  let before = 0;
  for (let n = 0; n < 10000; n++) {
    const sent = stream(rand);
    const rel = createRelease({ order: rising });
    const seen = [];
    for (const s of sent) seen.push(...rel.push(s));
    const live = [...seen];
    const end = rel.end();
    seen.push(...end.released);
    assert.deepEqual(end.all, seen, `stream ${n}`);
    assert.deepEqual(seen.slice(0, live.length), live, `stream ${n}`);
    assert.ok(seen.length <= 3 && seen.every((s) => s.ok) && rising(seen), `stream ${n}`);
    // In the order they were written, and nothing twice.
    const at = seen.map((s) => sent.indexOf(s));
    assert.ok(at.every((v, i) => i === 0 || v > at[i - 1]), `stream ${n}`);
    assert.equal(end.state === 'withdrawn', seen.length === 0);
    // The rule it replaces: all or nothing, judged at the end.
    const good = sent.filter((s) => s.ok);
    const old = good.length && (sent.length - good.length) / sent.length <= WITHDRAW && rising(good) ? Math.min(3, good.length) : 0;
    if (old) before++;
    if (seen.length) kept++;
  }
  assert.ok(kept > before, `answers with at least one sentence: ${kept} now, ${before} before`);
});

test('the waiting part earns its place or stays out', () => {
  const S = (ok, i) => ({ text: `s${i}`, cites: [1], ok, why: ok ? [] : ['place:X'] });
  const run = (flags, opts) => {
    const rel = createRelease(opts);
    const live = flags.flatMap((ok, i) => rel.push(S(ok, i)));
    const end = rel.end();
    return [live.length, end.all.length, end.state, end.leftOut];
  };
  assert.deepEqual(run([true, true, true]), [3, 3, 'done', 0]);
  assert.deepEqual(run([true, false, true]), [1, 1, 'partial', 2]);
  assert.deepEqual(run([false, true, true]), [0, 0, 'withdrawn', 3]);
  assert.deepEqual(run([false, true, true, true]), [0, 3, 'done', 0], 'one in four failed: the other three show at the end');
  assert.deepEqual(run([]), [0, 0, 'withdrawn', 0]);
  assert.deepEqual(run([true, true, true, false, false]), [3, 3, 'done', 0], 'what fails after the third sentence was never going to show');
});

const PACK = {
  v: 1, lang: 'en', question: 'Where is it warm in May?', places: [{ id: 'a', city: 'Seville' }, { id: 'b', city: 'Malaga' }],
  notes: [{ n: 1, kind: 'fact', destId: 'a', text: 'Seville. 27 degrees in May.' }, { n: 2, kind: 'fact', destId: 'b', text: 'Malaga. 24 degrees in May.' }],
};
const device = (pieces, fail = false) => ({
  isReady: () => true,
  generate: async ({ onToken }) => { for (const p of pieces) onToken(p); if (fail) throw new Error('line gone'); },
});
const ask = (pieces, opts = {}, fail = false) => {
  const seen = [];
  return writeAnswer(PACK, {
    cards: PACK.places, type: 'find', onDevice: device(pieces, fail), onSentence: (s) => seen.push(s.text), ...opts,
  }).then((r) => ({ ...r, seen }));
};

test('writeAnswer, steady: a text that goes wrong keeps what was read', async () => {
  const text = ['Seville has 27 degrees in May [1]. ', 'Malaga has 99 degrees [2]. ', 'Malaga has 24 degrees in May [2].'];
  const old = await ask(text);
  assert.equal(old.state, 'withdrawn');
  assert.deepEqual(old.sentences, []);
  const now = await ask(text, { steady: true });
  assert.equal(now.state, 'partial');
  assert.deepEqual(now.sentences.map((s) => s.text), now.seen);
  assert.deepEqual(now.seen, ['Seville has 27 degrees in May.']);
  assert.equal(now.leftOut, 2);
});

test('writeAnswer, steady: a second place out of the cards\' order waits, the first stays', async () => {
  const text = ['Malaga has 24 degrees in May [2]. ', 'Seville has 27 degrees in May [1].'];
  assert.equal((await ask(text)).reordered, true);
  const now = await ask(text, { steady: true });
  assert.deepEqual(now.seen, ['Malaga has 24 degrees in May.']);
  assert.equal(now.reordered, true);
});

test('a broken line never closes half a sentence', async () => {
  // "from 2" of "from 27": closed with a full stop it would read as a fact.
  for (const steady of [false, true]) {
    const r = await ask(['Seville has 27 degrees in May [1]. ', 'In May it is [1] 2'], { steady }, true);
    assert.deepEqual(r.seen, ['Seville has 27 degrees in May.'], String(steady));
    assert.equal(r.state, 'done');
  }
});

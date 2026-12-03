// K1 Friends: the delayed commit behind every Undo that cannot be reversed
// (src/together/pending.js). Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPending, PENDING_MS } from '../src/together/pending.js';

function clock() {
  const timers = new Map();
  let id = 0;
  return {
    setTimer: (fn, ms) => { id += 1; timers.set(id, { fn, ms }); return id; },
    clearTimer: (i) => timers.delete(i),
    fire: () => { const all = [...timers.values()]; timers.clear(); all.forEach((t) => t.fn()); },
    count: () => timers.size,
    lastMs: () => [...timers.values()].pop()?.ms,
  };
}

test('hold hides at once, shows the line and runs nothing until the line ends', async () => {
  const c = clock();
  const calls = [];
  const p = createPending({ ...c });
  p.hold('req-lea', () => calls.push('lea'), 'Léa declined');
  assert.equal(p.isHidden('req-lea'), true);
  assert.equal(p.snapshot().line.text, 'Léa declined');
  assert.deepEqual(calls, []);
  assert.equal(c.lastMs(), PENDING_MS);
  c.fire();
  await Promise.resolve();
  assert.deepEqual(calls, ['lea']);
  assert.equal(p.snapshot().line, null, 'the line ends with the commit');
  assert.equal(p.isHidden('req-lea'), true, 'the item stays gone');
});

test('Undo brings the item back and never sends the call', () => {
  const c = clock();
  const calls = [];
  const p = createPending({ ...c });
  p.hold('cost-1', () => calls.push('x'), 'Cost deleted');
  p.undo();
  assert.equal(p.isHidden('cost-1'), false);
  assert.equal(p.snapshot().line, null);
  assert.equal(c.count(), 0, 'the timer is cleared');
  c.fire();
  assert.deepEqual(calls, []);
});

test('a second hold commits the first: one line, one pending call', async () => {
  const c = clock();
  const calls = [];
  const p = createPending({ ...c });
  p.hold('a', () => calls.push('a'), 'A removed');
  await p.hold('b', () => calls.push('b'), 'B removed');
  assert.deepEqual(calls, ['a']);
  assert.equal(p.snapshot().line.key, 'b');
  assert.equal(c.count(), 1);
  p.undo();
  assert.equal(p.isHidden('a'), true);
  assert.equal(p.isHidden('b'), false);
});

test('flush (pagehide, hidden, unmount) runs the held call now', async () => {
  const c = clock();
  const calls = [];
  const p = createPending({ ...c });
  p.hold('a', () => calls.push('a'), 'A removed');
  await p.flush();
  assert.deepEqual(calls, ['a']);
  assert.equal(c.count(), 0);
  await p.flush();
  assert.deepEqual(calls, ['a'], 'nothing runs twice');
});

test('a failed call brings the item back with the failed line', async () => {
  const c = clock();
  const p = createPending({ ...c });
  p.hold('a', () => Promise.reject(new Error('offline')), 'A removed', 'Could not remove A');
  await p.flush();
  assert.equal(p.isHidden('a'), false);
  assert.deepEqual(p.snapshot().line, { key: 'a', text: 'Could not remove A', failed: true });
  await p.dismiss();
  assert.equal(p.snapshot().line, null);
});

test('a call that throws at once is a failure too', async () => {
  const c = clock();
  const p = createPending({ ...c });
  p.hold('a', () => { throw new Error('no'); }, 'A removed', 'failed');
  await p.flush();
  assert.equal(p.isHidden('a'), false);
  assert.equal(p.snapshot().line.failed, true);
});

test('example mode sends nothing; the item stays hidden', async () => {
  const c = clock();
  const calls = [];
  const p = createPending({ ...c, send: false });
  p.hold('a', () => calls.push('a'), 'A removed');
  c.fire();
  await p.flush();
  assert.deepEqual(calls, []);
  assert.equal(p.isHidden('a'), true);
});

test('every change is told to the screen', () => {
  const c = clock();
  const seen = [];
  const p = createPending({ ...c, onChange: (s) => seen.push([...s.hidden].join(',')) });
  p.hold('a', () => {}, 'A');
  p.undo();
  assert.deepEqual(seen, ['a', '']);
});

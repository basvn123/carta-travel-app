// K1 trip overview, phase 5a: the Kosten tab's pure parts (planner/trip/costs/costsOverview.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  splitCents, trailShare, rowsByDay, lineCategory, spendByCategory, bubbleLayout, dayHeading,
} from '../src/planner/trip/costs/costsOverview.js';

test('the figure splits off its cents, a whole figure stays whole', () => {
  assert.deepEqual(splitCents('€ 384,10'), ['€ 384', ',10']);
  assert.deepEqual(splitCents('€384.10'), ['€384', '.10']);
  assert.deepEqual(splitCents('€ 1.702'), ['€ 1.702', '']);
  assert.deepEqual(splitCents('384,10 €'), ['384', ',10 €']);
});

test('the trail share stays between 0 and 1', () => {
  assert.equal(trailShare(38410, 170200), 38410 / 170200);
  assert.equal(trailShare(300000, 170200), 1);
  assert.equal(trailShare(100, null), 0);
  assert.equal(trailShare(100, 0), 0);
});

test('rows group by day in their order, each day with its total', () => {
  const rows = [
    { id: '3', day: '2026-12-10', cents: 5800 }, { id: '2', day: '2026-12-10', cents: 1200 },
    { id: '1', day: '2026-12-09', cents: 9600 },
  ];
  const days = rowsByDay(rows);
  assert.deepEqual(days.map((d) => [d.day, d.rows.length, d.cents]), [['2026-12-10', 2, 7000], ['2026-12-09', 1, 9600]]);
});

test('the line just saved is the first line of the first day', () => {
  const rows = [
    { id: '3', day: '2026-12-10', cents: 5800 }, { id: '2', day: '2026-12-10', cents: 1200 },
    { id: '1', day: '2026-12-09', cents: 9600 },
  ];
  const days = rowsByDay(rows, (r) => r.id === '1');
  assert.deepEqual(days.map((d) => d.rows.map((r) => r.id)), [['1'], ['3', '2']]);
  const same = rowsByDay(rows, (r) => r.id === '2');
  assert.deepEqual(same.map((d) => d.rows.map((r) => r.id)), [['2', '3'], ['1']]);
});

test('paid lines count under their category, largest first, shares add to one', () => {
  assert.equal(lineCategory('cat:food'), 'food');
  assert.equal(lineCategory('stay:LIS'), 'stay');
  assert.equal(lineCategory('travel'), 'travel');
  assert.equal(lineCategory('around'), 'transport');
  const cats = spendByCategory([
    { key: 'cat:food', paidCents: 25160 }, { key: 'food', paidCents: 1000 }, { key: 'cat:activities', paidCents: 8000 },
    { key: 'cat:transport', paidCents: 4400 }, { key: 'cat:other', paidCents: 850 }, { key: 'cat:other', paidCents: 0 },
  ]);
  assert.deepEqual(cats.map((c) => [c.cat, c.cents]), [['food', 26160], ['activities', 8000], ['transport', 4400], ['other', 850]]);
  assert.ok(Math.abs(cats.reduce((n, c) => n + c.share, 0) - 1) < 1e-9);
});

test('bubbles: area by amount, inside the box, no two overlap, a small one gets its words beside it', () => {
  const items = spendByCategory([
    { key: 'cat:food', paidCents: 25160 }, { key: 'cat:activities', paidCents: 8000 },
    { key: 'cat:transport', paidCents: 4400 }, { key: 'cat:other', paidCents: 850 },
  ]);
  for (const w of [320, 354, 600]) {
    const laid = bubbleLayout(items, { w, h: 178 });
    assert.equal(laid.length, 4, `w ${w}`);
    laid.forEach((b) => {
      assert.ok(b.x - b.r >= 0 && b.x + b.r <= w + 1e-6 && b.y - b.r >= 0 && b.y + b.r <= 178 + 1e-6, `inside at ${w}`);
      if (b.label) assert.ok(b.label.x >= 0 && b.label.x + b.label.w <= w, `label inside at ${w}`);
    });
    for (let i = 0; i < laid.length; i += 1) {
      for (let j = i + 1; j < laid.length; j += 1) {
        const a = laid[i]; const c = laid[j];
        assert.ok(Math.hypot(a.x - c.x, a.y - c.y) >= a.r + c.r, `${a.cat} and ${c.cat} overlap at ${w}`);
      }
    }
    // Areas follow the amounts (the smallest is held at a minimum size).
    const [f, act] = laid;
    assert.ok(Math.abs((f.r * f.r) / (act.r * act.r) - 25160 / 8000) < 0.01);
    assert.ok(laid[3].label, 'the smallest carries its words outside');
  }
  assert.deepEqual(bubbleLayout([], { w: 300, h: 178 }), []);
});

test('a day heading says today by name, another day by its weekday', () => {
  const t = (k) => ({ 'sp.tabToday': 'Vandaag' }[k] || k);
  const today = dayHeading('2026-12-10', '2026-12-10', 'nl', t);
  assert.equal(today.label, 'Vandaag');
  assert.match(today.sub, /10 dec/);
  const wed = dayHeading('2026-12-09', '2026-12-10', 'nl', t);
  assert.equal(wed.label, 'Woensdag');
  assert.match(wed.sub, /^9 dec/);
});

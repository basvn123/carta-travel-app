// Your Europe's statistics (K1, owner 2026-12-10, comp v2 B): the figures the
// Statistics sheet and its row read, for every year filter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { busiestYear, costView } from '../src/lib/europeStats.js';

const trips = [
  { id: 'cph', title: 'Copenhagen', year: 2025, nights: 7, spendPP: 637, spendByCat: { stay: 406, food: 182, other: 49 } },
  { id: 'opo', title: 'Porto', year: 2025, nights: 6, spendPP: 384, spendByCat: { stay: 216, food: 132, other: 36 } },
  { id: 'brg', title: 'Bergen', year: 2024, nights: 5, spendPP: 430, spendByCat: { stay: 270, food: 120, flights: 25, transport: 10, activities: 5 } },
];

test('all years: dearest a day first, the plain average, the dearest picked', () => {
  const v = costView({ trips, per: 'day' });
  assert.deepEqual(v.rows.map((r) => r.x.id), ['cph', 'brg', 'opo']);
  assert.equal(Math.round(v.avg), Math.round((91 + 86 + 64) / 3));
  assert.equal(v.sel.x.id, 'cph');
  assert.equal(v.dv, 91 - 80);
});

test('the parts are whole euros that add up to the trip\'s figure', () => {
  for (const per of ['day', 'trip']) {
    for (const t of trips) {
      const v = costView({ trips, per, pick: t.id });
      assert.equal(v.parts.reduce((s, p) => s + p.e, 0), Math.round(v.sel.v), `${t.id} ${per}`);
      assert.ok(v.parts.length <= 3);
    }
  }
});

test('more than three parts: the two largest named ones and the rest as Other', () => {
  const v = costView({ trips, per: 'trip', pick: 'brg' });
  assert.deepEqual(v.parts.map((p) => p.cat), ['stay', 'food', 'other']);
  assert.equal(v.parts[2].e, 40);
});

test('a picked year keeps only its trips; a year without spending gives no rows', () => {
  const y = costView({ trips, year: 2025, per: 'day' });
  assert.deepEqual(y.rows.map((r) => r.x.id), ['cph', 'opo']);
  assert.equal(Math.round(y.avg), Math.round((91 + 64) / 2));
  const none = costView({ trips, year: 2026, per: 'day' });
  assert.deepEqual(none, { rows: [], avg: null, sel: null, dv: 0, parts: [] });
  // A pick from another year falls back to that year's dearest.
  assert.equal(costView({ trips, year: 2024, pick: 'cph' }).sel.x.id, 'brg');
});

test('the busiest year, a tie to the later one', () => {
  assert.equal(busiestYear([{ year: 2022, nights: 10 }, { year: 2023, nights: 25 }, { year: 2024, nights: 7 }]), 2023);
  assert.equal(busiestYear([{ year: 2022, nights: 9 }, { year: 2023, nights: 9 }]), 2023);
  assert.equal(busiestYear([]), null);
});

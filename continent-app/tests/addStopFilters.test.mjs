// K1 owner's answer 10: Add a stop's Saved, Nearby and Ideas filters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADD_FILTERS, ADD_MORE_PICKS, nearFrom, nearbyRows } from '../src/planner/addStopFilters.js';

const dist = (a, b, c, d) => Math.hypot(c - a, d - b) * 100;
const items = [{ lat: 0, lon: 0 }, { lat: 1, lon: 1 }, { name: 'no coords' }];

test('the three filters, and every older pick behind More', () => {
  assert.deepEqual(ADD_FILTERS, ['saved', 'nearby', 'all']);
  assert.deepEqual(ADD_MORE_PICKS, ['sight', 'nature', 'active', 'top']);
});

test('Nearby measures from the day\'s last stop with coordinates, else the town centre', () => {
  assert.deepEqual(nearFrom([0, 1], items, { lat: 5, lon: 5 }), { lat: 1, lon: 1 });
  assert.deepEqual(nearFrom([0, 2], items, { lat: 5, lon: 5 }), { lat: 0, lon: 0 });
  assert.deepEqual(nearFrom([], items, { lat: 5, lon: 5 }), { lat: 5, lon: 5 });
  assert.equal(nearFrom([], items, null), null);
});

test('Nearby sorts closest first, each place once, skips places without coordinates', () => {
  const a = { idx: 1, item: { lat: 0, lon: 0.3 } };
  const b = { idx: 2, item: { lat: 0, lon: 0.1 } };
  const c = { idx: 3, item: { name: 'x' } };
  const rows = nearbyRows([[a], [b, c, a]], { lat: 0, lon: 0 }, dist);
  assert.deepEqual(rows.map((r) => r.idx), [2, 1]);
  assert.ok(Math.abs(rows[0].km - 10) < 1e-9);
  assert.deepEqual(nearbyRows([[a]], null, dist), []);
});

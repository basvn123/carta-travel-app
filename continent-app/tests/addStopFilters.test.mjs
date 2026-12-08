// K1 owner's answer 10: Add a stop's Saved, Nearby and Ideas filters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADD_FILTERS, ADD_MORE_PICKS, nearFrom, nearbyRows, openingPick, rowFacts, nearIsStop, ROW_WALK_MAX_KM } from '../src/planner/addStopFilters.js';
import { prefsAfterAiUndo } from '../src/planner/days/aiUndo.js';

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

// K1, the Fable judgement of the days (fixes 2, 4 and 5).
test('Add a stop opens on Saved when the town has saved places, else Ideas; a pick made stays', () => {
  assert.equal(openingPick(null, 2), 'saved');
  assert.equal(openingPick(null, 0), 'all');
  assert.equal(openingPick('nearby', 2), 'nearby');
  assert.equal(openingPick('all', 2), 'all');
});

test('a row says a price only where the data has one, and a walk only from a stop on the day', () => {
  const place = { lat: 0, lon: 0.01 };
  const walk = (km) => Math.round(km * 13);
  const from = { lat: 0, lon: 0 };
  assert.deepEqual(rowFacts(place, { from, fromStop: true, distKm: dist, walkMin: walk, ticket: { kind: 'known', eur: 12 } }),
    { price: { eur: 12 }, km: 1, walkMin: 13 });
  assert.deepEqual(rowFacts(place, { from, fromStop: true, distKm: dist, walkMin: walk, ticket: { kind: 'free' } }).price, { free: true });
  // No fee known, or a fee without a price: no price word at all.
  assert.equal(rowFacts(place, { ticket: { kind: 'none' } }).price, null);
  assert.equal(rowFacts(place, { ticket: { kind: 'unknown' } }).price, null);
  // From the town centre (an empty day) there is the km, never a walk time.
  assert.deepEqual(rowFacts(place, { from, fromStop: false, distKm: dist, walkMin: walk }), { price: null, km: 1, walkMin: null });
  // A far place reads as its km.
  const far = rowFacts({ lat: 0, lon: 0.2 }, { from, fromStop: true, distKm: dist, walkMin: walk });
  assert.ok(far.km > ROW_WALK_MAX_KM);
  assert.equal(far.walkMin, null);
  // No coordinates: nothing about distance.
  assert.deepEqual(rowFacts({ name: 'x' }, { from, fromStop: true, distKm: dist, walkMin: walk }), { price: null, km: null, walkMin: null });
});

test('the walk is from a stop only when the day has one with coordinates', () => {
  assert.equal(nearIsStop([0], items), true);
  assert.equal(nearIsStop([2], items), false);
  assert.equal(nearIsStop([], items), false);
});

test('Undo after "Add to Day n" puts the answer card and the route mode back, and keeps the rest', () => {
  const before = { routeMode: 'auto', dayPace: { '0-0': 'slow' }, aiPlans: { '0-1': { summary: 'old' } } };
  const cur = { routeMode: 'manual', dayPace: { '0-0': 'fast' }, aiPlans: { '0-1': { summary: 'old' }, '0-0': { summary: 'new' } } };
  assert.deepEqual(prefsAfterAiUndo(cur, before, '0-0'), { routeMode: 'auto', dayPace: { '0-0': 'fast' }, aiPlans: { '0-1': { summary: 'old' } } });
  // An earlier answer on the same day comes back.
  const had = { aiPlans: { '0-0': { summary: 'first' } } };
  assert.deepEqual(prefsAfterAiUndo(cur, had, '0-0').aiPlans['0-0'], { summary: 'first' });
  assert.equal('routeMode' in prefsAfterAiUndo(cur, had, '0-0'), false);
  // No prefs before the answer: none of its marks stay.
  assert.deepEqual(prefsAfterAiUndo({ routeMode: 'manual', aiPlans: { k: {} } }, null, 'k'), { aiPlans: {} });
});

// K1 round 2 (L11, L12): the trip kit's rules as data: the Paklijst's
// progress, who packs a row, the tips deck's chips and kept tips, and that
// the packing list and the kept tips survive a read of the extras.
// Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.window = globalThis.window || {};
globalThis.window.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => store.delete(k),
};
globalThis.localStorage = globalThis.window.localStorage;

const { packStats, nextWho, packRow, dropTildes, tipCats, toggleKept, bookingKind } = await import('../src/planner/trip/tripKit.js');
const { loadTripExtras, persistTripExtras } = await import('../src/planner/dayPlanStore.js');

test('packing progress: done, total and the rounded share', () => {
  assert.deepEqual(packStats([]), { done: 0, total: 0, pct: 0 });
  assert.deepEqual(packStats([{ done: true }, { done: false }, { done: true }]), { done: 2, total: 3, pct: 67 });
  assert.deepEqual(packStats(null), { done: 0, total: 0, pct: 0 });
});

test('a face tap goes nobody, each of the crew, nobody', () => {
  const ids = ['me', 'p0', 'p1'];
  assert.equal(nextWho(null, ids), 'me');
  assert.equal(nextWho('me', ids), 'p0');
  assert.equal(nextWho('p1', ids), null);
  assert.equal(nextWho('p7', ids), null);
  assert.equal(nextWho(null, []), null);
});

test('a new row is trimmed and an empty one is nothing', () => {
  assert.deepEqual(packRow('  Zonnebrand ', 2, 100), { id: '100-2', text: 'Zonnebrand', done: false });
  assert.equal(packRow('   '), null);
});

test('no tilde before a figure or a price (rule V4)', () => {
  assert.equal(dropTildes('Tolls ~€7/100 km, ~25% less'), 'Tolls €7/100 km, 25% less');
  assert.equal(dropTildes('pay the ~ 1 EUR fee'), 'pay the 1 EUR fee');
  assert.equal(dropTildes('a ~ wave'), 'a ~ wave');
});

test('the chips are the categories that have tips, in order', () => {
  assert.deepEqual(tipCats([{ cat: 'food' }, { cat: 'transport' }, { cat: 'food' }, {}]), ['food', 'transport']);
});

test('a kept tip toggles, never twice', () => {
  assert.deepEqual(toggleKept(['a'], 'b'), ['a', 'b']);
  assert.deepEqual(toggleKept(['a', 'b'], 'a'), ['b']);
  assert.deepEqual(toggleKept(undefined, 'a'), ['a']);
});

test('a booking row says its kind by its key', () => {
  assert.equal(bookingKind('flight-out'), 'flight');
  assert.equal(bookingKind('stay-2'), 'stay');
  assert.equal(bookingKind('leg-0'), 'leg');
  assert.equal(bookingKind('car'), 'car');
  assert.equal(bookingKind('custom:123'), 'other');
});

test('the packing list with its packers and the kept tips survive a read', () => {
  persistTripExtras('kit1', {
    ...loadTripExtras('kit1'),
    checklist: [{ id: 'a', text: 'Paspoort', done: true, who: 'p0' }, { id: 'b', text: 'Regenjas', done: false }],
    savedTips: ['PT-best', 7, 'pt-multibanco'],
  });
  const ex = loadTripExtras('kit1');
  assert.equal(ex.checklist[0].who, 'p0');
  assert.equal(ex.checklist[1].who, undefined);
  assert.deepEqual(ex.savedTips, ['PT-best', 'pt-multibanco']);
  assert.deepEqual(loadTripExtras('none').savedTips, []);
});

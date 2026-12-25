// D10 (2026-12-25): a price saved before Viantra changed how it prices beds is
// never compared with today's, so our own correction does not read as a market
// fall or rise (lib/price/stayMethod.js, rule stay.method). Before the bed
// files are in, a figure stands on the older block and compares with nothing.
// Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const { stayMethod, sameMethod } = await import('../src/lib/price/stayMethod.js');
const { rule } = await import('../src/lib/price/config.js');
const { setStayRecords, staysDataVersion } = await import('../src/lib/staysData.js');
const { planBedOf, planBedNudge } = await import('../src/lib/myTrips.js');
const { noteSaved, loadSavedLists, mergeSavedLists, priceChange } = await import('../src/lib/savedLists.js');
const { findDrops } = await import('../src/lib/priceDrop.js');

const NOW = rule('stay.method');
const trip = (planBed) => ({ stops: [{ destination_id: 'LIS', choices: { planBed } }] });

// First, since it needs a page whose bed files are not in yet.
test('before the bed files are in, a price is saved without a method and compares with nothing', () => {
  assert.equal(staysDataVersion(), 0);
  assert.equal(stayMethod(), null);
  assert.equal(sameMethod({ method: NOW }), false);
  assert.equal(sameMethod({}), false, 'none on both sides is no match');
  assert.deepEqual(planBedOf({ accom: { per_night: 60 } }, '2026-12-25'), { night: 60, at: '2026-12-25' });
  noteSaved('dest:LIS', 80, 1000);
  assert.deepEqual(loadSavedLists().meta['dest:LIS'], { at: 1000, eur: 80 });
  assert.equal(priceChange({ eur: 80, method: NOW }, 60), null);
  assert.deepEqual(planBedNudge(trip({ night: 60, method: NOW }), [40]), { stored: false, nudge: null });
});

test('with them in, the next save writes the method', () => {
  setStayRecords({});
  assert.equal(stayMethod(), NOW);
  assert.equal(stayMethod(0), null, 'figures priced before the files stay without one');
  assert.equal(planBedOf({ accom: { per_night: 60 } }, '2026-12-25').method, NOW);
  noteSaved('dest:LIS', 80, 2000);
  assert.equal(loadSavedLists().meta['dest:LIS'].method, NOW);
  noteSaved('trail:PT/x', null, 2000);
  assert.equal(loadSavedLists().meta['trail:PT/x'].method, undefined, 'no price, no method');
});

test('a trip saved without a method, or with an older one, gets no nudge; the same method does', () => {
  for (const old of [{ night: 60 }, { night: 60, method: NOW - 1 }]) {
    assert.deepEqual(planBedNudge(trip(old), [40]), { stored: false, nudge: null });
  }
  assert.equal(planBedNudge(trip({ night: 60, method: NOW }), [40]).nudge.destId, 'LIS');
});

test('a saved place shows no fall, no rise and no mail over a correction of ours', () => {
  for (const old of [{ eur: 90 }, { eur: 90, method: NOW - 1 }]) {
    assert.equal(priceChange(old, 60), null);
    assert.equal(priceChange(old, 120), null);
  }
  assert.equal(priceChange({ eur: 90, method: NOW }, 60).diff, -30);
  const drops = (m) => findDrops({ favorites: ['dest:LIS'], meta: { 'dest:LIS': m }, priceOf: () => 60, nameOf: () => 'Lisbon' });
  assert.equal(drops({ eur: 90 }).length, 0);
  assert.equal(drops({ eur: 90, method: NOW }).length, 1);
});

test('two devices: the method travels with the price it belongs to', () => {
  const first = { lists: [], meta: { 'dest:LIS': { at: 10, eur: 90 } } };
  const later = { lists: [], meta: { 'dest:LIS': { at: 50, eur: 70, method: NOW } } };
  assert.deepEqual(mergeSavedLists(later, first).meta['dest:LIS'], { at: 10, eur: 90 });
  assert.equal(mergeSavedLists(first, { lists: [], meta: { 'dest:LIS': { at: 5, eur: 70, method: NOW } } }).meta['dest:LIS'].method, NOW);
});

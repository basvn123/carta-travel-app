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
const { loadStaysFor, setStayRecords, stayRecord, staysDataVersion } = await import('../src/lib/staysData.js');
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

// A slow line: two countries land, are published, and the third comes 400 ms later. Until then a place of
// the third still shows the older block's price, which must not be stored as priced today's way.
const land = (late) => {
  globalThis.fetch = async (url) => {
    const cc = String(url).match(/\/([A-Z]{2})\.json/)[1];
    if (cc === 'FR') await late();
    return { ok: cc !== 'XX', status: cc === 'XX' ? 500 : 200, headers: { get: () => 'application/json' }, json: async () => ({ built: '2026-12-25', dests: { [`${cc}1`]: { m: [1] } } }) };
  };
};
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

test('a country that failed leaves the visit without a method', async () => {
  land(async () => {});
  await loadStaysFor({ a: { iso2: 'IT' }, b: { iso2: 'XX' } });
  assert.ok(stayRecord('IT1'), 'its files are used all the same');
  assert.equal(stayMethod(), null);
});

test('while one country is still on its way, no price gets a method; with the last one in, it does', async () => {
  land(() => wait(700));
  const all = loadStaysFor({ a: { iso2: 'BE' }, b: { iso2: 'NL' }, c: { iso2: 'FR' } });
  await wait(500);
  const first = staysDataVersion();
  assert.ok(stayRecord('BE1') && !stayRecord('FR1'), 'the first batch is published');
  assert.equal(stayMethod(), null);
  await all;
  assert.ok(stayRecord('FR1'));
  assert.equal(stayMethod(), NOW);
  assert.equal(stayMethod(first), null, 'a figure priced at the first batch stays without one');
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

test('new bed files made another way are a correction too, and half old, half new compares with nothing', async () => {
  setStayRecords({}, 2);
  assert.equal(stayMethod(), NOW + 100);
  assert.equal(priceChange({ eur: 90, method: NOW }, 60), null, 'the data was rebuilt, no market moved');
  assert.equal(priceChange({ eur: 90, method: NOW + 100 }, 60).diff, -30);
  const [one, two] = [{ model: 2 }, {}];
  globalThis.fetch = async (url) => {
    const cc = String(url).match(/\/([A-Z]{2})\.json/)[1];
    return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({ built: '2026-12-26', ...(cc === 'PT' ? one : two), dests: { [`${cc}1`]: { m: [1] } } }) };
  };
  setStayRecords({});
  await loadStaysFor({ a: { iso2: 'PT' }, b: { iso2: 'ES' } });
  assert.equal(stayMethod(), null, 'one country from the new build, one from the old');
});

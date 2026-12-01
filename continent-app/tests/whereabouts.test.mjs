// K1 (reel tabs v2, Plan home): where the traveller is, for the plate.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveWhere, whereDiffers, locateQuietly, locatedPoint, setLocatedPoint, onLocatedPoint, _resetWhereaboutsForTest, WHERE_NEAR_KM,
} from '../src/lib/whereabouts.js';

const data = {
  destinations: {
    ghent: { city: 'Ghent', country: 'Belgium', iso2: 'BE', city_lat: 51.054, city_lon: 3.722 },
    brussels: { city: 'Brussels', country: 'Belgium', iso2: 'BE', city_lat: 50.846, city_lon: 4.352 },
    lisbon: { city: 'Lisbon', country: 'Portugal', iso2: 'PT', lat: 38.722, lon: -9.139 },
  },
};
const START = { name: 'Brussels', point: { lat: 50.85, lon: 4.35 } };

beforeEach(() => { _resetWhereaboutsForTest(); });

test('here: the device point, snapped to the nearest town', () => {
  const w = resolveWhere(START, data, { lat: 51.05, lon: 3.72 });
  assert.equal(w.kind, 'here');
  assert.equal(w.name, 'Ghent');
  assert.equal(w.country, 'Belgium');
  assert.equal(w.id, 'ghent');
  assert.deepEqual(w.point, { lat: 51.05, lon: 3.72 });
  assert.equal(whereDiffers(w, 'Brussels'), true);
  assert.equal(whereDiffers(w, 'ghent'), false);
});

test('start: Settings when nothing is located, with the town whose photo stands for it', () => {
  const w = resolveWhere(START, data, null);
  assert.equal(w.kind, 'start');
  assert.equal(w.name, 'Brussels');
  assert.equal(w.id, 'brussels');
  assert.equal(whereDiffers(w, 'Ghent'), false, 'only a located place differs');
  // A start with no point (a name only) still names itself.
  const bare = resolveWhere({ name: 'Antwerp', point: null }, data, null);
  assert.deepEqual([bare.kind, bare.name, bare.id], ['start', 'Antwerp', null]);
});

test('none: no start and no point', () => {
  assert.equal(resolveWhere({ name: '', point: null }, data, null).kind, 'none');
  assert.equal(resolveWhere(null, null, null).kind, 'none');
});

test('a far-away point is refused: the start stands', () => {
  // New York: the nearest catalogue town is far over the reach.
  const w = resolveWhere(START, data, { lat: 40.71, lon: -74.0 });
  assert.equal(w.kind, 'start');
  assert.equal(w.name, 'Brussels');
  assert.equal(resolveWhere({ name: '' }, data, { lat: 40.71, lon: -74.0 }).kind, 'none');
  assert.equal(WHERE_NEAR_KM, 250);
});

test('it never writes: the inputs are left as they came', () => {
  const start = Object.freeze({ name: 'Brussels', point: Object.freeze({ lat: 50.85, lon: 4.35 }) });
  const frozen = Object.freeze({ destinations: Object.freeze({ ...data.destinations }) });
  assert.doesNotThrow(() => resolveWhere(start, frozen, Object.freeze({ lat: 51.05, lon: 3.72 })));
});

test('the located point is one store that tells its listeners once per change', () => {
  let n = 0;
  const off = onLocatedPoint(() => { n += 1; });
  assert.equal(locatedPoint(), null);
  setLocatedPoint({ lat: 51, lon: 3.7 });
  setLocatedPoint({ lat: 51, lon: 3.7 });
  assert.equal(n, 1);
  assert.deepEqual(locatedPoint(), { lat: 51, lon: 3.7 });
  off();
});

function nav(state, calls) {
  return {
    permissions: { query: async () => ({ state }) },
    geolocation: { getCurrentPosition: (ok) => { calls.push('get'); ok({ coords: { latitude: 51.05, longitude: 3.72 } }); } },
  };
}

test('the device is asked only when location is already granted, and once', async () => {
  const calls = [];
  assert.equal(await locateQuietly(nav('prompt', calls)), false);
  assert.deepEqual(calls, [], 'a prompt state never calls getCurrentPosition');
  _resetWhereaboutsForTest();
  assert.equal(await locateQuietly(nav('denied', calls)), false);
  assert.deepEqual(calls, []);
  _resetWhereaboutsForTest();
  assert.equal(await locateQuietly(nav('granted', calls)), true);
  assert.deepEqual(calls, ['get']);
  assert.deepEqual(locatedPoint(), { lat: 51.05, lon: 3.72 });
  assert.equal(await locateQuietly(nav('granted', calls)), false, 'once per page load');
  assert.deepEqual(calls, ['get']);
});

test('no Permissions API: nothing is asked', async () => {
  const calls = [];
  const old = { geolocation: { getCurrentPosition: () => calls.push('get') } };
  assert.equal(await locateQuietly(old), false);
  assert.deepEqual(calls, []);
});

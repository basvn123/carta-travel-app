// K1 Plan round 2 (d03, the owner's follow-up 2026-12-16): the step a draft
// stands on is kept in the account too, so a signed-in traveller resumes at
// the same step on another device.
//   - mergePlaces: per slot the newer step wins; no time counts as oldest
//   - only the step's ids, a few flags and its time travel
//   - two devices through the account sync: the phone's step arrives on the
//     laptop; a newer step on the laptop goes back to the phone; the older
//     one never overwrites it
// Run: node --test tests/planPlaceSync.test.mjs (from continent-app/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPlaces, mergePlaces, placeOf, placesTime, rememberPlace, FLOW_PLACE_KEY } from '../src/planner/flow/flowMemory.js';
import { syncAccountThings } from '../src/auth/accountSync.js';
import { listTrips, startNewTrip } from '../src/planner/tripsStore.js';

test('the newer step wins per slot; a slot only one side has is kept', () => {
  const local = { opening: { screen: 'who', t: 100 }, trip: { phase: 'g:trips', t: 50 } };
  const remote = { opening: { screen: 'when', t: 200 } };
  assert.deepEqual(mergePlaces(local, remote), { opening: { screen: 'when', t: 200 }, trip: { phase: 'g:trips', t: 50 } });
  assert.deepEqual(mergePlaces(remote, local).opening.screen, 'when');
  // No time (a step kept before this change) is the oldest.
  assert.equal(mergePlaces({ opening: { screen: 'who' } }, { opening: { screen: 'from', t: 1 } }).opening.screen, 'from');
  assert.equal(mergePlaces(null, null), null);
  assert.equal(placesTime(local), 100);
});

test('only the step travels: unknown fields, long strings and empty slots are dropped', () => {
  const c = cleanPlaces({ opening: { screen: 'who', paused: true, trip: 'tr-1', note: 'my secret words', t: 7 }, trip: { walked: true } });
  assert.deepEqual(c, { opening: { screen: 'who', paused: true, t: 7 } });
  assert.equal(cleanPlaces({ opening: { screen: 'x'.repeat(80) } }), null);
});

function device(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}
function account() {
  const rows = new Map();
  return {
    async fetch(userId) { return [...rows.values()].filter((r) => r.user_id === userId).map((r) => ({ ...r })); },
    async upsert(list) { for (const r of list) rows.set(`${r.user_id}|${r.kind}|${r.item_id}`, { ...r }); },
    rows,
  };
}
const PD = 'carta.plannerDraft.v1';
const draft = JSON.stringify({ version: 2, settings: { answered: ['booked', 'who'], trip: { name: '', created: 0 } } });

test('a paused draft\'s step reaches another device through the account, and the newest step wins', async () => {
  const cloud = account();
  const U = 'user-u';
  // The phone: a draft paused on When, then a new empty trip open (the draft is listed, not open).
  const phone = device({ [PD]: draft });
  const id = listTrips(phone, 1000)[0].id;
  rememberPlace('opening', id, { screen: 'when', paused: true, t: 2000 }, phone);
  startNewTrip(phone, 3000);
  await syncAccountThings({ userId: U, storage: phone, cloud, now: 4000 });
  const row = [...cloud.rows.values()].find((r) => r.kind === 'trip' && r.item_id === id);
  assert.deepEqual(row.body.place, { opening: { screen: 'when', paused: true, t: 2000 } });
  // The phone's own record keeps no copy of the step in the trips list.
  assert.equal(JSON.parse(phone.getItem('carta.trips.v1')).trips.some((e) => e.place), false);

  // The laptop signs in: the draft arrives with its step.
  const laptop = device();
  await syncAccountThings({ userId: U, storage: laptop, cloud, now: 5000 });
  assert.deepEqual(placeOf(id, laptop), { where: 'opening', at: 'when', paused: true, tellRun: false });

  // The laptop walks on to From; the phone gets the newer step.
  rememberPlace('opening', id, { screen: 'from', paused: true, t: 6000 }, laptop);
  await syncAccountThings({ userId: U, storage: laptop, cloud, now: 6100 });
  await syncAccountThings({ userId: U, storage: phone, cloud, now: 6200 });
  assert.equal(placeOf(id, phone).at, 'from');

  // An older step never wins back: the phone still holds From after another round.
  // (a device whose clock or copy is behind sends an older step)
  const all = JSON.parse(laptop.getItem(FLOW_PLACE_KEY));
  all[id].opening = { screen: 'who', paused: true, t: 1, trip: id };
  laptop.setItem(FLOW_PLACE_KEY, JSON.stringify(all));
  await syncAccountThings({ userId: U, storage: laptop, cloud, now: 6900 });
  await syncAccountThings({ userId: U, storage: phone, cloud, now: 7000 });
  assert.equal(placeOf(id, phone).at, 'from');
  // The rounds settle on the newest step everywhere, then push nothing.
  await syncAccountThings({ userId: U, storage: laptop, cloud, now: 7100 });
  await syncAccountThings({ userId: U, storage: phone, cloud, now: 7200 });
  await syncAccountThings({ userId: U, storage: laptop, cloud, now: 7300 });
  assert.equal(placeOf(id, laptop).at, 'from');
  const again = await syncAccountThings({ userId: U, storage: phone, cloud, now: 7400 });
  assert.equal(again.pushed, 0);
});

test('signed out, the step stays on the device as before', () => {
  const phone = device();
  rememberPlace('opening', 'tr-x', { screen: 'who', paused: true }, phone);
  assert.equal(placeOf('tr-x', phone).at, 'who');
  assert.ok(JSON.parse(phone.getItem(FLOW_PLACE_KEY))['tr-x'].opening.t > 0, 'every step carries its time');
});

// D15: a saved trip, list, day plan or share link that names a retired page
// opens on the kept one, and nothing the traveller entered is lost: dates,
// notes, typed prices, bookings, day picks and added places.
// Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { settlePlaces, stayMoves } from '../src/lib/placeSettle.js';
import { ownStayKeys } from '../src/lib/plan/ownStays.js';
import { settleDevice } from '../src/lib/placeBoot.js';
import { encodeTripShare, decodeTripShare, encodeDayShare, decodeDayShare } from '../src/lib/shareLink.js';
import { ADAPTERS, SYNC_KEY, hashBody, syncAccountThings } from '../src/auth/accountSync.js';
import { carryMarks } from '../src/auth/settledMarks.js';
import { listTrips, startNewTrip, TRIPS_KEY } from '../src/planner/tripsStore.js';
import { settleRows, storedRows } from '../src/auth/accountRows.js';

const DRAFT = 'carta.tripDraft.v1';
const PICKS = 'carta.dayplan.tripdraft';
const PREFS = 'carta.dayprefs.tripdraft';
const EXTRAS = 'carta.tripextras.tripdraft';

function device(init = {}) {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  return {
    writes: 0,
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem(k, v) { this.writes += 1; m.set(k, String(v)); },
    removeItem(k) { this.writes += 1; m.delete(k); },
    json: (k) => JSON.parse(m.get(k) ?? 'null'),
    all: () => Object.fromEntries(m),
  };
}

const stay = (destinationId, nights, more) => ({ destinationId, nights, ...more });

/* ---- trips ---- */

test('a trip on one retired page: same trip, kept page', () => {
  const trip = { tripStart: '2027-05-01', stops: [stay('PSA', 2), stay('gem:brugnato-it', 3, { notes: 'Ask for the back room' })],
    ownStays: { 'gem:brugnato-it': 210 }, legModes: { 0: 'train' } };
  assert.deepEqual(settlePlaces(trip), { tripStart: '2027-05-01',
    stops: [stay('PSA', 2), stay('gem:brugnato', 3, { notes: 'Ask for the back room' })], ownStays: { 'gem:brugnato': 210 }, legModes: { 0: 'train' } });
});

test('a trip on both pages, one after the other: one stay, the same nights, notes and prices', () => {
  const trip = { stops: [stay('PSA', 2), stay('gem:brugnato', 3, { notes: 'Walk' }), stay('gem:brugnato-it', 1, { notes: 'Swim' }), stay('GOA', 2)],
    ownStays: { 'gem:brugnato': 210, 'gem:brugnato-it': 80 }, legModes: { 0: 'train', 1: 'walk', 2: 'bus' } };
  const out = settlePlaces(trip);
  assert.deepEqual(out.stops, [stay('PSA', 2), stay('gem:brugnato', 4, { notes: 'Walk\nSwim' }), stay('GOA', 2)]);
  assert.deepEqual(out.ownStays, { 'gem:brugnato': 290 });
  assert.deepEqual(out.legModes, { 0: 'train', 1: 'bus' });
  const nights = (t) => t.stops.reduce((n, s) => n + s.nights, 0);
  assert.equal(nights(out), nights(trip));
  assert.deepEqual(settlePlaces(out), out);
});

test('both pages with another town between: two stays on one page, no date moves', () => {
  const trip = { stops: [stay('gem:giglio', 2), stay('PSA', 1), stay('gem:giglio-castello', 2)], ownStays: { 'gem:giglio': 100, 'gem:giglio-castello': 60 } };
  const out = settlePlaces(trip);
  assert.deepEqual(out.stops.map((s) => [s.destinationId, s.nights]), [['gem:giglio', 2], ['PSA', 1], ['gem:giglio', 2]]);
  // Each visit keeps the price that was typed for it, also when only the second has one.
  assert.deepEqual(out.ownStays, { 'gem:giglio': 100, 'gem:giglio#2': 60 });
  assert.deepEqual(settlePlaces({ ...trip, ownStays: { 'gem:giglio-castello': 60 } }).ownStays, { 'gem:giglio#2': 60 });
  assert.deepEqual(settlePlaces(out), out);
});

test('two stays that slept in another way, or with a typed fare between them, stay two', () => {
  assert.equal(settlePlaces({ stops: [stay('LMP', 2, { stayTier: 'hostel' }), stay('gem:lampedusa', 2, { stayTier: 'hotel' })] }).stops.length, 2);
  assert.equal(settlePlaces({ stops: [stay('LMP', 2), stay('gem:lampedusa', 2)], ownLegs: { 0: { mode: 'bus', eur: 9 } } }).stops.length, 2);
});

test('a town visited twice under one id is the traveller\'s own trip and stays two stays', () => {
  const trip = { stops: [stay('PSA', 1), stay('PSA', 1), stay('gem:seborga-it', 1)] };
  assert.equal(settlePlaces(trip).stops.length, 3);
  assert.equal(stayMoves([stay('PSA', 1), stay('PSA', 1)]), null);
});

test('a value that names no retired page comes back as the same object', () => {
  const trip = { stops: [stay('PSA', 2), stay('gem:elafonisos-simos', 3)] };
  assert.equal(settlePlaces(trip), trip);
});

/* ---- what this browser kept ---- */

test('the trip in progress: picks, bookings and answers move with the stays', () => {
  const s = device({
    [DRAFT]: { stops: [stay('PSA', 1), stay('LMP', 2), stay('gem:lampedusa', 2)] },
    [PICKS]: { 0: { 0: [1] }, 1: { 0: [5], 1: [6] }, 2: { 0: [0, 4], 1: [8] } },
    [PREFS]: { dayPace: { '2-0': 'slow' }, aiPlans: { '2:1': { stops: [{ id: 0 }] } } },
    [EXTRAS]: { bookings: { 'stay-1': { ref: 'A' }, 'stay-2': { ref: 'B' }, 'leg-0': { ref: 'F' } } },
  });
  settleDevice(s);
  assert.deepEqual(s.json(DRAFT).stops, [stay('PSA', 1), stay('LMP', 4)]);
  // Sight 0 of the old Lampedusa page is sight 2 of the kept one.
  assert.deepEqual(s.json(PICKS), { 0: { 0: [1] }, 1: { 0: [5], 1: [6], 2: [2, 6], 3: [9] } });
  assert.deepEqual(s.json(PREFS).dayPace, { '1-2': 'slow' });
  assert.equal(s.json(PREFS).aiPlans['1:3'].stops[0].id, 2);
  const booked = s.json(EXTRAS).bookings;
  assert.equal(booked['stay-1'].ref, 'A');
  assert.equal(booked['leg-0'].ref, 'F');
  assert.equal(booked['custom:stay-2'].ref, 'B', 'the second booking is kept as a row of its own');
});

test('a second start changes nothing, and a device without a retired page is never written', () => {
  const s = device({ [DRAFT]: { stops: [stay('gem:lampedusa', 2)] }, [PICKS]: { 0: { 0: [0] } } });
  assert.ok(settleDevice(s).length);
  const once = s.all();
  s.writes = 0;
  assert.deepEqual(settleDevice(s), []);
  assert.deepEqual(s.all(), once);
  const clean = device({ [DRAFT]: { stops: [stay('LMP', 2)] }, [PICKS]: { 0: { 0: [0] } }, other: 'not json {' });
  settleDevice(clean);
  assert.equal(s.writes + clean.writes, 0);
});

test('day plans of their own, lists, chats and a value that is no JSON', () => {
  const s = device({
    'carta.dayplans.v1': [{ id: 'p1', destinationId: 'gem:lampedusa', days: 2, name: 'Island' }],
    'carta.dayplan.p1': { 0: { 0: [0, 4] } },
    'carta.dayplan.other': { 0: { 0: [0, 4] } },
    'carta.favs': ['dest:gem:seborga-it', 'dest:gem:seborga', 'dest:LMP'],
    'carta.dayChat.v1:2027-05-01:gem:brugnato-it': { msgs: ['hello'] },
    'carta.last': 'gem:elafonisos',
  });
  settleDevice(s);
  assert.equal(s.json('carta.dayplans.v1')[0].destinationId, 'LMP');
  assert.deepEqual(s.json('carta.dayplan.p1'), { 0: { 0: [2, 6] } });
  assert.deepEqual(s.json('carta.dayplan.other'), { 0: { 0: [0, 4] } }, 'a plan whose town is unknown keeps its picks');
  assert.deepEqual(s.json('carta.favs'), ['dest:gem:seborga', 'dest:LMP']);
  assert.deepEqual(s.json('carta.dayChat.v1:2027-05-01:gem:brugnato'), { msgs: ['hello'] });
  assert.equal(s.getItem('carta.dayChat.v1:2027-05-01:gem:brugnato-it'), null);
  assert.equal(s.getItem('carta.last'), 'gem:elafonisos-simos');
});

test('a full store puts everything back: a trip and its picks never part', () => {
  const s = device({ [DRAFT]: { stops: [stay('gem:lampedusa', 2)] }, [PICKS]: { 0: { 0: [0] } } });
  const before = s.all();
  const set = s.setItem;
  let n = 0;
  s.setItem = function full(k, v) { n += 1; if (n === 2) throw new Error('QuotaExceededError'); set.call(this, k, v); };
  assert.deepEqual(settleDevice(s), []);
  assert.deepEqual(s.all(), before);
});

/* ---- share links ---- */

test('an old share link of a trip and of a day opens on the kept page', async () => {
  const trip = await decodeTripShare(await encodeTripShare({
    tripStart: '2027-05-01', tripEnd: '2027-05-07', stops: [stay('PSA', 2), stay('gem:brugnato', 3), stay('gem:brugnato-it', 1)],
  }));
  assert.deepEqual(trip.stops.map((s) => [s.destinationId, s.nights]), [['PSA', 2], ['gem:brugnato', 4]]);
  assert.equal(trip.tripStart, '2027-05-01');
  const day = await decodeDayShare(await encodeDayShare({ v: 1, start: '2027-05-01', stops: [{ d: 'gem:lampedusa', n: 2 }], a: { 0: { 0: [0, 4], 1: [8] } } }));
  assert.deepEqual(day.stops, [{ destinationId: 'LMP', days: 2 }]);
  assert.deepEqual(day.assign, { 0: { 0: [2, 6], 1: [9] } });
});

/* ---- the account ---- */

test('an account row followed under both pages reads as one and is written back under both ids', () => {
  const seen = new Map();
  const row = (item_id, day, more) => ({ user_id: 'u', kind: 'watch', item_id, body: { dest: item_id, pts: [{ at: `2026-12-0${day}`, eur: 10 * day }] },
    updated_at: `2026-12-0${day}T00:00:00Z`, deleted_at: null, ...more });
  const rows = settleRows([row('gem:seborga-it', 1), row('gem:seborga', 2), row('PSA', 3)], seen);
  assert.deepEqual(rows.map((r) => r.item_id), ['gem:seborga', 'PSA']);
  assert.deepEqual(rows[0].body.pts.map((p) => p.eur), [10, 20]);
  assert.deepEqual(storedRows(rows, seen).map((r) => r.item_id), ['gem:seborga-it', 'gem:seborga', 'PSA']);
  // Removed under one page, still kept under the other: still kept.
  const half = settleRows([row('gem:seborga', 2, { deleted_at: '2026-12-02T00:00:00Z' }), row('gem:seborga-it', 1)], new Map());
  assert.equal(half[0].deleted_at, null);
});

test('a device that synced before the merge has nothing new to send after it, and a new device gets the trip', async () => {
  const table = new Map();
  const cloud = {
    pushed: 0,
    fetch: async () => settleRows([...table.values()].map((r) => structuredClone(r)), cloud.seen),
    upsert: async (rows) => {
      for (const r of storedRows(rows, cloud.seen)) { cloud.pushed += 1; table.set(`${r.kind}|${r.item_id}`, structuredClone(r)); }
    },
    seen: new Map(),
  };
  // The first sync, before the merge: the rows go up with the old ids, as they were.
  const raw = { fetch: async () => [...table.values()].map((r) => structuredClone(r)),
    upsert: async (rows) => { for (const r of rows) table.set(`${r.kind}|${r.item_id}`, structuredClone(r)); } };
  const phone = device({
    'carta.plannerDraft.v1': { version: 2, settings: { answered: ['when'], when: { mode: 'exact', start: '2027-05-01', end: '2027-05-05', months: [], nights: 4 }, trip: { name: 'Island', cover: '', created: 1 } } },
    [DRAFT]: { tripStart: '2027-05-01', tripEnd: '2027-05-05', stops: [stay('LMP', 2), stay('gem:lampedusa', 2)], planned: true },
  });
  listTrips(phone, 1000);
  await syncAccountThings({ userId: 'u', storage: phone, cloud: raw, now: 2000 });
  const before = JSON.stringify([...table]);
  assert.ok(before.includes('gem:lampedusa'));
  settleDevice(phone);
  await syncAccountThings({ userId: 'u', storage: phone, cloud, now: 3000 });
  assert.equal(cloud.pushed, 0);
  assert.equal(JSON.stringify([...table]), before, 'the account keeps what it stored');
  const laptop = device();
  await syncAccountThings({ userId: 'u', storage: laptop, cloud, now: 4000 });
  const [trip] = laptop.json(TRIPS_KEY).trips.filter((x) => x.keys?.[DRAFT]);
  assert.deepEqual(JSON.parse(trip.keys[DRAFT]).stops, [stay('LMP', 4)]);
  assert.equal(cloud.pushed, 0);
});

/** One account, read by the old app (raw) and by this one (settled). */
function account() {
  const table = new Map();
  const put = (rows) => { for (const r of rows) table.set(`${r.kind}|${r.item_id}`, structuredClone(r)); };
  const all = () => [...table.values()].map((r) => structuredClone(r));
  const seen = new Map();
  return {
    old: { fetch: async () => all(), upsert: async (rows) => put(rows) },
    now: { fetch: async () => settleRows(all(), seen), upsert: async (rows) => put(storedRows(rows, seen)) },
    row: (kind, id) => table.get(`${kind}|${id}`),
    trip: () => { const r = [...table.values()].find((x) => x.kind === 'trip'); return r.deleted_at ? null : JSON.parse(r.body.keys[DRAFT]); },
  };
}
const editTrip = (dev, at, change) => {
  const rec = dev.json(TRIPS_KEY);
  const t = rec.trips.find((x) => x.keys?.[DRAFT]);
  const d = JSON.parse(t.keys[DRAFT]);
  change(d);
  t.keys[DRAFT] = JSON.stringify(d);
  t.updatedAt = at;
  dev.setItem(TRIPS_KEY, JSON.stringify(rec));
};

for (const open of [false, true]) {
  test(`an old copy on this device never beats what another device did since (trip ${open ? 'open' : 'not open'} here)`, async () => {
    for (const what of ['edited there', 'removed there', 'edited here last']) {
      const acc = account();
      const sync = (storage, cloud, now) => syncAccountThings({ userId: 'u', storage, cloud, now });
      const phone = device({ [DRAFT]: { planLabel: 'first', tripStart: '2027-05-01', tripEnd: '2027-05-05', stops: [stay('gem:brugnato-it', 4)], planned: true } });
      listTrips(phone, 1000);
      if (!open) startNewTrip(phone, 1100);
      await sync(phone, acc.old, 2000);
      const laptop = device();
      await sync(laptop, acc.old, 3000);
      if (what === 'removed there') laptop.setItem(TRIPS_KEY, JSON.stringify({ ...laptop.json(TRIPS_KEY), trips: [] }));
      else editTrip(laptop, 50000, (d) => { d.planLabel = 'laptop'; d.stops.push(stay('PSA', 3)); });
      await sync(laptop, acc.old, 51000);
      if (what === 'edited here last') {
        if (open) { const d = phone.json(DRAFT); phone.setItem(DRAFT, JSON.stringify({ ...d, planLabel: 'phone' })); }
        editTrip(phone, 60000, (d) => { d.planLabel = 'phone'; });
      }
      settleDevice(phone);
      settleDevice(phone); // started twice before it was online
      await sync(phone, acc.now, 100000);
      if (what === 'removed there' && !open) assert.equal(acc.trip(), null, 'a removed trip stays removed');
      else if (what === 'edited there') assert.deepEqual([acc.trip().planLabel, acc.trip().stops.length], ['laptop', 2]);
      else if (what === 'edited here last') assert.equal(acc.trip().planLabel, 'phone', 'an edit made offline still counts');
      assert.equal(phone.json('carta.accountSync.v1').was, undefined, 'the next sync stands on its own marks');
    }
  });
}

test('another trip opened before the first sync: the first one still does not pass for an edit', async () => {
  for (const what of ['edited there', 'removed there']) {
    const acc = account();
    const sync = (storage, cloud, now) => syncAccountThings({ userId: 'u', storage, cloud, now });
    const phone = device({ [DRAFT]: { planLabel: 'first', tripStart: '2027-05-01', tripEnd: '2027-05-05', stops: [stay('gem:brugnato-it', 4)], planned: true } });
    listTrips(phone, 1000);
    const id = phone.json(TRIPS_KEY).activeId;
    await sync(phone, acc.old, 2000);
    const laptop = device();
    await sync(laptop, acc.old, 3000);
    if (what === 'removed there') laptop.setItem(TRIPS_KEY, JSON.stringify({ ...laptop.json(TRIPS_KEY), trips: [] }));
    else editTrip(laptop, 50000, (d) => { d.planLabel = 'laptop'; d.stops.push(stay('PSA', 3)); });
    await sync(laptop, acc.old, 51000);
    settleDevice(phone);
    listTrips(phone, 60000);
    startNewTrip(phone, 61000);
    phone.setItem(DRAFT, JSON.stringify({ planLabel: 'Porto', stops: [stay('OPO', 2)], planned: true }));
    phone.setItem(PREFS, JSON.stringify({ pace: 'slow' }));      // a part the first trip did not have
    listTrips(phone, 61500);
    await sync(phone, acc.now, 100000);
    const row = acc.row('trip', id);
    if (what === 'removed there') assert.ok(row.deleted_at, 'a removed trip stays removed');
    else assert.equal(JSON.parse(row.body.keys[DRAFT]).planLabel, 'laptop');
  }
});

test('an edit of the open trip that has no time yet still counts, and another account gets no marks', async () => {
  const acc = account();
  const sync = (userId, storage, cloud, now) => syncAccountThings({ userId, storage, cloud, now });
  const phone = device({ [DRAFT]: { planLabel: 'first', tripStart: '2027-05-01', tripEnd: '2027-05-05', stops: [stay('gem:brugnato-it', 4)], planned: true } });
  listTrips(phone, 1000);
  await sync('u', phone, acc.old, 2000);
  phone.setItem(DRAFT, JSON.stringify({ ...phone.json(DRAFT), planLabel: 'offline' }));      // the list has not seen it
  settleDevice(phone);
  await sync('u', phone, acc.now, 100000);
  assert.equal(acc.trip().planLabel, 'offline');

  const state = { v: 1, owner: 'b', seen: {}, was: { 'carta.accountSync.v1': JSON.stringify({ v: 1, owner: 'a', seen: { trip: {} } }) } };
  assert.equal(carryMarks(phone, state, { adapters: ADAPTERS, hash: hashBody, syncKey: SYNC_KEY }), state);
});

/* ---- an account's trip: the stays stay as they are in the database, what lies beside them moves once ---- */

test('the picks beside an account\'s trip move once, also when the trip is read again or synced', async () => {
  const store = device({
    'carta.dayplan.t1': { 0: { 0: [0, 4] } },
    'carta.dayprefs.t1': { dayPace: { '0-0': 'slow' } },
  });
  globalThis.window = { localStorage: store, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
  try {
    const { settlePlan, settlePulledPlan, loadAssignments, persistPrefs, persistAssignments, loadPrefs } = await import('../src/planner/dayPlanStore.js');
    const rows = [{ destination_id: 'gem:lampedusa', nights: 2, position: 0 }];
    settlePlan('t1', rows);
    assert.deepEqual(loadAssignments('t1'), { 0: { 0: [2, 6] } });
    settlePlan('t1', rows);
    assert.deepEqual(loadAssignments('t1'), { 0: { 0: [2, 6] } }, 'read twice, moved once');
    persistPrefs('t1', { dayPace: { '0-0': 'fast' } }); // a screen writes the fields it knows
    settlePlan('t1', rows);
    assert.deepEqual(loadAssignments('t1'), { 0: { 0: [2, 6] } }, 'the mark survives a screen\'s write');
    // Another device, still on the old app, sends its copy: numbers of the old page.
    persistAssignments('t1', { 0: { 0: [0] } }, { remote: true });
    persistPrefs('t1', { dayPace: {} }, { remote: true });
    settlePulledPlan('t1', { assignments: { 0: { 0: [0] } }, prefs: { dayPace: {} } });
    assert.deepEqual(loadAssignments('t1'), { 0: { 0: [2] } });
    // A new one sends a copy that was moved already.
    persistAssignments('t1', { 0: { 0: [2, 3] } }, { remote: true });
    persistPrefs('t1', { placesSettled: 1 }, { remote: true });
    settlePulledPlan('t1', { assignments: { 0: { 0: [2, 3] } }, prefs: { placesSettled: 1 } });
    assert.deepEqual(loadAssignments('t1'), { 0: { 0: [2, 3] } });
    assert.equal(loadPrefs('t1').placesSettled, 1);
  } finally { delete globalThis.window; }
});

/** The plan store as one device has it: its own storage, its own memory. */
async function planDevice(name, init = {}) {
  const store = device(init);
  const S = await import(`../src/planner/dayPlanStore.js?${name}`);
  const on = (fn) => {
    globalThis.window = { localStorage: store, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
    try { return fn(S); } finally { delete globalThis.window; }
  };
  return { on, S };
}
const row = (destination_id, position, arrive_date, depart_date) => ({ destination_id, position, arrive_date, depart_date, choices: {} });

test('a trip saved under the kept pages still says where the old numbers point', async () => {
  const { settleStops, choicesToSave } = await import('../src/auth/settleStops.js');
  const { loadAssignments, loadTripExtras } = await import('../src/planner/dayPlanStore.js');
  const here = (init, fn) => { globalThis.window = { localStorage: device(init) }; try { return fn(); } finally { delete globalThis.window; } };
  const cases = [
    ['s1', [row('gem:lampedusa', 0, '2027-05-01', '2027-05-03')],
      { 'carta.dayplan.s1': { 0: { 0: [0, 4] } } }, { 0: { 0: [2, 6] } }, undefined],
    ['s2', [row('gem:brugnato', 0, '2027-05-01', '2027-05-03'), row('gem:brugnato-it', 1, '2027-05-03', '2027-05-04'), row('PSA', 2, '2027-05-04', '2027-05-06')],
      { 'carta.dayplan.s2': { 2: { 0: [7] } }, 'carta.tripextras.s2': { bookings: { 'stay-2': { ref: 'PISA' } } } }, { 1: { 0: [7] } }, { 'stay-1': { ref: 'PISA' } }],
  ];
  for (const [id, rows, stored, picks, bookings] of cases) {
    const read = here(stored, () => settleStops(id, rows));
    // Saved twice: the second save starts from what the first one wrote.
    let saved = rows;
    for (let i = 0; i < 2; i += 1) {
      const stops = here({}, () => settleStops(id, saved));
      assert.equal(stops[0].choices.placesWas, undefined, 'no screen sees the old stays');
      assert.deepEqual(stops.map((s) => s.destination_id), read.map((s) => s.destination_id));
      saved = stops.map((s, k) => (k ? s : { ...s, choices: choicesToSave(id, s.choices) }));
    }
    here(stored, () => {
      settleStops(id, saved);
      assert.deepEqual(loadAssignments(id), picks);
      if (bookings) assert.deepEqual(loadTripExtras(id).bookings, bookings);
      settleStops(id, saved);
      assert.deepEqual(loadAssignments(id), picks, 'read again, moved once');
    });
  }
  assert.deepEqual(choicesToSave('never-retired', { a: 1 }), { a: 1 });
});

test('a pull moves only what it brought, before or after the trip is read', async () => {
  const stops = [row('LMP', 0, '2027-05-01', '2027-05-02'), row('gem:lampedusa', 1, '2027-05-02', '2027-05-03'), row('PSA', 2, '2027-05-03', '2027-05-04')];
  for (const tripFirst of [true, false]) {
    const { on } = await planDevice(`pull${tripFirst}`, { 'carta.dayplan.t': { 2: { 0: [7] } }, 'carta.tripextras.t': { bookings: { 'stay-2': { ref: 'PISA' } } } });
    on((S) => S.settlePlan('t', stops));
    const dev = tripFirst ? { on } : await planDevice('pull-reload', on((S) => ({
      'carta.dayplan.t': S.loadAssignments('t'), 'carta.dayprefs.t': S.loadPrefs('t'), 'carta.tripextras.t': S.loadTripExtras('t') })));
    dev.on((S) => {
      const settled = Boolean(S.loadPrefs('t')?.placesSettled);
      const payload = { assignments: { 2: { 0: [3] } }, prefs: { pace: 'slow' }, extras: null };   // the old app, without bookings
      S.persistAssignments('t', payload.assignments, { remote: true });
      S.persistPrefs('t', payload.prefs, { remote: true });
      S.settlePulledPlan('t', payload, settled);
      if (!tripFirst) S.settlePlan('t', stops);
      assert.deepEqual(S.loadAssignments('t'), { 1: { 0: [3] } });
      assert.deepEqual(S.loadTripExtras('t').bookings, { 'stay-1': { ref: 'PISA' } }, 'moved once');
      assert.equal(S.loadPrefs('t').placesSettled, 1);
    });
  }
});

test('typed bed prices: the trip costs what it did, also with three stays on one place', () => {
  const trip = { stops: [stay('gem:lampedusa', 2), stay('PSA', 1), stay('LMP', 2), stay('PSA', 1), stay('gem:lampedusa', 1)],
    ownStays: { 'gem:lampedusa': 60, 'gem:lampedusa#2': 70, LMP: 100, PSA: 40, 'PSA#2': 45 } };
  const total = (t) => ownStayKeys(t.stops.map((s) => s.destinationId)).reduce((n, k) => n + t.ownStays[k], 0);
  const out = settlePlaces(trip);
  assert.equal(out.stops.length, 5);
  assert.equal(total(trip), 315);
  assert.equal(total(out), 315);
  assert.deepEqual(out.ownStays, { LMP: 60, 'LMP#2': 100, 'LMP#3': 70, PSA: 40, 'PSA#2': 45 });
});

test('the app does settle where it should: every hook is in place', () => {
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  const first = src('main.jsx').match(/^import .*$/m)[0];
  assert.match(first, /placeBoot\.js/, 'before any store reads');
  for (const [file, hook] of [
    ['lib/supabaseClient.js', /fetch: settlingFetch\(/],
    ['auth/tripPlanStorage.js', /byPlan\[id\] = settleStops\(/],
    ['auth/tripPlanStorage.js', /const stops = settleStops\(tripPlanId, rows\)/],
    ['auth/tripPlanStorage.js', /choicesToSave\(tripPlanId, /],
    ['planner/dayPlanSync.js', /settlePulledPlan\(planId, payload, settledHere\)/],
    ['auth/dayPlanCloud.js', /settlePlaces\(r\.payload/],
    ['auth/accountThingsCloud.js', /settleRows\(/],
    ['auth/accountThingsCloud.js', /storedRows\(/],
    ['auth/accountSync.js', /carryMarks\(storage, /],
    ['lib/guidedData.js', /dropRetiredPlaces\(/],
  ]) assert.match(src(file), hook, `${file} lost its hook`);
});

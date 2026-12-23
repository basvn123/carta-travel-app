// K1 trip overview phase 4: the trip's Foto's and Notities tabs as data,
// and a photo that does not fit on the phone. Run: npm test (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';

// A phone's localStorage with a quota: setItem throws once `full` is set.
const store = new Map();
let full = false;
globalThis.window = globalThis.window || {};
globalThis.window.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { if (full) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } store.set(k, String(v)); },
  removeItem: (k) => store.delete(k),
};
globalThis.localStorage = globalThis.window.localStorage;

const { wallKinds, photoGroups, drawablePhoto, tripDays, photoRatio } = await import('../src/planner/trip/photoWall.js');
const { noteGroups } = await import('../src/planner/trip/noteRows.js');
const { addTripPhotos, MAX_PHOTOS } = await import('../src/auth/pastTripMemory.js');
const { loadTripExtras, persistTripExtras } = await import('../src/planner/dayPlanStore.js');

test('a day wall: the first photo big, then pairs, a last odd one wide', () => {
  assert.deepEqual(wallKinds(1), ['solo']);
  assert.deepEqual(wallKinds(2), ['half', 'half']);
  assert.deepEqual(wallKinds(3), ['big', 'side', 'side']);
  assert.deepEqual(wallKinds(4), ['big', 'side', 'side', 'wide']);
  assert.deepEqual(wallKinds(5), ['big', 'side', 'side', 'pair', 'pair']);
  assert.deepEqual(wallKinds(6), ['big', 'side', 'side', 'pair', 'pair', 'wide']);
});

test('a wall tile takes its photo\'s own shape, square until it loads (K1 round 3, V15)', () => {
  assert.equal(photoRatio(1600, 1200), 1.333);
  assert.equal(photoRatio(900, 1600), 0.563);
  assert.equal(photoRatio(0, 0), 1);
  assert.equal(photoRatio(undefined, 400), 1);
});

test('photos group by day, newest day first, the day-less ones last; foreign URLs never draw', () => {
  const g = photoGroups([
    { id: 'a', src: 'data:image/jpeg;base64,AA', day: 3 },
    { id: 'b', src: '/home/film/bled.webp', day: 4 },
    { id: 'c', src: 'data:image/jpeg;base64,AA' },
    { id: 'd', src: 'https://tracker.example/p.gif', day: 4 },
    { id: 'e', src: '//tracker.example/p.gif', day: 4 },
  ]);
  assert.deepEqual(g.map((x) => [x.day, x.photos.map((p) => p.id)]), [[4, ['b']], [3, ['a']], [null, ['c']]]);
  assert.equal(drawablePhoto('https://x.example/a.jpg'), false);
});

test("each trip day has its date and town; the way home keeps the last town", () => {
  const days = tripDays([{ dest: { city: 'Lisbon' }, nights: 2 }, { dest: { city: 'Porto' }, nights: 1 }], '2026-12-07');
  assert.deepEqual(days, [
    { n: 1, iso: '2026-12-07', place: 'Lisbon' }, { n: 2, iso: '2026-12-08', place: 'Lisbon' },
    { n: 3, iso: '2026-12-09', place: 'Porto' }, { n: 4, iso: '2026-12-10', place: 'Porto' },
  ]);
});

test('notes group by day, newest first, the whole trip last with the old notes text', () => {
  const g = noteGroups([
    { id: 'n1', day: 4, at: 100 }, { id: 'n2', day: 4, at: 300 }, { id: 'n3', day: 3, at: 200 }, { id: 'n4', day: null, at: 1 },
  ], 'Door code 1234');
  assert.deepEqual(g.map((x) => [x.day, x.notes.map((n) => n.id)]), [[4, ['n2', 'n1']], [3, ['n3']], [null, ['n4', 'trip-text']]]);
  assert.deepEqual(noteGroups([], '  '), []);
});

test("a live trip's first photo keeps its crew and its costs", () => {
  full = false;
  persistTripExtras('live1', { ...loadTripExtras('live1'), people: [{ name: 'Sam', userId: null }], expenses: [{ id: 'x1', amount: 5 }] });
  const r = addTripPhotos('live1', [{ id: 'p1', src: 'data:image/jpeg;base64,AA', day: 4, at: 1, by: null }]);
  assert.deepEqual(r, { ok: true, added: 1, capped: false });
  const ex = loadTripExtras('live1');
  assert.deepEqual(ex.people, [{ name: 'Sam', userId: null }]);
  assert.equal(ex.expenses.length, 1);
  assert.equal(ex.memory.photos[0].day, 4);
  assert.equal(ex.memory.cover, 'p1');
});

test('a full phone: nothing is kept and the caller hears it', () => {
  full = true;
  const r = addTripPhotos('live1', [{ id: 'p2', src: 'data:image/jpeg;base64,AA', day: 4 }]);
  full = false;
  assert.deepEqual(r, { ok: false, added: 0, capped: false });
  assert.equal(loadTripExtras('live1').memory.photos.length, 1);
  assert.equal(persistTripExtras('', {}), false);
});

test('the photo cap stops at MAX_PHOTOS', () => {
  const many = Array.from({ length: MAX_PHOTOS + 2 }, (_, i) => ({ id: `q${i}`, src: 'data:image/jpeg;base64,AA', day: 1 }));
  const r = addTripPhotos('cap1', many);
  assert.equal(r.added, MAX_PHOTOS);
  assert.equal(r.capped, true);
  assert.deepEqual(addTripPhotos('cap1', [many[0]]), { ok: true, added: 0, capped: true });
});

test('note rows survive a read of the extras', () => {
  persistTripExtras('nr1', { ...loadTripExtras('nr1'), noteRows: [{ id: 'n1', day: 2, title: 'T', text: 'x' }, { bad: true }] });
  assert.deepEqual(loadTripExtras('nr1').noteRows.map((r) => r.id), ['n1']);
});

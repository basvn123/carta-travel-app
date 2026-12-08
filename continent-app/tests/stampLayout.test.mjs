// K1 (reel tabs v2, the Fable judge of My trips, fix 1): the photo stamps on
// Saved's plate. One a country at the opening view, all of a picked country,
// and no two overlapping, so each can be tapped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STAMP, pickStamps, fanOut, stampRoom, apart, gather, mergePins, nearHome } from '../src/auth/mytrips/atlas/stampLayout.js';

const pins = [
  { key: 'a', cc: 'PT', img: 'a.jpg' },
  { key: 'b', cc: 'PT', img: 'b.jpg' },
  { key: 'c', cc: 'AT', img: 'c.jpg' },
  { key: 'd', cc: 'AT', img: 'd.jpg' },
  { key: 'e', cc: 'AT', img: 'e.jpg' },
  { key: 'f', cc: 'NO', img: '' },
  { key: 'g', cc: 'BE', img: 'g.jpg' },
];

test('the opening view shows one stamp a country, the country with the most saves first', () => {
  assert.deepEqual(pickStamps(pins).map((p) => p.key), ['c', 'a', 'g']);
});

test('a save without a photo is never a stamp', () => {
  assert.ok(!pickStamps(pins, { all: true }).some((p) => p.key === 'f'));
});

test('all: every save with a photo, the chosen one first', () => {
  assert.deepEqual(pickStamps(pins, { all: true, first: 'd' }).map((p) => p.key), ['d', 'a', 'b', 'c', 'e', 'g']);
});

test('the chosen pin stands for its country at the opening view', () => {
  const got = pickStamps(pins, { first: 'e' }).map((p) => p.key);
  assert.equal(got[0], 'e');
  assert.ok(!got.includes('c'));
});

const overlap = (a, b) => Math.abs(a.x - b.x) < STAMP.w && Math.abs(a.y - b.y) < STAMP.h;

test('stamps on one spot fan out until none overlap, inside the box', () => {
  const box = { w: 390, h: 290 };
  const out = fanOut([{ x: 100, y: 150 }, { x: 100, y: 150 }, { x: 104, y: 152 }, { x: 98, y: 160 }], box);
  for (let i = 0; i < out.length; i += 1) {
    for (let j = i + 1; j < out.length; j += 1) assert.ok(!overlap(out[i], out[j]), `${i} over ${j}`);
    assert.ok(out[i].x >= STAMP.w / 2 && out[i].x <= box.w - STAMP.w / 2);
    assert.ok(out[i].y >= STAMP.h / 2 && out[i].y <= box.h - STAMP.h / 2);
  }
});

test('a stamp at the edge is brought inside, and stays clear of the zoom corner', () => {
  const [a, b] = fanOut([{ x: -20, y: 400 }, { x: 380, y: 20 }], { w: 390, h: 290 }, { keep: { w: 64, h: 116 } });
  assert.ok(a.x >= STAMP.w / 2 && a.y <= 290 - STAMP.h / 2);
  assert.ok(b.x + STAMP.w / 2 <= 390 - 64);
});

test('a stamp with no room left stays out: only the spots clear of the earlier ones are kept', () => {
  assert.deepEqual(apart([{ x: 50, y: 50 }, { x: 60, y: 55 }, { x: 200, y: 50 }, { x: 50, y: 50 + STAMP.h }]), [0, 2, 3]);
});

test('a phone plate holds about eight stamps', () => {
  const n = stampRoom(390, 290);
  assert.ok(n >= 7 && n <= 10, String(n));
});

// The owner's note 6 on checkpoint F ("make the map cleaner, real"): no stray
// dots, a stamp stays near its place.
test('a save without a stamp joins the stamp that stands for it', () => {
  const stamps = [{ x: 100, y: 100, tx: 100, ty: 100, cc: 'IT' }, { x: 400, y: 100, tx: 380, ty: 100, cc: 'FR' }];
  const loose = [{ x: 120, y: 110, cc: 'IT' }, { x: 300, y: 300, cc: 'IT' }, { x: 390, y: 120, cc: 'BE' }, { x: 250, y: 400, cc: 'PT' }];
  const open = gather(loose, stamps, { byCountry: true });
  assert.deepEqual(open.counts, [3, 2], 'the opening view: a stamp stands for its country, and for a neighbour beside it');
  assert.deepEqual(open.rest, [3], 'a save far from every stamp is left for a pin');
  const near = gather(loose, stamps);
  assert.deepEqual(near.counts, [2, 2], 'zoomed in or a country picked: only the saves beside a stamp');
  assert.deepEqual(near.rest, [1, 3]);
  assert.equal(open.counts.reduce((a, b) => a + b, 0) + open.rest.length, stamps.length + loose.length, 'every save is counted once');
});

test('saves on one spot are one pin with their number', () => {
  const pins = mergePins([{ x: 10, y: 10 }, { x: 14, y: 12 }, { x: 80, y: 10 }, { x: 12, y: 20 }]);
  assert.deepEqual(pins.map((p) => [p.n, p.lead]), [[3, 0], [1, 2]]);
  assert.deepEqual(mergePins([]), []);
});

test('a stamp the fan pushed far from its place gives way, the chosen one stays', () => {
  const homes = [{ x: 100, y: 100 }, { x: 100, y: 100 }, { x: 100, y: 100 }];
  const spots = [{ x: 100, y: 100 }, { x: 140, y: 100 }, { x: 100, y: 100 + STAMP.w }];
  assert.deepEqual(nearHome(spots, homes), [0, 1]);
  assert.deepEqual(nearHome(spots, homes, { keep: 2 }), [0, 1, 2]);
});

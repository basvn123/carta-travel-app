// K1 (reel tabs v2, the Fable judge of My trips, fix 1): the photo stamps on
// Saved's plate. One a country at the opening view, all of a picked country,
// and no two overlapping, so each can be tapped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STAMP, pickStamps, fanOut, stampRoom, apart } from '../src/auth/mytrips/atlas/stampLayout.js';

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

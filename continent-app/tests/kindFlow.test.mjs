// K1 (reel tabs v2, Plan home): the cover-flow's maths and its kinds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { kindsFrom, startIndex, stepFocus, windowOf, sliverLevel, swipeDir, KF_SWIPE_PX, KF_SIDE_WIDE } from '../src/planner/flow/kindFlowModel.js';

const kinds = Array.from({ length: 15 }, (_, i) => ({ slug: `k${i}`, n: 3, name: `Kind ${i}`, hero: { url: `https://x/${i}.jpg` } }));

test('the focus steps along a ring', () => {
  assert.equal(stepFocus(0, 1, 15), 1);
  assert.equal(stepFocus(14, 1, 15), 0);
  assert.equal(stepFocus(0, -1, 15), 14);
  assert.equal(stepFocus(3, 1, 0), 0);
});

test('five slivers are drawn, the focus in the middle, at either end too', () => {
  assert.deepEqual(windowOf(15, 7), [5, 6, 7, 8, 9]);
  assert.deepEqual(windowOf(15, 0), [13, 14, 0, 1, 2]);
  assert.deepEqual(windowOf(15, 14), [12, 13, 14, 0, 1]);
  assert.deepEqual(windowOf(3, 1), [0, 1, 2], 'fewer kinds than the row holds: all of them, in order');
  assert.deepEqual(windowOf(0, 0), []);
});

test('from 1024 px eleven slivers are drawn, five each side of the focus (K1 note 14)', () => {
  assert.equal(KF_SIDE_WIDE, 5);
  assert.deepEqual(windowOf(15, 7, KF_SIDE_WIDE), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(windowOf(15, 0, KF_SIDE_WIDE), [10, 11, 12, 13, 14, 0, 1, 2, 3, 4, 5]);
  assert.deepEqual(windowOf(9, 4, KF_SIDE_WIDE), [0, 1, 2, 3, 4, 5, 6, 7, 8], 'fewer kinds than the row holds: all of them');
});

test('the open sliver is level 0, its neighbours 1, the rest 2, the short way round', () => {
  assert.deepEqual(windowOf(15, 0).map((i) => sliverLevel(i, 0, 15)), [2, 1, 0, 1, 2]);
  assert.equal(sliverLevel(14, 0, 15), 1);
  assert.equal(sliverLevel(7, 0, 15), 2);
  assert.equal(windowOf(15, 4).filter((i) => sliverLevel(i, 4, 15) === 0).length, 1, 'exactly one in focus');
});

test('a drag past the threshold is a step, a shorter one a tap', () => {
  assert.equal(swipeDir(-80), 1, 'left brings the next kind');
  assert.equal(swipeDir(80), -1);
  assert.equal(swipeDir(KF_SWIPE_PX - 1), 0);
  assert.equal(swipeDir(0), 0);
});

test('the kinds come from the index, only those with a photo; the season opens the row', () => {
  const index = { types: [...kinds, { slug: 'bare', n: 2, name: 'Bare', hero: null }, null] };
  const got = kindsFrom(index);
  assert.equal(got.length, 15);
  assert.equal(startIndex(got, 'k4'), 4);
  assert.equal(startIndex(got, 'nope'), 0);
  assert.deepEqual(kindsFrom(null), []);
});

test('the shipped index has a photo for every kind it lists', { skip: !existsSync(new URL('../public/journeys/index.json', import.meta.url)) }, () => {
  const raw = JSON.parse(readFileSync(new URL('../public/journeys/index.json', import.meta.url), 'utf8'));
  const live = raw.types.filter((tp) => tp && tp.slug && tp.n > 0);
  assert.equal(kindsFrom({ types: live }).length, live.length);
});

test('the component: one tab stop, aria-current on the open sliver, the count from the list', () => {
  const src = readFileSync(new URL('../src/planner/flow/KindFlow.jsx', import.meta.url), 'utf8');
  assert.match(src, /aria-current=\{on \? 'true' : undefined\} tabIndex=\{on \? 0 : -1\}/);
  assert.match(src, /t\('pf\.custom\.sub', \{ n \}\)/, 'the count is the list length, never a literal');
  assert.match(src, /if \(drag\.current\.swiped\)/, 'the click that ends a swipe opens nothing');
});

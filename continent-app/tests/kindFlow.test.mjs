// K1 (Plan round 1, owner note 71 b): the Custom Trips deck's maths and its kinds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  kindsFrom, startIndex, stepFocus, windowOf, swipeDir, focusAt, ringOffset, positionFor, cardPose,
  springStep, dragVelocity, releaseTarget, deckLayout, DECK, DECK_PHOTO_W, KF_SWIPE_PX, KF_SIDE, KF_SIDE_WIDE,
} from '../src/planner/flow/kindFlowModel.js';

const kinds = Array.from({ length: 15 }, (_, i) => ({ slug: `k${i}`, n: 3, name: `Kind ${i}`, hero: { url: `https://x/${i}.jpg` } }));
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('the focus steps along a ring', () => {
  assert.equal(stepFocus(0, 1, 15), 1);
  assert.equal(stepFocus(14, 1, 15), 0);
  assert.equal(stepFocus(0, -1, 15), 14);
  assert.equal(stepFocus(3, 1, 0), 0);
});

test('a deck position names the card in focus, round the ring both ways', () => {
  assert.equal(focusAt(0, 15), 0);
  assert.equal(focusAt(0.49, 15), 0);
  assert.equal(focusAt(0.51, 15), 1);
  assert.equal(focusAt(-1, 15), 14);
  assert.equal(focusAt(31, 15), 1);
  assert.equal(focusAt(4, 0), 0);
});

test('a card stands at its short way round offset from the deck position', () => {
  assert.equal(ringOffset(2, 0, 15), 2);
  assert.equal(ringOffset(14, 0, 15), -1, 'the last card stands left of the first');
  assert.ok(near(ringOffset(3, 2.25, 15), 0.75));
  assert.ok(near(ringOffset(0, 29.5, 15), 0.5));
  assert.equal(positionFor(14, 30, 15), 29, 'card 14 comes one step back, not 14 steps on');
  assert.equal(positionFor(2, 30, 15), 32);
});

test('cards are drawn around the focus, one more than stand in view, at either end too', () => {
  assert.deepEqual(windowOf(15, 7), [5, 6, 7, 8, 9]);
  assert.deepEqual(windowOf(15, 0, KF_SIDE + 1), [12, 13, 14, 0, 1, 2, 3]);
  assert.deepEqual(windowOf(15, 14, KF_SIDE + 1), [11, 12, 13, 14, 0, 1, 2]);
  assert.deepEqual(windowOf(15, 7, KF_SIDE_WIDE + 1), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(windowOf(3, 1), [0, 1, 2], 'fewer kinds than the deck holds: all of them, in order');
  assert.deepEqual(windowOf(0, 0), []);
});

test('the pose: the focus flat and whole, its neighbours turned, back, smaller and shaded (comp v2)', () => {
  const c = cardPose(0);
  assert.deepEqual([c.x, c.z, c.turn, c.scale, c.shade, c.pan, c.label, c.cue, c.opacity], [0, -0, -0, 1, 0, -0, 1, 1, 1]);
  const r = cardPose(1);
  assert.equal(r.x, 172, 'the first neighbour 172 px out');
  assert.equal(r.z, -140);
  assert.equal(r.turn, -24);
  assert.ok(near(r.scale, 0.88));
  assert.ok(near(r.shade, 0.34));
  assert.equal(r.pan, -11, 'the photo shifts 11 percent per step');
  assert.equal(r.cue, 0, 'the open disc only on the card in focus');
  assert.equal(cardPose(2).x, 242, 'then 70 px per step');
  assert.equal(cardPose(-2).x, -242);
  assert.equal(cardPose(-1).turn, 24, 'the left side turns the other way');
  assert.equal(cardPose(3).turn, -24 * 1.6, 'the turn stops growing');
  assert.ok(near(cardPose(3).scale, 1 - 2.2 * 0.12), 'and so does the shrink');
  assert.equal(cardPose(3).shade, 0.55);
  assert.ok(cardPose(1).layer > cardPose(2).layer && cardPose(0).layer > cardPose(1).layer, 'the focus on top');
  assert.ok(near(cardPose(0.5).x, 86), 'halfway between two cards while dragging');
});

test('the next card fades in at the edge of the view; more stand in view from 1024 px', () => {
  assert.equal(cardPose(2, { side: 2 }).opacity, 1);
  assert.equal(cardPose(2.6, { side: 2 }).opacity, 0);
  assert.ok(cardPose(2.35, { side: 2 }).opacity > 0 && cardPose(2.35, { side: 2 }).opacity < 1);
  assert.equal(cardPose(3, { side: 2 }).opacity, 0);
  assert.equal(cardPose(4, { side: KF_SIDE_WIDE }).opacity, 1);
});

test('the deck spreads with its width: the comp on a phone, more and further apart on a tablet and from 1024 px', () => {
  assert.deepEqual(deckLayout(390), { side: KF_SIDE, first: DECK.first, step: DECK.step });
  assert.deepEqual(deckLayout(360), deckLayout(390));
  assert.deepEqual(deckLayout(759), deckLayout(390));
  const tab = deckLayout(820);
  const wide = deckLayout(1186);
  assert.equal(tab.side, 3);
  assert.equal(wide.side, KF_SIDE_WIDE);
  // The outer card's far edge, after the perspective (1100 px), stays inside the deck.
  for (const [w, l] of [[390, deckLayout(390)], [820, tab], [1186, wide], [1024, deckLayout(1024)], [760, deckLayout(760)]]) {
    const p = cardPose(l.side, l);
    const k = 1100 / (1100 - p.z);
    const edge = (p.x + (DECK.w / 2) * p.scale) * k;
    if (w >= 760) assert.ok(edge < w / 2, `${w}: the outer card ends at ${Math.round(edge)} of ${w / 2}`);
  }
  assert.equal(cardPose(1, wide).x, 250);
  assert.equal(cardPose(2, wide).x, 390);
});

test('reduced motion: no turn, no depth, no pan; places and sizes stay', () => {
  const f = cardPose(1, { flat: true });
  assert.equal(f.turn, 0);
  assert.equal(f.z, 0);
  assert.equal(f.pan, 0);
  assert.equal(f.x, 172);
  assert.ok(near(f.scale, 0.88));
});

test('the spring settles on the target with a little overshoot, and rests there', () => {
  let s = { pos: 0, vel: 0, done: false };
  let max = 0;
  let frames = 0;
  while (!s.done && frames < 600) { s = springStep(s.pos, s.vel, 1, 1 / 60); max = Math.max(max, s.pos); frames++; }
  assert.ok(s.done, 'it comes to rest');
  assert.equal(s.pos, 1);
  assert.equal(s.vel, 0);
  assert.ok(max > 1.001 && max < 1.15, `a small overshoot (${max.toFixed(3)})`);
  assert.ok(frames < 120, `under two seconds (${frames} frames)`);
});

test('a long frame does not throw the spring off', () => {
  const s = springStep(0, 0, 1, 0.5);
  assert.ok(Number.isFinite(s.pos) && s.pos > 0 && s.pos < 1.3);
});

test('the drag speed counts the last 100 ms only, in cards per second', () => {
  assert.equal(dragVelocity([]), 0);
  assert.equal(dragVelocity([{ x: 0, t: 0 }]), 0);
  // 172 px to the left in 100 ms is one card on in a tenth of a second.
  assert.ok(near(dragVelocity([{ x: 300, t: 0 }, { x: 172, t: 100 }, { x: 0, t: 200 }]), 10));
  assert.ok(dragVelocity([{ x: 0, t: 0 }, { x: 86, t: 50 }]) < 0, 'a drag to the right goes back');
  assert.equal(dragVelocity([{ x: 0, t: 0 }, { x: -50, t: 10 }, { x: -50, t: 400 }]), 0, 'a finger that stopped flings nothing');
});

test('a release: the nearest card, carried by the speed up to three cards, never back after a real swipe', () => {
  assert.equal(releaseTarget({ pos: 0.2, vel: 0, from: 0, dx: -10 }), 0, 'a short slow drag springs back');
  assert.equal(releaseTarget({ pos: 0.2, vel: 0, from: 0, dx: -KF_SWIPE_PX }), 1, 'past the threshold it always moves one');
  assert.equal(releaseTarget({ pos: -0.2, vel: 0, from: 0, dx: KF_SWIPE_PX + 5 }), -1);
  assert.equal(releaseTarget({ pos: 0.6, vel: 10, from: 0, dx: -100 }), 2, '0.6 plus 10 cards a second for 0.18 s');
  assert.equal(releaseTarget({ pos: 0.6, vel: 80, from: 0, dx: -100 }), 3, 'at most three cards');
  assert.equal(releaseTarget({ pos: 1.4, vel: 40, from: 0, dx: -300 }), 3, 'three from where the drag began');
  assert.equal(releaseTarget({ pos: -0.4, vel: -40, from: 0, dx: 200 }), -3);
  assert.equal(DECK.flingMax, 3);
});

test('a drag past the threshold is a step, a shorter one is not', () => {
  assert.equal(swipeDir(-80), 1, 'left brings the next kind');
  assert.equal(swipeDir(80), -1);
  assert.equal(swipeDir(KF_SWIPE_PX - 1), 0);
  assert.equal(swipeDir(0), 0);
});

test('the photo is asked for at its drawn width: 1280 px sources, sizes the panned photo', () => {
  assert.equal(DECK_PHOTO_W, Math.round(DECK.w * DECK.photo));
  const src = readFileSync(new URL('../src/planner/flow/KindFlow.jsx', import.meta.url), 'utf8');
  assert.match(src, /maxWidth=\{1280\}/);
  assert.match(src, /sizes=\{`\$\{DECK_PHOTO_W\}px`\}/);
  const css = readFileSync(new URL('../src/styles/96-plan-r1-deck.css', import.meta.url), 'utf8');
  assert.match(css, new RegExp(`--kd-w: ${DECK.w}px`), 'the card in CSS is the card in the maths');
  assert.match(css, new RegExp(`--kd-h: ${DECK.h}px`));
  assert.match(css, new RegExp(`--kd-photo-w: ${Math.round(DECK.photo * 100)}%`));
});

test('the kinds come from the index, only those with a photo; the season opens the deck', () => {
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

test('the component: one tab stop, aria-current on the focus, no subline, the click after a drag opens nothing', () => {
  const src = readFileSync(new URL('../src/planner/flow/KindFlow.jsx', import.meta.url), 'utf8');
  assert.match(src, /aria-current=\{on \? 'true' : undefined\} tabIndex=\{on \? 0 : -1\}/);
  assert.doesNotMatch(src, /pf\.custom\.sub/, 'owner note 71 b: no count line');
  assert.match(src, /if \(s\.swiped && e\.detail !== 0\)/, 'the click that ends a drag opens nothing, a key press still does');
  assert.match(src, /t\('pf\.custom\.allPill'\)/, 'Alles as a pill');
  assert.match(src, /onOpenKind\(slug\)/);
  assert.match(src, /'Home'/);
  assert.match(src, /'End'/);
});

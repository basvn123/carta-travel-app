// K1 (Plan round 1, owner note 71 b; round 1b, owner note 77 f): the Custom Trips deck's maths and its kinds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  kindsFrom, startIndex, inSeason, focusAt, deckPos, scrollFor, keyTarget, barThumb, cardPose,
  dragVelocity, releaseTarget, swipeDir, deckLayout, DECK, KF_SWIPE_PX,
} from '../src/planner/flow/kindFlowModel.js';

const kinds = Array.from({ length: 15 }, (_, i) => ({ slug: `k${i}`, n: 3, name: `Kind ${i}`, hero: { url: `https://x/${i}.jpg` } }));
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('the scroll position in cards names the card in focus, never past an end', () => {
  assert.equal(deckPos(344, 172), 2);
  assert.equal(deckPos(86, 172), 0.5);
  assert.equal(deckPos(100, 0), 0);
  assert.equal(focusAt(0, 15), 0);
  assert.equal(focusAt(0.49, 15), 0);
  assert.equal(focusAt(0.51, 15), 1);
  assert.equal(focusAt(-0.8, 15), 0, 'an overscroll at the start stays on the first');
  assert.equal(focusAt(16.2, 15), 14, 'and at the end on the last');
  assert.equal(focusAt(4, 0), 0);
});

test('card i is centred at i snaps; a key moves one card or to an end', () => {
  assert.equal(scrollFor(0, 172), 0);
  assert.equal(scrollFor(4, 172), 688);
  assert.equal(scrollFor(-1, 172), 0);
  assert.equal(keyTarget('ArrowRight', 3, 15), 4);
  assert.equal(keyTarget('ArrowLeft', 3, 15), 2);
  assert.equal(keyTarget('ArrowLeft', 0, 15), 0, 'the row has ends, it does not wrap');
  assert.equal(keyTarget('ArrowRight', 14, 15), 14);
  assert.equal(keyTarget('Home', 9, 15), 0);
  assert.equal(keyTarget('End', 2, 15), 14);
  assert.equal(keyTarget('Enter', 2, 15), null, 'Enter is the card\'s own click');
  assert.equal(keyTarget('ArrowRight', 0, 0), null);
});

test('the bar\'s thumb slides with the scroll, from the start of the bar to its end', () => {
  assert.equal(barThumb(0, 15), 0);
  assert.ok(near(barThumb(14, 15), 1 - DECK.thumb), 'the last card: the thumb at the bar\'s end');
  assert.ok(near(barThumb(7, 15), (1 - DECK.thumb) / 2));
  assert.ok(barThumb(7.5, 15) > barThumb(7, 15) && barThumb(7.5, 15) < barThumb(8, 15), 'between cards it stands between');
  assert.equal(barThumb(-2, 15), 0);
  assert.ok(near(barThumb(30, 15), 1 - DECK.thumb));
  assert.equal(barThumb(0, 1), 0);
  const css = readFileSync(new URL('../src/styles/96-plan-r1-deck.css', import.meta.url), 'utf8');
  assert.match(css, new RegExp(`--kd-thumb: ${DECK.thumb};`), 'the thumb in CSS is the thumb in the maths');
});

test('the pose: the focus whole and on top, its neighbours a tenth smaller, the next ones hidden behind them', () => {
  assert.deepEqual(cardPose(0), { scale: 1, layer: 100, opacity: 1 });
  for (const d of [1, -1]) assert.ok(near(cardPose(d).scale, 0.9));
  assert.ok(near(cardPose(0.5).scale, 0.95), 'halfway between two cards while scrolling');
  assert.ok(near(cardPose(5).scale, 0.8), 'and no smaller than that');
  assert.ok(cardPose(1).layer > cardPose(2).layer && cardPose(0).layer > cardPose(1).layer, 'the focus on top');
});

test('the deck spreads with its width: the comp on a phone, three whole cards in a desktop column', () => {
  for (const w of [360, 390, 430, 639, 820, 1186]) assert.equal(deckLayout(w).snap, 268, `${w}`);
  assert.equal(deckLayout(730).snap, 236);
  assert.ok(DECK.snapColumn + (DECK.w / 2) * 0.9 <= 730 / 2, 'both neighbours stand whole inside the column');
  const col = deckLayout(730);
  assert.deepEqual([0, 1, 2, -2].map((d) => cardPose(d, col).opacity), [1, 1, 0, 0], 'no sliver of a fourth card');
  assert.equal(cardPose(2, deckLayout(820)).opacity, 1);
});

test('a mouse drag\'s speed counts the last 100 ms only, in cards per second', () => {
  assert.equal(dragVelocity([]), 0);
  assert.equal(dragVelocity([{ x: 0, t: 0 }]), 0);
  // 268 px to the left in 100 ms is one card on in a tenth of a second.
  assert.ok(near(dragVelocity([{ x: 400, t: 0 }, { x: 268, t: 100 }, { x: 0, t: 200 }]), 10));
  assert.ok(dragVelocity([{ x: 0, t: 0 }, { x: 86, t: 50 }]) < 0, 'a drag to the right goes back');
  assert.equal(dragVelocity([{ x: 0, t: 0 }, { x: -50, t: 10 }, { x: -50, t: 400 }]), 0, 'a hand that stopped flings nothing');
  assert.ok(near(dragVelocity([{ x: 250, t: 0 }, { x: 0, t: 100 }], 250), 10), 'per card: the layout\'s snap');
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

test('the photo is asked for at its drawn width: 1280 px sources, sizes the card', () => {
  const src = readFileSync(new URL('../src/planner/flow/KindFlow.jsx', import.meta.url), 'utf8');
  assert.match(src, /maxWidth=\{1280\}/);
  assert.match(src, /sizes=\{`\$\{DECK\.w\}px`\}/);
  const css = readFileSync(new URL('../src/styles/96-plan-r1-deck.css', import.meta.url), 'utf8');
  assert.match(css, new RegExp(`--kd-w: ${DECK.w}px`), 'the card in CSS is the card in the maths');
  assert.match(css, new RegExp(`--kd-h: ${DECK.h}px`));
});

test('"Nu het seizoen": only the kinds the weather decides, in their own months', () => {
  assert.equal(inSeason('winter-sports', 12), true);
  assert.equal(inSeason('winter-sports', 7), false);
  assert.equal(inSeason('beach-week', 7), true);
  assert.equal(inSeason('hiking', 12), false);
  for (let m = 1; m <= 12; m += 1) assert.equal(inSeason('city', m), false, 'a city break has no one season');
  assert.equal(inSeason('nope', 7), false);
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

test('the component: native scroll-snap, one tab stop, aria-current on the focus, no dots, the click after a drag opens nothing', () => {
  const src = readFileSync(new URL('../src/planner/flow/KindFlow.jsx', import.meta.url), 'utf8');
  assert.match(src, /aria-current=\{on \? 'true' : undefined\} tabIndex=\{on \? 0 : -1\}/);
  assert.doesNotMatch(src, /pf\.custom\.sub/, 'owner note 71 b: no count line');
  assert.match(src, /if \(s\.swiped && e\.detail !== 0\)/, 'the click that ends a drag opens nothing, a key press still does');
  assert.match(src, /t\('pf\.custom\.allPill'\)/, 'Alles as a pill');
  assert.match(src, /onOpenKind\(slug\)/);
  assert.match(src, /keyTarget\(e\.key/, 'arrows, Home and End');
  assert.match(src, /addEventListener\('scroll', onScroll, \{ passive: true \}\)/, 'the pose follows the native scroll');
  assert.match(src, /requestAnimationFrame\(paint\)/, 'one paint a frame');
  assert.match(src, /deck\.scrollLeft = scrollFor\(to, lay\.snap\)/, 'the season\'s kind is centred before the first paint');
  assert.match(src, /behavior: flat \? 'auto' : 'smooth'/, 'reduced motion: no glide');
  assert.match(src, /className="kd-name"/, 'the kind\'s name on its photo');
  assert.doesNotMatch(src, /kd-now/, 'note 86 (7): no name under the deck');
  assert.match(src, /className="kd-bar"/, 'a slim bar');
  assert.doesNotMatch(src, /kd-track/, 'owner note 77 f: no dots');
  const css = readFileSync(new URL('../src/styles/96-plan-r1-deck.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /scroll-snap-type: x mandatory;/);
  assert.match(css, /scroll-snap-align: center;/);
  assert.match(css, /overflow-x: auto;/);
  // Note 86 (7): on iPhones a photo that moved by itself lay over the name, the arrow and the scrim.
  assert.match(css, /\.kd-face \{[^}]*isolation: isolate;/);
  assert.doesNotMatch(css, /@keyframes|animation:|perspective|preserve-3d/, 'nothing on a card animates by itself, no 3D layers');
});

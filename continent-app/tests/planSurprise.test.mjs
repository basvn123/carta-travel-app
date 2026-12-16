// K1, Plan round 1b (comp v6-2, owner notes 77 d and 78): Verras me picks one
// ready-made trip that fits the season, the start and the style. Pure picker,
// the title fit, source contracts and the words in six languages.
// Run: node --test tests/planSurprise.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  pickSurprise, surprisePool, surpriseInputs, fitOf, inOwnTown, monthsAhead, seeded, MIN_POOL,
} from '../src/planner/flow/surprise/pickSurprise.js';
import { linesFit } from '../src/planner/flow/surprise/fitLines.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const hero = { url: 'https://upload.wikimedia.org/x.jpg' };
const card = (id, over = {}) => ({ id, title: id, cc: 'PT', gw: 'LIS', days: 7, type: 'city', diff: 1, months: [1, 2], lat: 38.7, lon: -9.1, sub: 'Lisbon', hero, ...over });
const brussels = { kind: 'start', name: 'Brussel', iso2: 'BE', point: { lat: 50.85, lon: 4.35 } };
const couple = { id: 's1', who: { kind: 'couple', adults: 2, kids: 0, babies: 0 } };
const family = { id: 's2', who: { kind: 'family', adults: 2, kids: 2, babies: 0 } };

test('monthsAhead: next month first, wrapping the year', () => {
  assert.deepEqual(monthsAhead(12), [1, 2, 3]);
  assert.deepEqual(monthsAhead(3), [4, 5, 6]);
});

test('seeded: the same seed gives the same numbers', () => {
  const a = seeded(42); const b = seeded(42);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});

test('inputs read the style party and the start, and nothing when there is none', () => {
  const i = surpriseInputs({ style: family, where: brussels, month: 12 });
  assert.equal(i.party, 'family');
  assert.equal(i.gentle, true);
  assert.equal(i.iso2, 'BE');
  const none = surpriseInputs({ style: null, where: { kind: 'none' }, month: 6 });
  assert.equal(none.party, null);
  assert.equal(none.iso2, '');
  assert.equal(none.point, null);
});

test('never a trip in the start town: by distance or by name', () => {
  const i = surpriseInputs({ style: couple, where: brussels, month: 12 });
  assert.equal(inOwnTown(card('be-city', { cc: 'BE', lat: 50.84, lon: 4.36, sub: 'Elsewhere' }), i), true);
  assert.equal(inOwnTown(card('be-x', { cc: 'BE', lat: 0, lon: 0, sub: 'Pajottenland and Brussel' }), i), true);
  assert.equal(inOwnTown(card('be-y', { cc: 'BE', lat: 51.05, lon: 3.72, sub: 'Ghent' }), i), false);
  const pool = surprisePool([card('be-home', { cc: 'BE', lat: 50.85, lon: 4.35 }), ...['a', 'b', 'c', 'd'].map((x) => card(x))], i);
  assert.ok(!pool.some((x) => x.card.id === 'be-home'));
});

test('fit: season, reach and style are facts of the card', () => {
  const i = surpriseInputs({ style: family, where: brussels, month: 12 });
  const f = fitOf(card('a', { months: [2, 7] }), i);
  assert.equal(f.season, 2);
  assert.equal(f.reach, true);
  assert.equal(f.style, true);
  assert.equal(fitOf(card('b', { months: [7] }), i).season, null);
  assert.equal(fitOf(card('c', { gw: '' , cc: 'PT' }), i).reach, false);
  assert.equal(fitOf(card('d', { gw: '', cc: 'BE' }), i).reach, true);
  assert.equal(fitOf(card('e', { type: 'trail-running', diff: 4 }), i).style, false);
  assert.equal(fitOf(card('f', { type: 'city', diff: 3 }), i).style, false);
  // A couple fits every kind; with no style there is no style fact at all.
  assert.equal(fitOf(card('g', { type: 'trail-running', diff: 4 }), surpriseInputs({ style: couple, where: brussels, month: 12 })).style, true);
  assert.equal(fitOf(card('h'), surpriseInputs({ style: null, where: brussels, month: 12 })).style, null);
});

test('pool: a family keeps to easy kinds while enough fit, relaxes when thin', () => {
  const i = surpriseInputs({ style: family, where: brussels, month: 12 });
  const easy = ['e1', 'e2', 'e3', 'e4'].map((x) => card(x));
  const hard = ['h1', 'h2'].map((x) => card(x, { type: 'trail-running', diff: 4 }));
  const strict = surprisePool([...easy, ...hard], i);
  assert.equal(strict.length, 4);
  assert.ok(strict.every((x) => x.fit.style));
  const thin = surprisePool([easy[0], ...hard, card('h3', { type: 'trail-running', diff: 4 })], i);
  assert.ok(thin.length >= MIN_POOL);
});

test('pick: deterministic for a seed, never the previous until the pool is used up', () => {
  const i = surpriseInputs({ style: couple, where: brussels, month: 12 });
  const cards = ['a', 'b', 'c', 'd', 'e'].map((x) => card(x));
  const one = pickSurprise(cards, i, { seed: 7 });
  const two = pickSurprise(cards, i, { seed: 7 });
  assert.equal(one.card.id, two.card.id);
  let seen = [];
  const got = [];
  for (let s = 1; s <= 5; s += 1) {
    const p = pickSurprise(cards, i, { seed: s, seen });
    got.push(p.card.id);
    seen = p.seen;
  }
  assert.equal(new Set(got).size, 5, 'five picks, five different trips');
  const sixth = pickSurprise(cards, i, { seed: 99, seen });
  assert.notEqual(sixth.card.id, got[4], 'starting over never repeats the one on screen');
  assert.deepEqual(sixth.seen, [sixth.card.id]);
});

test('pick: nothing to pick gives null', () => {
  assert.equal(pickSurprise([], surpriseInputs({ month: 1 })), null);
  assert.equal(pickSurprise([card('a', { hero: null })], surpriseInputs({ month: 1 })), null);
});

test('linesFit: a title within its lines fits, a longer one does not', () => {
  assert.equal(linesFit(75, 25, 3), true);
  assert.equal(linesFit(100, 25, 3), false);
  assert.equal(linesFit(10, 0, 3), true);
});

test('Verras me opens the surprise and the journey door, with no show-all pill (note 79)', () => {
  const qt = read('src/planner/flow/home/QuickTiles.jsx');
  assert.match(qt, /<SurpriseScreen/);
  assert.doesNotMatch(qt, /onAll=/);
  assert.match(qt, /onOpenJourney\(card\.id\)/);
  const sc = read('src/planner/flow/surprise/SurpriseScreen.jsx');
  assert.match(sc, /prefersReducedMotion\(\)/);
  assert.match(sc, /useFocusTrap/);
  assert.doesNotMatch(sc, /eur|formatMoney|Money/, 'no price on the card: the journey page shows the real one');
});

test('the words are in all six languages, no dashes', () => {
  const keys = ['title', 'plan', 'again', 'close', 'sub', 'from', 'month', 'for.solo', 'for.couple', 'for.group', 'for.family', 'none'];
  for (const lang of ['nl', 'en', 'de', 'fr', 'es', 'it']) {
    const src = read(`src/i18n/${lang}.js`);
    for (const k of keys) {
      const m = src.match(new RegExp(`"pf\\.surprise\\.${k.replace('.', '\\.')}": "([^"]*)"`));
      assert.ok(m, `${lang} pf.surprise.${k}`);
      assert.doesNotMatch(m[1], /[–—]/);
    }
  }
  assert.match(read('src/i18n/nl.js'), /"pf\.surprise\.again": "Schud opnieuw"/);
});

/**
 * The page frame's own rules (K1, Explore's final round, lane P): the facts on
 * the pane, a walk's name and its two ends, the receipt that adds up without
 * a rounding line, a range's country, and "alpine" only from the ground.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toIso2 } from '../src/lib/iso3.js';
import { countryName } from '../src/lib/countryName.js';
import { regionsForCountry, regionName } from '../src/lib/regions.js';
import { clockText, namedWalk, placeFacts, splitRouteName, topFacts, warmestOf } from '../src/lib/placeFrameFacts.js';
import { printedLines } from '../src/lib/price/printedLines.js';
import { tripGrade } from '../src/lib/trailCards.js';
import { trailGrade } from '../src/lib/trailStory.js';

const t = (id, v = {}) => `${id}${Object.values(v).length ? `:${Object.values(v).join(',')}` : ''}`;
const keys = (facts) => facts.map(({ key }) => key);

test('a range\'s three letter country reads as every other code, and never throws', () => {
  assert.equal(toIso2('CHE'), 'CH');
  assert.equal(toIso2('it'), 'IT');
  assert.equal(toIso2('XKO'), 'XK');
  assert.equal(toIso2('QQQ'), null);
  assert.equal(toIso2(null), null);
  assert.equal(countryName('CHE', '', 'nl'), 'Zwitserland');
  assert.equal(countryName('QQQ', 'Somewhere', 'nl'), 'Somewhere');
  assert.equal(countryName('not a code', '', 'nl'), 'NOT A CODE');
});

test('a country lists its ranges, whichever code they carry', () => {
  const regions = [
    { id: 'GMBA:1', kind: 'range', country: 'ITA', name: 'Dolomites', counts: { mountain: 9 } },
    { id: 'COAST:IT-1', kind: 'coast', country: 'IT', name: 'Versilia', counts: { beach: 4 } },
    { id: 'GMBA:2', kind: 'range', country: 'FRA', name: 'Vosges', counts: { mountain: 5 } },
  ];
  assert.deepEqual(regionsForCountry({ regions }, 'IT', { limit: 10 }).map((r) => r.id), ['GMBA:1', 'COAST:IT-1']);
  assert.equal(regionName('Ligurian Apennines (nn)'), 'Ligurian Apennines');
  assert.equal(regionName('Alps (Western)'), 'Alps (Western)');
});

test('the pane shows four facts at most, and none the data does not hold', () => {
  assert.deepEqual(placeFacts({}, t, 'nl'), []);
  const full = placeFacts({
    carFree: true, isVillage: true, elevM: 1608, visitH: 5, best: [6, 7, 8], bestText: 'jun tot aug',
    normals: Array.from({ length: 12 }, (_, i) => [i < 7 ? i * 3 : 5, 0]), walkKm: 2.4, crowdTier: 'druk', noCar: true,
  }, t, 'nl');
  assert.deepEqual(keys(full), ['carfree', 'high', 'warm', 'walk']);
  assert.equal(full[1].value, '1.608 m');
  // A car free place does not say "without a car" as well.
  assert.ok(!keys(placeFacts({ carFree: true, noCar: true }, t)).includes('nocar'));
  assert.deepEqual(placeFacts({ elevM: 400 }, t), []);
  assert.deepEqual(keys(topFacts([null, { key: 'a', value: '' }, { key: 'b', value: 0 }, false])), ['b']);
});

test('the warmest of the best months, and a walk a day holds', () => {
  const normals = Array.from({ length: 12 }, (_, i) => [10 + i, 0]);
  assert.deepEqual(warmestOf(normals, [5, 9]), { month: 9, c: 18 });
  assert.equal(warmestOf(normals, []), null);
  assert.equal(warmestOf(null, [5]), null);
  const walks = [{ name: 'Long', km_len: 30, rating: 10 }, { name: 'Stage', km_len: 8, rating: 9, stage: 1 }, { name: 'Loop', km_len: 7, rating: 6 }];
  assert.equal(namedWalk(walks).name, 'Loop');
});

test('hours and minutes, and a walk\'s name with its two ends', () => {
  assert.equal(clockText(295, t), 'xp.f.hm:4,55');
  assert.equal(clockText(1800, t), 'xp.f.h:30');
  assert.equal(clockText(43, t), '45 min');
  assert.equal(clockText(0, t), '');
  assert.deepEqual(splitRouteName('Sentiero Verde Azzurro: Riomaggiore - Monterosso'),
    { name: 'Sentiero Verde Azzurro', from: 'Riomaggiore', to: 'Monterosso' });
  assert.equal(splitRouteName('King Charles III England Coast Path: A - B - C'), null);
  assert.equal(splitRouteName('Tour des Combins'), null);
});

test('a receipt adds up to its total without a rounding line', () => {
  assert.deepEqual(printedLines([{ eur: 60.4 }, { eur: 30.4 }, { eur: 12.4 }], 103.2), [61, 30, 12]);
  for (const total of [88.49, 88.5, 91]) {
    assert.equal(printedLines([{ eur: 40.5 }, { eur: 40.5 }, { eur: 7.4 }], total).reduce((a, b) => a + b, 0), Math.round(total));
  }
  assert.deepEqual(printedLines([], 10), []);
});

test('alpine is a word for the ground: our own reading of the effort never says it', () => {
  assert.equal(tripGrade({ f: { g: 'alpine', gs: 'derived' } }), 'very_hard');
  assert.equal(tripGrade({ f: { g: 'alpine', gs: 'sac' } }), 'alpine');
  assert.equal(tripGrade({ f: { g: 'hard', gs: 'derived' } }), 'hard');
  assert.equal(tripGrade(null), null);
  assert.equal(trailGrade({ f: { g: 'alpine', gs: 'derived' } }), 'very_hard');
});

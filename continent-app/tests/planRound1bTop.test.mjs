// K1, Plan round 1b, lane T (comp v6, owner notes 77 and 78): the top that
// stretches on a pull, Van naming a country once, and the kind sheet's trip
// under way. Run: node --test tests/planRound1bTop.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stretchScale } from '../src/planner/flow/home/usePullStretch.js';
import { countryCodeOf, fromLabel } from '../src/planner/flow/home/fromLabel.js';
import { tripOnNow } from '../src/planner/flow/home/tripOnNow.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('stretchScale: the photo grows by exactly the pull, from its foot; no pull, no change', () => {
  assert.equal(stretchScale(90, 300), 1.3);
  assert.equal(stretchScale(0, 300), 1);
  assert.equal(stretchScale(-20, 300), 1);
  assert.equal(stretchScale(50, 0), 1);
});

test('countryCodeOf: a country in English or the app language, never a town', () => {
  assert.equal(countryCodeOf('Belgium', 'nl'), 'BE');
  assert.equal(countryCodeOf('België', 'nl'), 'BE');
  assert.equal(countryCodeOf('belgium'), 'BE');
  assert.equal(countryCodeOf('Brussels', 'nl'), null);
  assert.equal(countryCodeOf('', 'nl'), null);
});

test('fromLabel: a country once, in the app language; a town over its country', () => {
  assert.deepEqual(fromLabel({ kind: 'start', name: 'Belgium', country: 'Belgium', iso2: 'BE' }, 'nl'), { big: 'België', sub: '' });
  assert.deepEqual(fromLabel({ kind: 'start', name: 'Belgium', country: '', iso2: null }, 'de'), { big: 'Belgien', sub: '' });
  assert.deepEqual(fromLabel({ kind: 'here', name: 'Brussels', country: 'Belgium', iso2: 'BE' }, 'nl', 'Brussel'), { big: 'Brussel', sub: 'België' });
  assert.deepEqual(fromLabel({ kind: 'start', name: 'Ghent', country: 'Belgium', iso2: 'BE' }, 'en'), { big: 'Ghent', sub: 'Belgium' });
  assert.deepEqual(fromLabel({ kind: 'none', name: '' }, 'nl'), { big: '', sub: '' });
});

test('tripOnNow: the trip under way, its day and its length, from the dates', () => {
  const trips = [
    { name: 'Later', start: '2027-02-01', end: '2027-02-10' },
    { name: 'Testgroep', start: '2026-12-01', end: '2026-12-25' },
  ];
  assert.deepEqual(tripOnNow(trips, '2026-12-16'), { name: 'Testgroep', day: 16, days: 25 });
  assert.deepEqual(tripOnNow(trips, '2026-12-01'), { name: 'Testgroep', day: 1, days: 25 });
  assert.equal(tripOnNow(trips, '2026-12-26'), null);
  assert.equal(tripOnNow([{ name: 'No end', start: '2026-12-01' }], '2026-12-16'), null);
  assert.equal(tripOnNow([], '2026-12-16'), null);
});

test('the kind sheets: one tap goes on, no Ga verder, no Annuleer; Naar still lands on Tell', () => {
  const src = read('src/planner/flow/PlanFlow.jsx');
  const kind = src.slice(src.indexOf('function KindSheet('));
  assert.doesNotMatch(kind, /pf\.continue|pf\.cancel/);
  assert.match(kind, /onClick=\{onNew\}/);
  assert.match(kind, /onClick=\{onNow\}/);
  assert.match(kind, /onClick=\{onPast\}/);
  assert.match(src, /now=\{tripOnNow\(trips, todayISO\(\)\)\}/);
  const onTrip = src.slice(src.indexOf('function OnTripSheet('), src.indexOf('function KindSheet('));
  for (const v of ['day', 'add', 'today']) assert.match(onTrip, new RegExp(`onPick\\('${v}'\\)`));
  assert.match(src, /if \(\(s\.note \|\| ''\)\.trim\(\) \|\| tellNext\.current\) \{ tellNext\.current = false; fastNext\.current = false; go\('tell'\); return; \}/,
    'after "Een nieuwe reis", a door that asked for Tell (Naar) lands on Tell');
});

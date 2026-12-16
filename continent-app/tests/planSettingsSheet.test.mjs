// K1 Plan round 2, lane S: the words Reisinstellingen shows for a value
// (src/planner/flow/tripSettingsText.js). When reads as the ticket does, "1 tot
// 6 mei" (bug 19: it read "15 jan 2027, 22 jan 2027"), and the lane's new
// keys stand in all six languages.
// Run: node --test tests/planSettingsSheet.test.mjs (from continent-app/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { whenValue, peopleValue, partySize } from '../src/planner/flow/tripSettingsText.js';

const NL = {
  'friends.dateJoin': 'tot',
  'ps.r2.whenMonths': '{n} nachten in {months}',
  'ps.r2.whenAny': 'Flexibel, {n} nachten',
  'ps.r2.people': '{n} personen',
  'ps.r2.person': '1 persoon',
};
const t = (k, v = {}) => (NL[k] || k).replace(/\{(\w+)\}/g, (_, x) => String(v[x]));
const months = [{ m: 5, label: 'mei' }, { m: 6, label: 'juni' }];

test('fixed dates read "1 tot 6 mei", never a comma list with years', () => {
  assert.equal(whenValue(t, { mode: 'exact', start: '2027-05-01', end: '2027-05-06' }, { lang: 'nl', bcp47: 'nl-BE' }), '1 tot 6 mei');
  assert.equal(whenValue(t, { mode: 'exact', start: '2027-01-15', end: '2027-01-22' }, { lang: 'nl', bcp47: 'nl-BE' }), '15 tot 22 januari');
  assert.equal(whenValue(t, { mode: 'exact', start: '2027-05-01' }, { lang: 'nl', bcp47: 'nl-BE' }), '1 mei');
});

test('months say the nights and the months, any time says flexible', () => {
  assert.equal(whenValue(t, { mode: 'months', months: [5], nights: 5 }, { lang: 'nl', bcp47: 'nl-BE', months }), '5 nachten in mei');
  assert.equal(whenValue(t, { mode: 'months', months: [5, 6], nights: 5 }, { lang: 'nl', bcp47: 'nl-BE', months }), '5 nachten in mei of juni');
  assert.equal(whenValue(t, { mode: 'any', nights: 7 }, { lang: 'nl' }), 'Flexibel, 7 nachten');
  assert.equal(whenValue(t, { mode: 'unsure' }, { lang: 'nl' }), '');
  assert.equal(whenValue(t, null, {}), '');
});

test('who counts everyone, babies too', () => {
  assert.equal(partySize({ adults: 2, kids: 1, babies: 1 }), 4);
  assert.equal(peopleValue(t, { adults: 2, kids: 0, babies: 0 }), '2 personen');
  assert.equal(peopleValue(t, { adults: 1 }), '1 persoon');
});

test('every ps.r2 key stands in all six languages, without dashes or middots', () => {
  const read = (l) => readFileSync(new URL(`../src/i18n/${l}.js`, import.meta.url), 'utf8');
  const keysOf = (src) => new Set([...src.matchAll(/"(ps\.r2\.[\w.:]+)":/g)].map((m) => m[1]));
  const nl = keysOf(read('nl'));
  assert.ok(nl.size >= 20, 'the lane keys are in nl.js');
  for (const l of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
    const src = read(l);
    const keys = keysOf(src);
    for (const k of nl) assert.ok(keys.has(k), `${l}.js has ${k}`);
    for (const m of src.matchAll(/"ps\.r2\.[\w.:]+": "([^"]*)"/g)) {
      assert.ok(!/[–—·]/.test(m[1]), `${l}: no dash or middot in "${m[1]}"`);
    }
  }
});

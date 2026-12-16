// K1 Plan round 2, lane F: the pure parts of the flow.
//   - ticketText: "1 tot 6 mei", never "mei tot 5 nachten" (bug 19)
//   - flowBack.backPlan: Back from the trips goes to the last question (bug 8)
//   - startLocalNames: "Gent" and "Antwerpen" find the town, named in the reader's language (bug 11)
// Run: node --test tests/planR2Flow.test.mjs (from continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { rangeText, whenShort } from '../src/planner/flow/ticket/ticketText.js';
import { backPlan, isQuestionScreen } from '../src/planner/flow/flowBack.js';
import { gazetteerHits, mergeTownHits } from '../src/browse/settings/startLocalNames.js';

const t = (k, v = {}) => ({
  'pf.r2.range': `${v.a} tot ${v.b}`,
  'pf.r2.whenNights': `${v.when}, ${v.n} nachten`,
  'pf.r2.cheapest': 'Goedkoopst',
}[k] || k);

test('bug 19: the dates read as a range, the months with their nights', () => {
  assert.equal(rangeText('2027-05-01', '2027-05-06', { t, locale: 'nl' }), '1 tot 6 mei');
  assert.match(rangeText('2027-04-28', '2027-05-03', { t, locale: 'nl' }), /^28 apr\.? tot 3 mei$/);
  assert.equal(whenShort({ mode: 'months', months: [5], nights: 5 }, { t, monthName: () => 'mei' }), 'mei, 5 nachten');
  assert.equal(whenShort({ mode: 'any', months: [], nights: 7 }, { t }), 'Goedkoopst, 7 nachten');
  assert.equal(whenShort({ mode: 'exact', start: '', end: '', months: [], nights: 7 }, { t }), '');
});

test('bug 8: Back from the trips is one browser step when the question is right under them, else Plan opens on it', () => {
  const kept = { screen: 'from', last: true };
  const mark = { tripId: 't1', len: 5 };
  assert.equal(backPlan({ kept, mark, tripId: 't1', state: { cartaTab: 'trip' }, length: 6 }), 'pop');
  assert.equal(backPlan({ kept, mark, tripId: 't1', state: { cartaTab: 'trip' }, length: 9 }), 'plan');
  assert.equal(backPlan({ kept, mark: null, tripId: 't1', state: {}, length: 2 }), 'plan');
  // Verras me asked nothing: no question to go back to.
  assert.equal(backPlan({ kept: null, mark, tripId: 't1', state: {}, length: 6 }), null);
  assert.equal(isQuestionScreen('kind'), false);
  assert.equal(isQuestionScreen('ages'), true);
});

const towns = [
  { names: ['Gent', 'Ghent', 'Gante', 'Gand'], folds: ['gent', 'ghent', 'gante', 'gand'], lat: 51.05, lon: 3.7167, cc: 'BE', pop: 265086, l: { en: 'Ghent', fr: 'Gand' } },
  { names: ['Nogent'], folds: ['nogent'], lat: 48.3, lon: 5.3, cc: 'FR', pop: 4000, l: {} },
  { names: ['Antwerp', 'Antwerpen'], folds: ['antwerp', 'antwerpen'], lat: 51.22, lon: 4.4, cc: 'BE', pop: 529247, l: { nl: 'Antwerpen' } },
];

test('bug 11: Dutch names find the town and the row reads in the reader\'s language', () => {
  const g = gazetteerHits(towns, 'Gent', 'nl');
  assert.equal(g.length, 1);
  assert.equal(g[0].name, 'Gent');
  assert.equal(gazetteerHits(towns, 'Antwerpen', 'nl')[0].name, 'Antwerpen');
  assert.equal(gazetteerHits(towns, 'Ghent', 'en')[0].name, 'Ghent');
  // The catalogue's own Ghent keeps its id and takes the reader's name; no second row.
  const merged = mergeTownHits([{ id: 'GNT', name: 'Ghent', lat: 51.05, lon: 3.72, iso2: 'BE' }], g);
  assert.deepEqual(merged.map((x) => [x.id || '', x.name]), [['GNT', 'Gent']]);
});

import { saidPieces, saidRanges } from '../src/planner/flow/ticket/saidMarks.js';

test('Tell: the understood words are marked, one underline per phrase', () => {
  const text = 'Een stedentrip in mei, 5 nachten met mijn partner';
  const fields = { when: { said: 'in mei' }, nights: { said: '5 nachten' }, who: { said: 'met mijn partner' }, likes: { said: 'stedentrip' } };
  const marked = saidPieces(text, saidRanges(text, fields)).filter((p) => p.said).map((p) => p.text);
  assert.deepEqual(marked, ['stedentrip', 'in mei', '5 nachten', 'met mijn partner']);
  // A word inside another word is never marked ("mei" in "meivakantie").
  assert.deepEqual(saidRanges('meivakantie', { when: { said: 'mei' } }), []);
  assert.deepEqual(saidPieces('', []), []);
});

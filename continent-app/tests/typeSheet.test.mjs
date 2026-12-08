// K1 (reel tabs v2, Plan home): the typed sheet's seed, its chips and what reaches Tell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sheetSeed, typedChips, saidOf, cutSaid, togglePhrase } from '../src/planner/flow/typeSheetModel.js';
import { makeSeed } from '../src/lib/plan/seed.js';
import { tripVocab } from '../src/lib/plan/parseTrip.js';

const destinations = {
  lisbon: { id: 'lisbon', city: 'Lisbon', name: 'Lisbon', country: 'Portugal', iso2: 'PT', lat: 38.72, lon: -9.14 },
  porto: { id: 'porto', city: 'Porto', name: 'Porto', country: 'Portugal', iso2: 'PT', lat: 41.15, lon: -8.61 },
};
const ctx = { vocab: tripVocab({ destinations, lang: 'en' }), lang: 'en', destinations, origins: {} };
const opts = { monthName: (m) => ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m], money: (n) => `EUR ${n}` };

test('the seed: a tapped place and budget are pinned, the month only prefills When', () => {
  const raw = sheetSeed({ place: { kind: 'place', id: 'lisbon', iso2: 'PT', name: 'Lisbon' }, month: 5, budget: 800 });
  const seed = makeSeed(raw);
  assert.equal(seed.source, 'door');
  assert.deepEqual(seed.places, [{ kind: 'place', id: 'lisbon', iso2: 'PT', name: 'Lisbon' }]);
  assert.equal(seed.when.mode, 'months');
  assert.deepEqual(seed.when.months, [5]);
  assert.deepEqual(seed.budget, { eur: 800, kind: 'total', per: 'person', mode: 'soft' });
  assert.deepEqual(seed.pins, ['places', 'budget']);
});

test('the seed: a country, any month, and nothing tapped', () => {
  const c = makeSeed(sheetSeed({ place: { kind: 'country', id: 'PT', iso2: 'PT', name: 'Portugal' }, month: 'any' }));
  assert.deepEqual(c.places, [{ kind: 'country', id: 'PT', iso2: 'PT', name: 'Portugal' }]);
  assert.equal(c.when.mode, 'any');
  assert.equal(c.budget, null);
  assert.equal(sheetSeed({}), null, 'no taps: no seed, the words alone go to Tell');
  assert.equal(sheetSeed({ budget: 0 }), null);
});

test('typed words are read as Tell reads them and shown as chips', () => {
  const { chips } = typedChips('Lisbon in May', ctx, opts);
  const place = chips.find((c) => c.key.startsWith('place:'));
  assert.ok(place, 'the place is a chip');
  assert.equal(place.text, 'Lisbon');
  assert.ok(chips.some((c) => c.screen === 'when'), 'the month is a chip');
  assert.ok(chips.every((c) => !c.missing), 'only what was understood, never the open questions');
  assert.deepEqual(typedChips('', ctx, opts).chips, []);
});

test('removing a typed chip cuts only its own words', () => {
  const text = 'Lisbon in May';
  const { parsed, chips } = typedChips(text, ctx, opts);
  const place = chips.find((c) => c.key.startsWith('place:'));
  const left = cutSaid(text, saidOf(parsed, place));
  assert.doesNotMatch(left, /Lisbon/i);
  assert.match(left, /May/);
  assert.equal(typedChips(left, ctx, opts).chips.some((c) => c.key.startsWith('place:')), false, 'the chip is gone on the next read');
  const when = chips.find((c) => c.key === 'when');
  const kept = cutSaid(text, saidOf(parsed, when));
  assert.match(kept, /Lisbon/);
  assert.doesNotMatch(kept, /May/);
});

test('cutSaid: whole phrases, several of them, and a figure the parser rewrote', () => {
  assert.equal(cutSaid('Porto and Lisbon in June', 'Lisbon'), 'Porto and in June');
  assert.equal(cutSaid('Porto, Lisbon in June', 'Porto, Lisbon'), 'in June');
  assert.equal(cutSaid('a week, budget €800', 'budget eur 800'), 'a week');
  assert.equal(cutSaid('Lisbon', ''), 'Lisbon');
  assert.equal(cutSaid('Lisbonne', 'Lisbon'), 'Lisbonne', 'never a part of another word');
});

test('a not-sure phrase goes into the field and comes out again', () => {
  const on = togglePhrase('in May', 'Somewhere warm');
  assert.equal(on, 'in May somewhere warm');
  assert.equal(togglePhrase(on, 'Somewhere warm'), 'in May');
  assert.equal(togglePhrase('', 'A city'), 'a city');
});

test('the sheet hands the text over unchanged and keeps the door\'s contract', () => {
  const src = readFileSync(new URL('../src/planner/flow/TypeSheet.jsx', import.meta.url), 'utf8');
  assert.match(src, /const line = text\.trim\(\);/);
  assert.match(src, /onStart\(\{ text: line, seed, tell: tell \|\| Boolean\(line\) \}\)/);
  assert.match(src, /maxLength=\{600\}/);
  assert.match(src, /noTokens: true/);
  // K1 (checkpoint D1): the interim "I've booked something" row is gone; the booking row stands on Tell and on Booked.
  assert.doesNotMatch(src, /pf\.type\.booked|tsh-booked/, 'no interim way to the booking upload');
  const flow = readFileSync(new URL('../src/planner/flow/QuestionScreen.jsx', import.meta.url), 'utf8');
  assert.match(flow, /id === 'booked' && store/, 'the booking row stands on "What have you booked already?"');
  assert.match(flow, /<BookingRow reader=\{reader\} \/>/, 'and on Tell');
});

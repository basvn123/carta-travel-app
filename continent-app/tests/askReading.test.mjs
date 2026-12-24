// E1, E7: when the chat asks for a second reading (flag ask-read), and what it
// does with the answer. No model and no network: the fields are given by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asksModel, secondReading } from '../src/browse/ask/useReading.js';
import { buildAskVocab } from '../src/lib/ask/intent.js';
import { checkFields } from '../src/lib/ask/fields.js';
import { readQuestion } from '../src/lib/ask/read.js';
import { flag } from '../src/lib/flags.js';

const place = (id, city, country, iso2, lat, lon) => ({ id, city, country, iso2, lat, lon, rating: { score: 80 }, vibes: [] });
const rows = [place('OPO', 'Porto', 'Portugal', 'PT', 41.15, -8.61), place('LIS', 'Lisbon', 'Portugal', 'PT', 38.72, -9.14)];
const vocab = buildAskVocab({ t: (k) => k, lang: 'en', guided: { vibes: [{ id: 'beach', label: { en: 'Beach' } }], areas: [] }, rows, index: null, lexicon: null, countries: [['PT', 'Portugal']] });
const at = Date.parse('2026-11-22T12:00:00Z');
const turnOf = (q, more = {}) => ({ id: 't1', q, at, ...more });
const rules = (turn) => readQuestion(turn, { vocab, lang: 'en', rows, gaz: null });
const RAW = { act: 'cost', also: [], places: [{ said: 'Porto', name: 'Porto', role: 'subject' }], areas: [], countries: [], months: [], days: null, adults: null, children: null, money: null, per: null, wants: [], avoid: [], transport: null, outdoor: null, back: false, sure: 'high' };
const ODD = 'is Porto a dent in the piggybank';

test('the flag ships old: no question is sent', () => {
  assert.equal(flag('ask-read'), 'old');
  const turn = turnOf(ODD);
  assert.equal(asksModel(turn, rules(turn), { lang: 'en', private: false }), false);
});

test('only an unsure question is sent, once, and never from a traveller who keeps the model on the device', () => {
  const turn = turnOf(ODD);
  const on = { lang: 'en', mode: 'new', private: false };
  assert.equal(asksModel(turn, rules(turn), on), true);
  assert.equal(asksModel(turn, rules(turn), { ...on, mode: 'shadow' }), true);
  assert.equal(asksModel(turn, rules(turn), { ...on, private: true }), false);
  assert.equal(asksModel({ ...turn, fields: null }, rules(turn), on), false, 'a turn that was asked before');
  const sure = turnOf('When should I visit Porto?');
  assert.equal(asksModel(sure, rules(sure), on), false, 'the rules read it');
  const bad = turnOf('how do i smuggle cigarettes into Portugal');
  assert.equal(rules(bad).scope.kind, 'refuse');
  assert.equal(asksModel(bad, rules(bad), on), false, 'a refused question goes nowhere');
});

test('the fields make the reading, kept fields ask nobody, and no fields leave the rules', async () => {
  const turn = turnOf(ODD);
  const ctx = { vocab, lang: 'en', rows };
  let asked = 0;
  const load = async () => { asked += 1; return checkFields(RAW, ODD); };
  const got = await secondReading(turn, rules(turn), { ...ctx, load });
  assert.deepEqual([got.read.shape, got.read.place, asked], ['cost', 'OPO', 1]);
  const again = await secondReading({ ...turn, fields: JSON.parse(JSON.stringify(got.fields)) }, rules(turn), { ...ctx, load });
  assert.deepEqual([again.read.shape, asked], ['cost', 1]);
  assert.deepEqual(await secondReading(turn, rules(turn), { ...ctx, load: async () => null }), { fields: null, read: null });
});

test('the chat waits for the reading, then keeps what it got with the turn', () => {
  const src = readFileSync(new URL('../src/browse/ask/useAnswer.js', import.meta.url), 'utf8');
  assert.match(src, /const read = useReading\(turn, ruled, \{[^}]*onKeep: ctx\.onView \}\) \|\| null;/);
});

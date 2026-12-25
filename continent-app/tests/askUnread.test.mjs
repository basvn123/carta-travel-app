// E1, E7: a name nothing can read is said, and no place is shown as its answer.
// Measured before on names nobody had tuned on: 79 of 1,278 lines gave places
// and named only words like "how many days" as missed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogueAvailable, offlineKit } from '../scripts/eval/ask-eval.mjs';
import { readTurn } from '../scripts/eval/adapters/any-question.mjs';
import { answerView } from '../src/browse/ask/answerView.js';
import { unknownNote } from '../src/lib/ask/compose.js';
import { inLonger, unreadNames } from '../src/lib/ask/unread.js';
import { catalogueRows } from '../src/lib/catalogueRows.js';

const skip = !catalogueAvailable() && 'no shipped catalogue (set CARTA_PUBLIC)';
const kit = skip ? null : await offlineKit();
const byId = skip ? null : new Map(kit.cat.rows.map((p) => [p.id, p]));
const at = Date.parse('2026-12-24T12:00:00Z');
const read = (lang, q) => readTurn({ q, at }, { vocab: kit.vocabs[lang], lang, rows: kit.cat.rows });
const view = (lang, r) => answerView({ read: r, turn: { q: r.q }, kindRows: r.kind ? [] : null, today: new Date(at) }, { t: kit.tFor(lang), lang, byId, rows: kit.cat.rows, guided: kit.cat.guided, trip: null, labels: {}, model: null });

test('names are found in the words of the question, German nouns with care', () => {
  const said = (q, unknown, lang = 'en') => unreadNames(q, unknown, { lang }).map((x) => `${x.said}${x.sure ? '' : '?'}${x.tied ? '*' : ''}`);
  assert.deepEqual(said('Cycling near Joan of Arc', ['joan', 'arc']), ['Joan of Arc*']);
  assert.deepEqual(said('Rome of Gilgamesj?', ['gilgamesj'], 'nl'), ['Gilgamesj*']);
  assert.deepEqual(said('Fietsen bij Gilgamesj', ['fietsen', 'gilgamesj'], 'nl'), ['Gilgamesj*']);
  assert.deepEqual(said('Was kostet eine Woche mit Kinderwagen', ['kinderwagen'], 'de'), ['Kinderwagen?']);
  assert.deepEqual(said('Radfahren bei Gilgamesch', ['gilgamesch'], 'de'), ['Gilgamesch*']);
  assert.deepEqual(said('in der Nähe von Gilgamesch', ['nahe', 'gilgamesch'], 'de'), ['Gilgamesch*']);
  assert.deepEqual(said("I'm tired. Somewhere warm", ['tired', 'i m']), []);
  assert.deepEqual(said('a week in june', ['week']), []);
});

test('a name inside a longer strange one is only a part of it', () => {
  assert.ok(inLonger('days for Carnegie Hall', 'Hall', ['carnegie']));
  assert.ok(!inLonger('Dom van Frankfurt', 'Frankfurt', ['dom'], { lang: 'nl' }));
  assert.ok(!inLonger('Lohnt Meteora im Mai', 'Meteora', ['lohnt'], { lang: 'de' }));
});

test('what hangs on a name nobody knows gets no places, in six languages', { skip }, () => {
  for (const [lang, q] of [['en', 'cycling near Gilgamesh'], ['nl', 'hoeveel dagen heb ik nodig voor Gilgamesj'], ['de', 'wir möchten in der Nähe von Gilgamesch übernachten'],
    ['fr', 'faire du vélo près de Gilgamesh'], ['es', 'queremos dormir cerca de Gilgamesh'], ['it', 'in bici vicino a Gilgamesh'], ['nl', 'we willen slapen vlakbij Carnegie Hall']]) {
    const r = read(lang, q);
    const v = view(lang, r);
    assert.equal(r.lost, true, q);
    assert.deepEqual([v.type, v.cards || [], !!v.writes], ['none', [], false], q);
    assert.match(v.notes.join(' '), /Gilgames|Carnegie Hall/, q);
  }
});

test('the known half of "Rome or Gilgamesh" is answered and the other half said', { skip }, () => {
  for (const [lang, q] of [['en', 'Rome or Gilgamesh?'], ['nl', 'Rome of Gilgamesj?'], ['de', 'Rom oder Gilgamesch?'], ['es', '¿Roma o Gilgamesh?']]) {
    const r = read(lang, q);
    assert.deepEqual([r.place, r.lost], ['FCO', undefined], q);
    assert.match(view(lang, r).notes[0], /Gilgames/, q);
  }
});

test('a place that was read keeps its answer', { skip }, () => {
  for (const [lang, q, id] of [['de', 'wie sicher ist Neapel nachts alleine als Frau', 'NAP'], ['nl', 'Dom van Frankfurt met de kinderen', 'FRA'], ['en', 'Bergen in May', null]]) {
    const r = read(lang, q);
    assert.equal(r.lost, undefined, q);
    if (id) assert.deepEqual([r.place, r.unread], [id, undefined], q);
  }
});

test('to see is no lake in English', { skip }, () => {
  for (const q of ['what is there to see around Rome', 'things to see near Lisbon', 'what can we see in Porto']) assert.equal(read('en', q).intent.facets.vibe, undefined, q);
  assert.equal(read('de', 'Dörfer am See').intent.facets.vibe, 'lake');
});

test('the note names no word the question was only asked with', () => {
  const t = (k, v) => v.word;
  assert.equal(unknownNote({ unknown: ['willen', 'slapen', 'gilgamesj'] }, t), 'gilgamesj');
  assert.equal(unknownNote({ unknown: ['hoeveel', 'dagen'] }, t), null);
});

test('the app and the tests read the same rows: one Paris, with its middle and its people', () => {
  const rows = catalogueRows({
    CDG: { city: 'Paris (CDG)', tier: 'airport', lat: 49, lon: 2.5, city_lat: 48.86, city_lon: 2.35, geonames: { population: 2e6 }, guide: { text: 'x' } },
    ORY: { city: 'Paris (Orly)', tier: 'airport', gateway_of: 'CDG', lat: 48.7, lon: 2.4 },
  });
  assert.deepEqual(rows.map((r) => [r.id, r.city, r.city_lat, r.geonames.population, r.guide.text]), [['CDG', 'Paris', 48.86, 2e6, 'x']]);
});

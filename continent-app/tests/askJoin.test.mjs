// The join (E7 in the K1 chat): one question through the functions the chat
// uses, readQuestion and answerView, on the shipped catalogue. What Viantra
// does not answer ends in one line and a way on; every question the chat
// answered before the scope rule came in keeps its type.
// The gazetteer is given by hand, as the chat hands it over: no fetch.
// Run: npm test (continent-app/).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalogueAvailable, offlineKit } from '../scripts/eval/ask-eval.mjs';
import { DECLINED, Q, TYPE } from '../scripts/lib/askQuestions.mjs';
import { answerView } from '../src/browse/ask/answerView.js';
import { asksClimb } from '../src/lib/ask/kinds.js';
import { findFacts } from '../src/lib/ask/rank.js';
import { readQuestion } from '../src/lib/ask/read.js';
import { kmBetween } from '../src/lib/guidedSearch.js';

const skip = !catalogueAvailable() && 'no shipped catalogue (set CARTA_PUBLIC)';
const AT = Date.parse('2026-12-23T12:00:00Z');
const town = (name, cc, lat, lon, pop) => ({ names: [name], folds: [name.toLowerCase()], cc, lat, lon, pop });
const TOWNS = [town('Quimper', 'FR', 48, -4.1, 63000), town('Husum', 'DE', 54.48, 9.05, 23000)];
const GAZ = { towns: TOWNS, areas: null };

const kit = skip ? null : await offlineKit();
const vocab = (lang) => kit.vocabs[lang];
/** As useAnswer.js reads it: `asked` is the name it had to look up. */
function ask(q, lang = 'nl', more = {}, gaz = GAZ) {
  const ctx = { vocab: vocab(lang), lang, rows: kit.cat.rows };
  const first = readQuestion({ q, at: AT, ...more }, ctx);
  return { read: first.lookUp ? readQuestion({ q, at: AT, ...more }, { ...ctx, gaz }) : first, asked: first.lookUp };
}
function view(read, lang = 'nl', trip = { origin: 'BRU' }) {
  const byId = new Map(kit.cat.rows.map((p) => [p.id, p]));
  return answerView({ read, turn: {} }, { t: kit.tFor(lang), lang, byId, trip, labels: { area: (a) => a }, model: null });
}

test('every question of the chat keeps its type, in nl, en and de', { skip }, () => {
  for (const [lang, list] of Object.entries(Q)) {
    for (const [name, q] of Object.entries(list)) {
      const { read, asked } = ask(q, lang, name === 'more' ? { base: [list.find] } : {});
      const type = TYPE[name] || name;
      assert.equal(asked, null, `${lang} ${q}: read at once, without the gazetteer`);
      if (type === 'item') assert.ok(!read.scope && !read.kind && asksClimb(read.q), `${lang} ${q}`);
      else assert.equal(read.shape, type, `${lang} ${q}`);
      assert.equal(!!read.scope, type === 'outside', `${lang} ${q}`);
    }
  }
});

test('what it does not answer: one line and a way on, in three languages', { skip }, () => {
  const KIND = { village: 'lacking', neighbour: 'outside' };
  for (const [lang, list] of Object.entries(DECLINED)) {
    for (const [name, q] of Object.entries(list)) {
      const { read } = ask(q, lang);
      assert.equal(read.scope?.kind, KIND[name] || name, `${lang} ${q}`);
      const v = view(read, lang);
      assert.equal(v.type, name === 'neighbour' ? 'outside' : 'none', q);
      assert.match(v.say, /Viantra/, q);
      assert.doesNotMatch(v.say, /[–—·{}]|askChat/, q);
      assert.ok(!v.writes, `${q}: no model writes under it`);
      if (name === 'lacking') assert.ok(v.cards.length >= 1 && v.cards.length <= 3 && v.cards.every((c) => c.vm.cc === 'FR'), q);
      else assert.ok(v.follow.length >= 2, `${q}: questions to go on with`);
    }
  }
  assert.equal(view(ask('Wat is er te doen in Quimper?').read).say, 'Viantra heeft Quimper nog niet. Dit ligt het dichtst in de buurt.');
});

test('outside Europe: the flights when a start is known, and three days in a neighbour', { skip }, () => {
  const v = view(ask('Wat kan ik doen in Marokko?').read);
  assert.ok(v.flights && v.place === 'Marokko');
  assert.ok(v.follow.every((q) => q.startsWith('Drie dagen ')), v.follow.join(' | '));
  for (const q of v.follow) assert.equal(ask(q).read.shape, 'trip', q);
  assert.equal(view(ask('Wat kost een week in New York?').read, 'nl', null).flights, false);
});

test('outdoor questions, climbs, follow-ups and pages are answered as before', { skip }, () => {
  const kind = (q, id, more) => { const { read } = ask(q, 'nl', more); assert.equal(read.kind?.kind, id, `${q}: ${JSON.stringify(read.scope)}`); };
  kind('Mooiste wandeling in de Dolomieten', 'trails');
  kind('Rondwandelingen langs een waterval', 'trails');
  kind('Rustige fietsroutes in Duitsland', 'cycling');
  kind('Ook in Portugal', 'beaches', { base: ['Waar is de zee in oktober nog warm?'] });
  // A strange name in a climb, a lake, a page's own name, the app itself: nothing it lacks.
  for (const [q, more] of [['Kan ik de Everest op?'], ['Zwemmen in het Gardameer'], ['Wat kan ik doen in Viantra?'], ['Is Ryanair goedkoop?'],
    ['Is de Eibsee warm?', { on: { kind: 'lake', id: 'x', name: 'Eibsee', cc: 'DE' } }], ['Waar kijk ik voetbal?', { on: { kind: 'place', id: 'OPO', name: 'Porto' } }],
    ['Wat kost het daar?', { ref: { id: 'FCO', city: 'Rome' } }]]) assert.equal(ask(q, 'nl', more).read.scope, null, q);
  // A named mountain outside Europe is on the list, so that is said.
  assert.equal(ask('Kan ik de Kilimanjaro beklimmen?').read.shape, 'outside');
});

test('by train or car from a town: what lies within a day comes before the best of Europe', { skip }, () => {
  const byId = new Map(kit.cat.rows.map((p) => [p.id, p]));
  const km = (q, lang, start) => {
    const { picks } = findFacts(ask(q, lang).read.intent, { rows: kit.cat.rows, byId, guided: kit.cat.guided, today: new Date(AT) });
    assert.ok(picks.length >= 3, q);
    return Math.max(...picks.map((p) => kmBetween(p.dest, byId.get(start))));
  };
  assert.ok(km('met de trein vanaf Utrecht naar zee', 'nl', 'gem:utrecht') <= 500);
  assert.ok(km('by car from Lyon to a lake', 'en', 'LYS') <= 500);
  // Nothing said of a train or a car: a plane may well be meant.
  assert.ok(km('from Dublin to a warm beach in May', 'en', 'DUB') > 500);
});

test('a place it lacks is said in an outdoor question and in a follow-up too', { skip }, () => {
  assert.equal(ask('Stranden bij Husum').read.scope?.place, 'Husum');
  assert.equal(ask('En in Husum?', 'nl', { base: ['Waar is de zee in oktober nog warm?'] }).read.scope?.place, 'Husum');
});

test('"And in July?" after an answer about Porto is Porto in July', { skip }, () => {
  const ref = { id: 'OPO', city: 'Porto' };
  for (const [lang, q] of [['nl', 'En in juli?'], ['en', 'And in July?'], ['es', '¿Y en julio?'], ['fr', 'Et en juillet ?']]) {
    const { read } = ask(q, lang, { ref });
    assert.deepEqual([read.place, read.intent.facets.month], ['OPO', 7], `${lang} ${q}`);
  }
  assert.equal(ask('En warm in juli?', 'nl', { ref }).read.place, null, 'a wish of its own is a question of its own');
});

test('without the gazetteer a question is still answered, and a town is never called outside Europe', { skip }, () => {
  assert.equal(ask('Is Ryanair goedkoop?', 'nl', {}, null).read.scope, null);
  assert.equal(ask('Stranden bij Husum', 'nl', {}, null).read.scope, null, 'as the chat did before');
  assert.equal(ask('Rustig dorp in de Eifel', 'nl', {}, null).read.shape, 'find');
  assert.equal(ask('Wat is er te doen in Quimper?', 'nl', {}, null).read.scope?.kind, 'lacking');
});

test('a declined question reaches no search and no model', () => {
  const src = readFileSync(new URL('../src/browse/ask/useAnswer.js', import.meta.url), 'utf8');
  assert.match(src, /const town = !!read && !read\.scope/);
  assert.match(src, /if \(!town\) return undefined;/);
});

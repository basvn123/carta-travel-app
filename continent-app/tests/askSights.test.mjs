// Sights by name (ROADMAP E1): the names a question holds, and the place each leads to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { isSight, sightsIn } from '../src/lib/ask/sights.js';
import { catalogueAvailable, offlineKit } from '../scripts/eval/ask-eval.mjs';
import { readTurn } from '../scripts/eval/adapters/any-question.mjs';

const said = (q) => sightsIn(q).map((x) => x.said);

test('the sights file stays under 42 KB gzipped', () => {
  assert.ok(gzipSync(readFileSync(new URL('../src/data/ask-sights.js', import.meta.url))).length < 42 * 1024);
});

test('a sight is found in the words of the question, the longest name first', () => {
  assert.deepEqual(said('is the Louvre better than the Rijksmuseum'), ['Louvre', 'Rijksmuseum']);
  assert.deepEqual(said("entradas para l'Alhambra"), ['Alhambra']);
  assert.deepEqual(said('hotel near the trevi fountain'), ['trevi fountain']);
  assert.ok(isSight('the Alhambra') && isSight('Trevi Fountain'));
});

test('ordinary words, and what every town has, are no sight', () => {
  assert.deepEqual(said('a cheap week by the sea with a castle and a museum'), []);
  assert.deepEqual(said('Rathaus und Forum besichtigen'), []);
  assert.deepEqual(said('the big ben of all storms'), [], 'a name of ordinary words needs its capitals in a sentence');
});

const skip = !catalogueAvailable() && 'no shipped catalogue (set CARTA_PUBLIC)';
const kit = skip ? null : await offlineKit();
const read = (q, lang = 'en', more = {}) => readTurn({ q, at: Date.parse('2026-12-24T12:00:00Z'), ...more }, { vocab: kit.vocabs[lang], lang, rows: kit.cat.rows });

test('every sight leads to a place of the catalogue', { skip }, async () => {
  const { SIGHTS } = await import('../src/data/ask-sights.js');
  const have = new Set(kit.cat.rows.map((p) => p.id));
  assert.deepEqual(SIGHTS.split('\n').map((l) => l.split('|')[0]).filter((id) => !have.has(id)), []);
});

test('a place the question names itself keeps its answer, and a town inside a sight\'s name is none', { skip }, () => {
  assert.equal(read('hotel in Seville near the Alhambra').sights, undefined);
  assert.equal(read('London Bridge').sights, undefined);
  assert.equal(read('Rome Trevi Fountain').place, 'FCO');
  assert.equal(read('la Fontana di Trevi', 'it').place, 'FCO');
  assert.deepEqual(read('is Trevi nicer than Assisi').intent.compare, ['gem:trevi', 'gem:assisi']);
  assert.deepEqual(read('is the Louvre better than the Rijksmuseum').intent.compare, ['CDG', 'AMS']);
});

test('a sight far from every covered place is not another town\'s', { skip }, () => {
  assert.equal(read('visit the Hagia Sophia').sights, undefined, 'Istanbul\'s, not Thessaloniki\'s');
});

test('a slip is only answered when it is certain; without the gazetteer it is asked', { skip }, () => {
  assert.equal(read('what to do in Salzbrug').place, 'SZG');
  const r = readTurn({ q: 'a week in Altamare', at: 0 }, { vocab: kit.vocabs.en, lang: 'en', rows: kit.cat.rows });
  assert.deepEqual([r.scope.kind, r.scope.ask, r.place], ['mean', 'a week in Altamura', null]);
});

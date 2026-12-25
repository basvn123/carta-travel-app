/*
 * Ask knows the names of its own catalogue (ROADMAP E1, E7), on a fixed sample. The whole check takes minutes:
 * node scripts/eval/catalogue-names.mjs. Both read what is in git (evals/names/), so they hold in CI too.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANGS, RIGHT, checkNames, namesEnv } from '../scripts/eval/catalogue-names.mjs';
import { readQuestion } from '../src/lib/ask/read.js';

const env = await namesEnv();
const { rows } = env.kit.cat;
const read = (q, lang) => readQuestion({ q, at: env.today.getTime() }, { vocab: env.kit.vocabs[lang], lang, rows, gaz: null });
const share = (list) => list.filter((x) => RIGHT.has(x.got)).length / list.length;
const say = (list) => list.filter((x) => !RIGHT.has(x.got)).map((x) => `${x.got} ${x.lang} "${x.q}"`).join('\n');
const about = (r) => r.scope?.id || r.place || r.intent?.places?.[0] || r.intent?.facets?.near || null;

test('a name of our own is recognised in 99 of 100 questions, and in 97 of 100 in every language and form', async () => {
  const list = await checkNames({ each: 1, every: 40, env });
  assert.ok(list.length > 900, `${list.length}`);
  assert.ok(share(list) >= 0.99, say(list));
  for (const lang of LANGS) for (const kind of ['plain', 'typed']) {
    const part = list.filter((x) => x.lang === lang && x.kind === kind);
    assert.ok(share(part) >= 0.97, `${lang} ${kind}\n${say(part)}`);
  }
});

test('the names that are also a word, a part of another name or a second name of another place', async () => {
  const only = ['gem:ponte-di-legno', 'gem:ponte-de-lima', 'gem:ponte-arche', 'gem:cinque-terre', 'gem:tre-cime-di-lavaredo', 'gem:vik', 'gem:bihac-una', 'gem:oviedo', 'gem:tulcea',
    'gem:kudowa-zdroj', 'gem:jelenia-gora', 'gem:saranda', 'gem:baska', 'gem:fano', 'gem:siano', 'gem:visegrad', 'gem:faro-gotland', 'gem:frankfurt-oder', 'gem:flores-azores', 'gem:le-cap-d-agde', 'gem:praia-da-falesia'];
  const list = await checkNames({ each: 2, only, kinds: ['plain'], env });
  assert.equal(new Set(list.map((x) => x.id)).size, only.length, 'a place left the catalogue: take it out of this list');
  assert.ok(share(list) >= 0.97, say(list));
});

test('an ordinary word that is also a place stays the word', () => {
  const { lines } = JSON.parse(readFileSync(new URL('../../evals/names/ordinary-words.json', import.meta.url), 'utf8'));
  const taken = Object.entries(lines).flatMap(([lang, l]) => l.map((q) => [lang, q, about(read(q, lang))])).filter((x) => x[2]);
  assert.ok(Object.values(lines).every((l) => l.length >= 20));
  // Five of them were read as a place before the rule as well ("flores en primavera").
  assert.ok(taken.length <= 6, taken.join('\n'));
});

test('the exact spelling tells two places apart, and else the better known one is read', () => {
  assert.equal(about(read('is Višegrad worth it', 'en')), 'gem:visegrad');
  assert.equal(about(read('is Visegrád worth it', 'en')), 'gem:visegrad-hu');
  assert.equal(about(read('3 days in Faro', 'en')), 'FAO');
  assert.equal(about(read('3 days in Roma', 'en')), 'FCO');
  // Two countries have a Faro: the answer says which, and not when the spelling told.
  assert.deepEqual([read('3 days in Faro', 'en').readAs, read('3 days in Fårö', 'en').readAs, read('3 days in Rome', 'en').readAs], [[{ said: 'Faro', id: 'FAO', city: 'Faro', land: true }], undefined, undefined]);
  assert.deepEqual(read('Frankfurt oder Berlin', 'de').intent.compare, ['FRA', 'BER']);
});

test('the country behind a name says that it is a place, and which one', () => {
  assert.equal(about(read('Tomar (Portugal): qué ver', 'es')), 'gem:tomar');
  assert.equal(about(read('tomar el sol en Portugal', 'es')), null);
  assert.deepEqual([about(read('Freiburg Schweiz mit Kindern', 'de')), about(read('Freiburg mit Kindern', 'de'))], ['gem:fribourg', 'gem:freiburg']);
  assert.deepEqual([about(read('Roma Sweden in summer', 'en')), about(read('Roma in summer', 'en'))], ['gem:roma', 'FCO']);
});

test('the chat asks back where a word may be a place, and never says it does not know one of our own', () => {
  for (const [q, lang, id] of [['motel one reading parkplatz', 'de', 'gem:reading'], ['Oktoberfest Dokkum', 'fr', 'gem:dokkum']]) {
    const r = read(q, lang);
    assert.deepEqual([r.scope?.kind, r.scope?.id, r.place], ['mean', id, null], q);
    assert.ok(r.scope.ask.length > 3);
  }
  assert.equal(read('split the cost', 'en').scope?.kind, undefined);
});

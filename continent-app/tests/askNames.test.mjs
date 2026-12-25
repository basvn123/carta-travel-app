/*
 * Names in a question (ROADMAP E1, E7): the names of src/data/ask-names.js, which words of a question can
 * be a name, a region as the ground of an answer, and the ways of asking that hold two places, a stay or
 * the last place. The places here stand in no eval set. Reads the shipped catalogue (public/, or CARTA_PUBLIC).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { catalogueAvailable, offlineKit } from '../scripts/eval/ask-eval.mjs';
import { readQuestion } from '../src/lib/ask/read.js';
import { groundNamed, needsGazetteer } from '../src/lib/ask/scope.js';
import { inEnglish, looseNames, otherLang } from '../src/lib/ask/names.js';
import { prepareTowns } from '../src/lib/search/gazetteer.js';
import { words } from '../src/lib/guidedSearch.js';

const kit = catalogueAvailable() ? await offlineKit() : null;
const at = new Date('2026-12-24T12:00:00').getTime();
const read = (lang, q, { ref = null, gaz } = {}) => readQuestion({ q, at, ref: ref ? { id: ref, city: ref } : null }, { vocab: kit.vocabs[lang], lang, rows: kit.cat.rows, gaz });
const need = { skip: kit ? false : 'no catalogue' };
const all = (rows, check) => { for (const [lang, q, ...want] of rows) check(read(lang, q), want, `${lang} ${q}`); };

// Loaded with the chat, not with the app. 80 until the words of famous sights came in (2026-12-25), which keep the Alhambra from being Altamura.
test('the names file stays under 88 KB gzipped and out of public/', () => {
  assert.ok(gzipSync(readFileSync(new URL('../src/data/ask-names.js', import.meta.url))).length < 88 * 1024);
  assert.ok(!existsSync(new URL('../public/ask-names.js', import.meta.url)));
});

test('a foreign name is the covered place, read at once', need, () => {
  all([['en', 'What to do in Lubeka', 'gem:lubeck'], ['nl', 'wat te doen in Straatsburg', 'gem:strasbourg'], ['de', 'Was kann man in Breslau machen', 'WRO'],
    ['fr', 'Que faire à Cracovie', 'KRK'], ['es', 'Qué ver en Ratisbona', 'gem:regensburg'], ['it', 'Cosa vedere a Lipsia', 'LEJ']], (r, [id], why) => {
    assert.equal(r.place, id, why);
    assert.equal(r.lookUp, null, why);
  });
});

test('a region is the ground: its own places, under the name that was typed', need, () => {
  all([['en', 'villages in Cumbria', 'GB', 'Cumbria'], ['nl', 'dorpjes in de Vogezen', 'FR', 'Vogezen'], ['de', 'Orte in Kärnten', 'AT', 'Kärnten'],
    ['fr', 'villages en Ombrie', 'IT', 'Ombrie'], ['es', 'pueblos en Transilvania', 'RO', 'Transilvania'], ['it', 'borghi in Moravia', 'CZ', 'Moravia']], (r, [cc, name], why) => {
    assert.equal(r.intent.ground?.name, name, why);
    assert.equal(r.intent.facets.country, cc, why);
    assert.ok(r.intent.ground.ids.length > 0 && r.intent.ground.ids.every((id) => kit.cat.rows.find((p) => p.id === id).iso2 === cc), why);
  });
  // Over a border no country is named, and the places still say where.
  const wide = read('nl', 'plekken in de Ardennen').intent;
  assert.equal(wide.facets.country, undefined);
  assert.ok(new Set(wide.ground.ids.map((id) => kit.cat.rows.find((p) => p.id === id).iso2)).size > 1);
});

test('a town named in one text is no region, and a town with a region\'s name is the town', need, () => {
  assert.equal(groundNamed(kit.cat.rows, 'Wengen'), null);
  assert.equal(groundNamed(kit.cat.rows, 'Vlorë', { towns: prepareTowns([[1, ['Vlorë'], 40.47, 19.49, 'AL', '51', 89546]]) }), null);
});

test('which left-over words can be a name', () => {
  const names = (q, lang) => looseNames(q, { unknown: words(q) }, { lang }).map((x) => x.name);
  assert.deepEqual(names('Zugverbindung Kempten', 'de'), ['Kempten']);
  assert.deepEqual(names('Anderer Reisestil', 'de'), []);
  assert.deepEqual(names('mit meiner Tochter ans Wasser', 'de'), []);
  assert.deepEqual(names('is Castro Marim worth a stop', 'en'), ['Castro Marim']);
  assert.deepEqual(names('Peratallada conviene in giornata?', 'it'), ['Peratallada']);
  assert.deepEqual(names('gibts da auch was', 'de'), []);
});

test('an ordinary word is no place', need, () => {
  assert.equal(read('de', 'gibt es das auch günstiger').place, null);
  assert.equal(read('fr', 'aucun train le dimanche').place, null);
  assert.equal(read('de', 'Was tun in Auch').place, 'gem:auch');
});

test('Polish, Portuguese and Swedish are read, and no other language is taken for them', need, () => {
  const v = kit.vocabs.en;
  assert.deepEqual(['Czy warto w marcu do Gdańska', 'Quanto custa uma semana em Faro', 'Vad kostar en vecka och är det varmt'].map((q) => otherLang(words(q))), ['pl', 'pt', 'sv']);
  for (const q of ['¿Cuántos días necesito allí?', 'booking com paris hotels', 'Was kostet es um das Haus', 'con mis hijos dos dias', 'Il y a du monde en mai', 'wat is er te doen in mei']) assert.equal(inEnglish(q, v), q);
  assert.equal(read('en', 'Vi vill vandra i Norge utan bil').intent.facets.vibe, 'hiking');
  assert.equal(read('en', 'Quantos dias em Praga').shape, 'trip');
  assert.deepEqual(read('en', 'Wiedeń czy Praga w maju').intent.compare, ['VIE', 'PRG']);
});

test('two places side by side, in the words of six languages', need, () => {
  all([['en', 'Ghent with all the students and bikes or rather Antwerp'], ['nl', 'waar ben je minder uit, Gent of Antwerpen'], ['de', 'Was ist kinderfreundlicher, Gent mit seinen Kanälen oder doch Antwerpen'],
    ['fr', 'Gand c\'est mieux qu\'Anvers ?'], ['es', 'entre Gante y Amberes dónde se gasta menos'], ['it', 'tra Gand e Anversa dove si spende meno']], (r, _, why) => {
    assert.equal(r.shape, 'versus', why);
  });
});

test('days of the week, numbers as words and a slip of the finger say how long and when', need, () => {
  all([['en', 'Turin from Thursday to Sunday', 4], ['nl', 'vrijdagavond aankomst in Turijn, zondagmiddag weg', 3], ['de', 'Turin Mo-Mi', 3], ['fr', 'Turin du mercredi soir au dimanche', 5],
    ['es', 'Turín de viernes a lunes', 4], ['it', 'undici giorni a Torino', 11], ['nl', 'vijf dgen Turijn', 5], ['es', 'doce noches en Turín', 13]], (r, [days], why) => {
    assert.equal(r.intent.budget.days, days, why);
    assert.equal(r.place, 'TRN', why);
  });
  // A choice of days, a habit, and which week it is are no length.
  for (const [lang, q] of [['en', 'Turin on Monday or Tuesday'], ['en', 'Turin the week before christmas'], ['de', 'beste Woche für Turin']]) assert.equal(read(lang, q).intent.budget.days, undefined, q);
  assert.equal(read('en', 'Turin in Novmber').intent.facets.month, 11);
  assert.deepEqual(read('fr', 'Turin en mai ou en octobre').intent.monthRange, [5, 10]);
});

test('a few days in a region is a trip through it', need, () => {
  all([['en', 'five days Cumbria by car'], ['nl', 'tien dagen Karinthië'], ['de', 'eine Woche Siebenbürgen'], ['fr', 'dix jours en Ombrie'], ['es', 'once días en Transilvania'], ['it', 'sette giorni in Moravia']],
    (r, _, why) => assert.equal(r.shape, 'plan', why));
});

test('the place a way starts from is not the one it is about', need, () => {
  const r = read('en', 'direct flight from Bristol to anywhere in Romania').intent;
  assert.equal(r.facets.country, 'RO');
  assert.equal(r.budget.origin, 'BRS');
  // The end of a trip is no start.
  assert.deepEqual(read('en', 'we land in Split and fly home from Dubrovnik a week later').intent.places, ['SPU', 'DBV']);
});

test('a wish without a place stays around the last one', need, () => {
  for (const [lang, q] of [['en', 'what about beaches?'], ['nl', 'en stranden?'], ['de', 'gibts da auch Strände'], ['fr', 'et niveau plages ?'], ['es', 'vale, y playas cerca?'], ['it', 'e spiagge?']]) {
    const r = read(lang, q, { ref: 'SPU' });
    assert.equal(r.kind?.near || r.intent.facets.near, 'SPU', q);
  }
  // A search of its own is not.
  assert.equal(read('en', 'beaches in Greece', { ref: 'SPU' }).kind.near, null);
});

test('a look-up is asked for only where a word can be a name', need, () => {
  const none = ['quiet villages by a lake', 'Where is it warm in October?', 'rustige dorpjes in Umbrië', 'Günstige Städte im Mai', 'une semaine en Grèce', 'Praga o Budapest'];
  for (const q of none) assert.equal(read('en', q).lookUp, null, q);
  assert.equal(needsGazetteer('Tilburg or Breda', { unknown: ['tilburg'], places: ['gem:breda'], compare: [], facets: {} }), 'Tilburg');
});

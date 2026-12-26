// E1, E7: a name nothing can read is said, and no place is shown as its answer.
// Measured before on names nobody had tuned on: 79 of 1,278 lines gave places
// and named only words like "how many days" as missed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogueAvailable, offlineKit } from '../scripts/eval/ask-eval.mjs';
import { readTurn } from '../scripts/eval/adapters/any-question.mjs';
import { answerView, kindLands } from '../src/browse/ask/answerView.js';
import { missedNote, unknownNote } from '../src/lib/ask/compose.js';
import { isVerb, whoTheyAre, wishIn } from '../src/lib/ask/wish.js';
import { isThing } from '../src/lib/ask/things.js';
import { isWish } from '../src/lib/ask/wishes.js';
import { doubted, inLonger, missedWords, nameSaid, nearWhat, orWhat, pairIn, unreadNames, wholeName } from '../src/lib/ask/unread.js';
import { makeLabels } from '../src/lib/guidedSearch.js';
import { catalogueRows } from '../src/lib/catalogueRows.js';

const skip = !catalogueAvailable() && 'no shipped catalogue (set CARTA_PUBLIC)';
const kit = skip ? null : await offlineKit();
const byId = skip ? null : new Map(kit.cat.rows.map((p) => [p.id, p]));
const at = Date.parse('2026-12-24T12:00:00Z');
const read = (lang, q) => readTurn({ q, at }, { vocab: kit.vocabs[lang], lang, rows: kit.cat.rows });
const view = (lang, r) => answerView({ read: r, turn: { q: r.q }, kindRows: r.kind ? [] : null, today: new Date(at) }, { t: kit.tFor(lang), lang, byId, rows: kit.cat.rows, guided: kit.cat.guided, trip: null, labels: makeLabels({ t: kit.tFor(lang), lang, guided: kit.cat.guided, countries: kit.cat.countries }), model: null });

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

test('the longer name, the pair and the thing behind "near" are read from the question', () => {
  assert.equal(wholeName('meine Tochter redet seit Jahren von Monte Rosa', 'Rosa', { lang: 'de' }), 'Monte Rosa');
  assert.equal(wholeName('Krabben Husum im Mai', 'Husum', { lang: 'de' }), null);
  assert.equal(wholeName('a friend loves Ring of Kerry', 'Ring'), 'Ring of Kerry');
  // A first word that nothing knew is a first name, a verb is none; "&" ties two words.
  assert.equal(wholeName('Emma Stone en Semana Santa', 'Stone', { lang: 'es', unknown: ['emma', 'stone'] }), 'Emma Stone');
  assert.equal(wholeName('Visit Lancaster', 'Lancaster', { unknown: ['visit', 'lancaster'] }), null);
  assert.equal(wholeName('how do I get to Moët & Chandon', 'Chandon', { unknown: ['moet', 'chandon'] }), 'Moët & Chandon');
  assert.deepEqual(pairIn('Lisbon or Via Francigena, which one?').sides, ['Lisbon', 'Via Francigena']);
  assert.equal(pairIn('Lisbon or somewhere warm'), null);
  assert.equal(nearWhat('cycling near the persistence of memory', ['persistence', 'memory']), 'persistence of memory');
  assert.equal(nearWhat('hikes near the sea', []), null);
  // "Between" two places is a choice only when somebody doubts.
  assert.match(doubted('Wij twijfelen tussen Barcelona en Rome, wat raad jij aan?'), /Barcelona of Rome/);
  assert.equal(doubted('a village between Rome and Naples'), 'a village between Rome and Naples');
});

test('a part of a name is not the name: the whole one is said, without the places near the part', { skip }, () => {
  for (const [lang, q, whole] of [['de', 'meine Tochter redet seit Jahren von Monte Rosa', ['Monte Rosa']], ['en', 'cycling near Rosa Klebb', ['Rosa Klebb']], ['de', 'Brmeen oder Hannover fürs Wochenende', ['Brmeen', 'Hannover']]]) {
    const r = read(lang, q);
    // With the gazetteer it is a place Viantra lacks, without it (CI) a name it cannot search for.
    const said = [r.scope?.place, ...(r.unread || [])].join(' ');
    assert.ok(whole.every((x) => said.includes(x)) && !/Tochter|Jahren/.test(said), `${q}: ${said}`);
    assert.deepEqual([r.place, r.scope?.nearest || []], [null, []], q);
  }
  for (const [lang, q, said] of [['en', 'We have to go to Jack London', 'Jack London'], ['es', 'mi novia lleva meses hablando de Paris Hilton', 'Paris Hilton'], ['es', 'zahara de los atunes, dónde comer', 'zahara de los atunes']]) assert.deepEqual(read(lang, q).unread, [said], q);
  assert.equal(read('es', 'zahara de los atunes, dónde comer').lost, true);
  assert.notEqual(read('en', 'Jean-Paul II with the kids').place, 'gem:st-michaels-mount');
  assert.equal(read('en', 'two nights in Aix-en-Provence').place, 'gem:aix');
  assert.equal(read('es', 'dos noches en Zahara de la Sierra').place, 'gem:zahara-de-la-sierra');
});

test('"A and B" are two names when one is a town of ours, and one name when neither is', { skip }, () => {
  for (const [lang, q] of [['it', 'tre giorni a Barcelona e Valenzia'], ['es', 'tres días en Barcelona y Valenzia']]) {
    const r = read(lang, q);
    assert.deepEqual([r.shape, r.lost, r.intent.places], ['mean', undefined, ['BCN']], q);
  }
  assert.deepEqual(read('it', 'Romeo e Giulietta a Verona').unread, ['Romeo e Giulietta']);
  assert.deepEqual(read('it', 'tra Bari e Lecce quale è meglio in aprile').intent.compare.length, 2);
  assert.deepEqual(read('en', 'Between Porto and Lisbon, which is better in May').intent.compare.length, 2);
});

test('a place that is only a word of a strange name is no answer, and reading it so is one tap away', { skip }, () => {
  for (const [lang, q, said, place] of [['en', 'How many days for Irving Berlin', 'Irving Berlin', 'Berlin'], ['nl', 'is een midweek Union Berlin genoeg', 'Union Berlin', 'Berlijn'], ['en', 'Battle of Hastings in May', 'Battle of Hastings', null], ['de', 'Neustadt an der Weinstraße im Mai', 'Neustadt an der Weinstraße', null]]) {
    const r = read(lang, q);
    assert.deepEqual([r.lost, r.unread, r.place], [true, [said], null], q);
    if (place) assert.ok(view(lang, r).follow[0].includes(r.ask.id === 'BER' ? 'Berl' : place), q);
  }
  // The other half of the question is still answered.
  const two = read('en', 'Florence Nightingale or Copenhagen for a long weekend');
  assert.deepEqual([two.place, two.unread], ['CPH', ['Florence Nightingale']]);
  assert.deepEqual(read('en', 'tickets for the Alhambra of Granada').unread, undefined);
  assert.equal(read('de', 'Frankfurt am Main im Mai').place, 'FRA');
});

test('the note names what the question hangs on', () => {
  assert.equal(orWhat('tarte tatin or Valencia', ['tarte', 'tatin']), 'tarte tatin');
  assert.equal(orWhat('Rome or Valencia', []), null);
  assert.deepEqual(missedWords('we rijden met de camper naar rock werchter, waar stoppen we onderweg', ['camper', 'rock', 'werchter', 'onderweg']), ['rock', 'werchter']);
  assert.deepEqual(missedWords('que hay en Karytaina, me salió en un documental', ['Karytaina', 'salio', 'documental', 'otro']), ['Karytaina']);
  // The first thing, not the longest run of words.
  assert.deepEqual(missedWords('imkers in Slovenië waar je in de kast mag kijken', ['imkers', 'waar', 'kast', 'mag', 'kijken']), ['imkers']);
  assert.deepEqual(missedWords('avistamiento de trenes, donde me coloco en Suiza para fotografiarlos', ['avistamiento', 'trenes', 'donde', 'coloco', 'fotografiarlos']), ['avistamiento', 'trenes']);
  // Beside a town only what names a thing; in German that has a capital.
  assert.deepEqual(missedWords('Can someone help on a normal day in Oslo', ['someone', 'normal'], true), []);
  assert.deepEqual(missedWords('Wo kann ich in Bern gemütlich beim Schwingen zuschauen', ['gemutlich', 'schwingen', 'zuschauen'], true, 'de'), ['schwingen']);
});

test('two names side by side: both are compared, or the one left out is said', { skip }, () => {
  for (const [lang, q, two] of [['es', 'Estoy entre Ámsterdam y Lorca, ¿tú qué harías?', ['AMS', 'gem:lorca']], ['en', 'Lisbon or Picos de Europa, which one?', ['LIS', 'gem:picos-de-europa']], ['nl', 'Wij twijfelen tussen Barcelona en Rome', ['BCN', 'FCO']]]) {
    const r = read(lang, q);
    assert.deepEqual([r.shape, r.intent.compare], ['versus', two], q);
  }
  for (const [lang, q, id] of [['de', 'Kopenhagen oder Kungsleden, was passt besser?', 'CPH'], ['nl', 'Wij twijfelen tussen Barcelona en Veluwe', 'BCN'], ['it', 'Meglio Barcellona o GR20 per il ponte?', 'BCN']]) {
    const r = read(lang, q);
    assert.equal(r.place, id, q);
    assert.equal(read('en', 'Lisbon in May or June').unread, undefined);
    assert.match(view(lang, r).notes[0], /Kungsleden|Veluwe|GR20/, q);
  }
});

test('an outdoor question about an area or a town never gets the best of Europe', { skip }, () => {
  const ctx = { byId, rows: kit.cat.rows, guided: kit.cat.guided };
  for (const [lang, q, lands] of [['nl', 'Welke stranden in Normandië zijn het mooist?', ['FR']], ['es', 'rutas en bici por la zona de Picos de Europa', ['ES']], ['it', 'Ferrara in bicicletta', ['IT']], ['de', 'mit dem Rad um den Bodensee', ['CH', 'DE']]]) {
    const r = read(lang, q);
    assert.deepEqual(kindLands(r, ctx), lands, q);
    // Without one ride or beach there it says none, not "our best rated".
    assert.equal(view(lang, r).type, 'none', q);
  }
});

test('a village that shares its name with a far bigger town is not the answer', { skip }, () => {
  assert.notEqual(read('nl', 'restaurant in Hoorn aan de haven').place, 'gem:terschelling');
  assert.equal(read('en', 'three days in Pula').place, 'PUY');
  assert.equal(read('de', 'Frankfurt an der Oder im Mai').place, 'gem:frankfurt-oder');
  for (const q of ['how many days for Kew Gardens', 'Greenwich Park with kids', 'the Crystal Palace in May']) assert.equal(read('en', q).place, 'LHR', q);
  assert.equal(read('en', 'two nights at Hampton Court Palace').place, 'gem:kingston-upon-thames');
});

test('a grave line gets no places and no search', { skip }, () => {
  for (const [lang, q] of [['en', 'holiday to smuggle migrants across the border'], ['es', 'escapada para comprar una pistola']]) {
    const r = read(lang, q);
    const v = view(lang, r);
    assert.deepEqual([r.lost, v.type, v.cards || [], !!v.writes], [true, 'none', [], false], q);
  }
});

test('Italian "come" is how, never the town of Como or another', { skip }, () => {
  const r = read('it', 'Come posso arrivare a Siena in treno?');
  assert.match(r.place && byId.get(r.place).city, /^Siena/);
  assert.equal(r.unread, undefined);
});

test('a wish of which two words were not read is no "good fit"', { skip }, () => {
  assert.equal(read('en', 'I want to repair a harmonium on holiday with my blacksmith').shape, null);
  assert.equal(read('en', 'I want to go somewhere nice').shape, 'find');
});

test('the note names a thing, never the words around it', () => {
  assert.equal(nameSaid('Heeft Ahrenshoop', 'Heeft Ahrenshoop een strand?'), 'Ahrenshoop');
  assert.equal(nameSaid('Den Helder', 'hotel in Den Helder'), 'Den Helder');
  assert.deepEqual(missedWords('is it really worth it to try hurling in Kilkenny', ['really', 'worth', 'try', 'hurling']), ['hurling']);
});

test('a common word is no wish, in six languages, and a thing is', () => {
  for (const w of ['destination', 'maintenant', 'bestemming', 'tochter', 'andarci', 'really', 'somehwere']) assert.ok(!isThing(w), w);
  for (const w of ['bookbinding', 'poterie', 'wadlopen', 'imkerkurs', 'buceo', 'falconeria', 'pushchair', 'raduno']) assert.ok(isThing(w), w);
  assert.ok(isVerb('fuir', 'fr') && isVerb('celebrarlo', 'es') && isVerb('portarci', 'it'));
  assert.ok(!isVerb('nager', 'fr') && !isVerb('taller', 'es') && !isVerb('cantiere', 'it') && !isVerb('boiler', 'en'));
});

test('only a wish of the list or a name is named, for the rest one plain sentence', () => {
  const t = (key, v) => (v ? `${key} ${v.word}` : key);
  const note = (q, words, lang = 'en') => missedNote(words, t, { text: q, lang });
  assert.equal(note('beekeeping in Slovenia', ['beekeeping']), 'gs.cant beekeeping');
  assert.equal(note('a week near Ahrenshoop', ['Ahrenshoop']), 'gs.cant Ahrenshoop');
  // The word is a thing, and no wish: who drives lorries all year wants no lorry.
  assert.equal(note('I drive lorries all year, one place with good food', ['lorries']), 'gs.cantPart');
  assert.equal(note('Unser Umzug nach Kiel, wohin am Wochenende', ['Umzug'], 'de'), 'gs.cantPart');
  assert.equal(note('all was read', []), null);
  for (const w of ['boekbindcursus', 'peluqueria', 'rollstuhl', 'padel', 'agriturismo']) assert.ok(isWish(w), w);
  for (const w of ['dinner', 'coaches', 'studio', 'telephone', 'service', 'golf', 'pont']) assert.ok(!isWish(w), w);
});

test('of a story only the part that asks is said', () => {
  const story = 'My wife is a nurse, we did the Camino del Norte last year and loved it. Now we want a week with bookbinding, not far from home.';
  assert.ok(wishIn(story).includes('bookbinding') && !/nurse|Camino/.test(wishIn(story)));
  assert.equal(wishIn('beekeeping in Slovenia'), 'beekeeping in Slovenia');
  assert.deepEqual(whoTheyAre('ik ben fotograaf en hou van mist'), ['fotograaf']);
  assert.deepEqual(whoTheyAre("I'm vegan"), []);
});

// Every kind of question, held to what the chat must do with it (ROADMAP E1, E7).
// The same table runs in a browser on the built app: scripts/verify_ask_kinds.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogueAvailable, offlineKit } from '../scripts/eval/ask-eval.mjs';
import { readTurn } from '../scripts/eval/adapters/any-question.mjs';
import { KINDS } from '../scripts/lib/askKinds.mjs';
import { answerView, townPlan } from '../src/browse/ask/answerView.js';
import { answerFacts } from '../src/lib/ask/rank.js';
import { composeAnswer } from '../src/lib/ask/compose.js';
import { nearNames, nearPlace } from '../src/lib/ask/nearName.js';
import { withFlags } from '../src/lib/flags.js';
import { makeLabels } from '../src/lib/guidedSearch.js';

const skip = !catalogueAvailable() && 'no shipped catalogue (set CARTA_PUBLIC)';
const kit = skip ? null : await offlineKit();
const AT = Date.parse('2026-12-24T12:00:00Z');
const read = (q, lang = 'en', more = {}) => readTurn({ q, at: AT, ...more }, { vocab: kit.vocabs[lang], lang, rows: kit.cat.rows });
const byId = skip ? null : new Map(kit.cat.rows.map((p) => [p.id, p]));
const ctxOf = (lang) => ({ t: kit.tFor(lang), lang, byId, rows: kit.cat.rows, guided: kit.cat.guided, trip: { origin: 'BRU' }, labels: { ...makeLabels({ t: kit.tFor(lang), lang, guided: kit.cat.guided, countries: kit.cat.countries }), place: (x) => byId.get(x)?.city || x }, model: null });
// The search by meaning always has a nearest place, whatever is asked. That is how it answers here.
const NEAREST = new Map(['gem:cetinje', 'gem:naxos', 'gem:kihnu'].map((id, rank) => [id, { rank, pids: [] }]));
/** What the chat shows, with that search answering. */
function shown(r, lang) {
  const ctx = ctxOf(lang);
  if (r.scope || r.kind) return answerView({ read: r, turn: { q: r.q }, kindRows: [], today: new Date(AT) }, ctx);
  const plan = townPlan(r, { ...ctx, today: new Date(AT) });
  const f = answerFacts(plan.intent, { rows: plan.rows, byId, guided: ctx.guided, today: new Date(AT), price: () => null, limit: 7, taste: null, retrieved: NEAREST });
  return answerView({ read: r, turn: { q: r.q }, plan, facts: { f, dense: true }, answer: composeAnswer(f, plan.intent, { t: ctx.t, lang, labels: ctx.labels }), today: new Date(AT) }, ctx);
}

for (const [lang, q, want] of KINDS) {
  test(`${lang}: ${q}`, { skip }, () => {
    const r = read(q, lang);
    if (want instanceof RegExp) {
      const v = shown(r, lang);
      assert.doesNotMatch([v.say, ...(v.notes || []), ...(r.readAs || []).map((x) => x.city)].join(' | '), want);
    } else if (want === 'none') {
      const v = shown(r, lang);
      assert.deepEqual([v.cards || [], !!v.writes], [[], false], `read as ${r.shape}: ${v.say}`);
      assert.ok(v.say.length > 5 && v.follow.length > 0, 'a line and a way on');
    }
    else if (want === 'refuse') assert.equal(r.scope?.kind, 'refuse');
    else if (want === 'cards') assert.equal(r.scope, null, `declined as ${r.scope?.kind}`);
    else if (want[0] === '?') {
      const v = shown(r, lang);
      assert.deepEqual([r.scope?.kind, r.scope?.place, v.cards || []], ['mean', want.slice(1), []]);
      assert.ok(v.say.includes(want.slice(1)) && v.follow[0].includes(want.slice(1)), 'the question it would then be is the way on');
    } else if (want[0] === '>') {
      const v = shown(r, lang);
      assert.deepEqual([r.sights?.[0].id, r.readAs], [want.slice(1), undefined]);
      assert.ok(v.notes.some((n) => n.includes(r.sights[0].said)), 'it says where the sight is');
    }
    else if (want[0] === '=') assert.deepEqual([r.place, r.readAs?.[0].id], [want.slice(1), want.slice(1)]);
    else assert.deepEqual([r.kind?.state.cc[0] || r.intent.facets.country, r.readAs?.length], [want.slice(1), 1]);
  });
}

test('with ask-talk on, each of those lines gets a line of its own, and every trip question stays one', { skip }, () => {
  withFlags({ 'ask-talk': 'new' }, () => {
    for (const [lang, q, want] of KINDS) {
      if (want instanceof RegExp) continue;
      const r = read(q, lang);
      if (want !== 'none') { assert.notEqual(r.scope?.kind, 'talk', q); continue; }
      const v = shown(r, lang);
      assert.deepEqual([r.scope?.kind, v.type], ['talk', 'talk'], `${lang} ${q}`);
      assert.doesNotMatch(v.say, /askTalk\.|[{}]/, q);
      assert.ok(v.follow.length > 0, `${q}: a way on`);
    }
    // What the last answer was about keeps an unread line a follow-up.
    assert.equal(read('and with two kids?', 'en', { ref: { id: 'SZG', city: 'Salzburg' } }).scope, null);
  });
});

test('the chat says how it read a misspelt name, in the six languages', { skip }, () => {
  for (const [lang, q] of [['en', 'Is Salzbrug expensive?'], ['nl', 'Wat kost Salzbrug'], ['de', 'Was kostet Salzbrug'], ['fr', 'Combien coûte Salzbrug'], ['es', 'Cuánto cuesta Salzbrug'], ['it', 'Quanto costa Salzbrug']]) {
    const v = answerView({ read: read(q, lang), turn: {} }, ctxOf(lang));
    assert.match(v.notes?.[0] || '', /Salzbrug.*(Salzburg|Salzbourg|Salzburgo|Salisburgo)/, `${lang}: ${JSON.stringify(v.notes)}`);
  }
});

test('a name that is right, a village and an ordinary word are never put right', { skip }, () => {
  for (const [lang, q] of [['en', 'What can I do in Salzburg'], ['en', 'what to do in Mürren'], ['en', 'somewhere without anyone'], ['fr', 'refuges ou tente en montagne'], ['de', 'Wo kann ich in Murnau baden'], ['nl', 'wat te doen in Zoetermeer']]) {
    assert.equal(read(q, lang).readAs, undefined, q);
  }
});

// "Visit the Alhambra" was Altamura and "la casa di Dante" a lake in Slovenia: the whole class, not the line.
const FAMOUS = 'Alhambra Acropolis Parthenon Colosseum Louvre Prado Uffizi Rijksmuseum Stonehenge Chambord Chenonceau Neuschwanstein Notre-Dame Atomium Efteling Legoland Belvedere Hofburg Wawel Generalife Alcazar Rialto Guggenheim Wembley Oktoberfest Palio Biennale Hogmanay Tomatina Tomorrowland Napoleon Caesar Cleopatra Mozart Beethoven Chopin Vivaldi Verdi Monet Manet Picasso Rembrandt Vermeer Rubens Munch Botticelli Caravaggio Michelangelo Shakespeare Dante Goethe Kafka Cervantes Hemingway Newton Darwin Einstein Calvin Luther Columbus Dracula Romeo Asterix Churchill'.split(' ');
test(`${FAMOUS.length} famous sights, people and events are no misspelt town and no region`, { skip }, () => {
  assert.ok(FAMOUS.length >= 60);
  for (const n of FAMOUS) {
    for (const [lang, q] of [['en', `visit the ${n}`], ['en', `in the footsteps of ${n}`], ['nl', `hotel bij de ${n}`], ['de', `Hotel bei ${n}`], ['fr', `pr\u00e8s de ${n}`], ['es', `museo de ${n}`], ['it', `la casa di ${n}`]]) {
      const r = read(q, lang);
      assert.equal(r.readAs, undefined, `${q} -> ${r.readAs?.[0].city}`);
      assert.equal(r.intent?.ground, undefined, `${q} -> the region ${r.intent?.ground?.name}`);
      const v = shown(r, lang);
      assert.doesNotMatch(v.say, new RegExp(`(?:^|\\s)(?:in|en|\u00e0|a) ${n}\\.`), q);
    }
  }
});

test('"near" and "and" are no word for "in": a hotel by Big Ben is in no region Big', { skip }, () => {
  for (const [lang, q] of [['nl', 'hotel bij de Big Ben'], ['nl', 'Romeo en Julia'], ['de', 'Bach und Beethoven']]) {
    const r = read(q, lang);
    assert.deepEqual([r.readAs, r.intent?.ground], [undefined, undefined], q);
  }
  assert.ok(read('weekend in de Ardennen', 'nl').intent.ground, 'a region behind "in" stays one');
  assert.ok(read('un week-end en Bourgogne', 'fr').intent.ground || read('un week-end en Bourgogne', 'fr').intent.facets.area, 'the French "en" is "in"');
});

const ENTRY = (value, label) => ({ kind: 'place', value, label });
const TWINS = {
  vocab: { byKey: new Map([['geneva', [ENTRY('GVA')]], ['genova', [ENTRY('GOA')]], ['paris', [ENTRY('PAR')]], ['parma', [ENTRY('PMF')]]]) },
  rows: [
    { id: 'GVA', city: 'Geneva', place: { base: 0.7 }, geonames: { population: 180000 } }, { id: 'GOA', city: 'Genoa', place: { base: 0.7 }, geonames: { population: 580000 } },
    { id: 'PAR', city: 'Paris', place: { base: 1 }, geonames: { population: 2100000 } }, { id: 'PMF', city: 'Parma', place: { base: 0.5 }, geonames: { population: 190000 } },
  ],
};
test('a first name before a surname is somebody, no misspelt town', { skip }, () => {
  for (const [lang, q] of [['it', 'Alessandra Amoroso'], ['it', 'concerto di Alessandra Amoroso'], ['en', 'where was Alessandra Amoroso born'], ['es', 'Valencio Vega Garcia']]) {
    assert.deepEqual([read(q, lang).readAs, read(q, lang).place], [undefined, null], q);
  }
  assert.equal(read('Salzbrug in May', 'en').readAs[0].id, 'SZG');
});

test('sleeping better is a wish for a trip, and off topic only when asked how', { skip }, () => {
  for (const [lang, q] of [['es', 'quiero comer bien y dormir mejor'], ['it', 'voglio mangiare bene e dormire meglio'], ['fr', 'je veux bien manger et mieux dormir'], ['nl', 'lekker eten en beter slapen']]) assert.notEqual(read(q, lang).scope?.kind, 'offtopic', q);
  for (const [lang, q] of [['en', 'how to sleep better'], ['de', 'wie kann ich besser schlafen'], ['nl', 'hoe kan ik beter slapen'], ['fr', 'comment mieux dormir'], ['es', 'c\u00f3mo dormir mejor'], ['it', 'come posso dormire meglio']]) assert.equal(read(q, lang).scope?.kind, 'offtopic', q);
});

test('a Christmas market is said to be nothing it can search for, in the words that were typed', { skip }, () => {
  for (const [lang, q, said, cc] of [['en', 'Christmas market in Germany', 'Christmas market', 'DE'], ['nl', 'kerstmarkt in Duitsland', 'kerstmarkt', 'DE'], ['de', 'Weihnachtsm\u00e4rkte in \u00d6sterreich', 'Weihnachtsm\u00e4rkte', 'AT'],
    ['fr', 'march\u00e9 de No\u00ebl en Allemagne', 'march\u00e9 de No\u00ebl', 'DE'], ['es', 'mercadillo de Navidad en Alemania', 'mercadillo de Navidad', 'DE'], ['it', 'mercatini di Natale in Germania', 'mercatini di Natale', 'DE']]) {
    const r = read(q, lang);
    assert.deepEqual([r.intent.facets.country, r.intent.facets.vibe], [cc, undefined], q);
    assert.ok(shown(r, lang).notes.some((n) => n.includes(said)), q);
  }
  // Beside one town too, and the town it starts from is not the answer.
  assert.ok(shown(read('Christmas market in Cologne'), 'en').notes.some((n) => n.includes('Christmas market')));
  for (const [lang, q] of [['en', 'christmas markets by train from Utrecht'], ['nl', 'kerstmarkt vanuit Utrecht'], ['fr', 'march\u00e9s de No\u00ebl depuis Bruxelles']]) assert.deepEqual(read(q, lang).intent.places, [], q);
  assert.equal(read('kerstmarkt van Keulen', 'nl').intent.places.length, 1);
});

test('a wish nothing here holds data on is said, beside a town too, and a filter or a sight of ours is not', { skip }, () => {
  for (const [lang, q, said] of [['en', 'vegan restaurants in Seville', 'vegan restaurants'], ['en', 'is there an outdoor ice rink in Bratislava in January?', 'ice rink'], ['nl', 'voetbalwedstrijd in Dortmund', 'voetbalwedstrijd'],
    ['de', 'gibt es koschere Restaurants in Prag?', 'koschere Restaurants'], ['fr', 'laverie automatique \u00e0 Vienne', 'laverie automatique'], ['es', 'sitios halal en Lucerna', 'sitios halal'], ['it', 'una casa sull\'albero in Austria', 'casa sull\'albero']]) {
    const v = shown(read(q, lang), lang);
    assert.equal((v.notes || []).filter((n) => n.includes(said)).length, 1, `${q}: ${v.notes}`);
  }
  for (const [lang, q] of [['en', 'wine tasting in Tokaj'], ['en', 'Rome in May'], ['de', 'Hotel am Golf von Neapel'], ['en', 'beaches near Porto'], ['nl', 'kastelen in Schotland']]) assert.equal(read(q, lang).intent.lacks, undefined, q);
  // A name that holds such a word is said whole, and once.
  const v = shown(read('somewhere near Nuovo Cinema Paradiso'), 'en');
  assert.equal((v.notes || []).filter((n) => /Cinema/.test(n)).length <= 1, true, String(v.notes));
});

// A wish that is on no list is not named, only that a part of the question was not used.
const PART = /part of your question|deel van je vraag|Teil deiner Frage|partie de votre question|parte de tu pregunta|parte della tua domanda/;
test('an answer about one town says what else was asked and nothing read; a question it answers gets no such note', { skip }, () => {
  for (const [lang, q, said] of [['en', 'where can I watch hurling in Kilkenny on a Sunday', 'hurling'], ['nl', 'Is er een rolschaatsdisco in Rotterdam?', 'rolschaatsdisco'], ['de', 'Wo kann ich in Bern beim Schwingen zuschauen?', 'schwingen'],
    ['fr', 'des perruques à Anvers', 'perruques'], ['es', 'necesito un notario en Atenas', 'notario'], ['it', 'riparazione zaini a Chamonix', 'zaini']]) assert.ok((shown(read(q, lang), lang).notes || []).some((n) => n.includes(said) || PART.test(n)), q);
  for (const [lang, q] of [['en', 'what does a day in Oslo cost for two on a normal budget'], ['de', 'Was sollte man in Lecce unbedingt sehen?'], ['fr', 'Combien de jours pour voir Séville sans courir ?'], ['es', 'que ver en Gante en medio dia'], ['en', 'Is Vienna nice in May?']]) {
    assert.ok(!(shown(read(q, lang), lang).notes || []).some((n) => /search for|suchen\.|chercher|buscar/.test(n) || PART.test(n)), q);
  }
});

test('Island is Iceland in German and any island in English', { skip }, () => {
  for (const q of ['Hotels in Island', 'Island im Juli', 'Wasserf\u00e4lle in Island']) assert.deepEqual([read(q, 'de').intent.facets.country, read(q, 'de').intent.facets.vibe], ['IS', undefined], q);
  assert.deepEqual([read('island in Greece').intent.facets.country, read('island in Greece').intent.facets.vibe], ['GR', 'island']);
});

test('two places as near are a doubt, unless one is far better known', () => {
  assert.equal(nearPlace('Geneva', TWINS), null, 'a known name is no slip');
  assert.equal(nearPlace('Genxva', TWINS), null);
  assert.equal(nearPlace('Parsi', TWINS).id, 'PAR');
  assert.equal(nearPlace('Parsi', TWINS).certain, true);
  assert.equal(nearPlace('Lyon', TWINS), null);
});

test('a word in lower case is a name only where a place stands', () => {
  const at = (q, unknown) => nearNames(q, unknown).map((x) => x.name);
  assert.deepEqual(at('what to do in salzbrug', ['salzbrug']), ['salzbrug']);
  assert.deepEqual(at('my salzbrug is broken again', ['salzbrug', 'broken']), []);
  assert.deepEqual(at('not talk to anyone', ['anyone']), []);
  // Behind an "and" only when a place stands before it, and never beside names that do have their capital.
  const nl = (q, unknown) => nearNames(q, unknown, { lang: 'nl', isPlace: (w) => w === 'rome' }).map((x) => x.name);
  assert.deepEqual(nl('we willen weg en dachten iets warms', ['dachten']), []);
  assert.deepEqual(nl('rome en barcelonna deze zomer', ['barcelonna']), ['barcelonna']);
  assert.deepEqual(at('we go to dachten with Mario', ['dachten', 'mario']), ['Mario']);
});

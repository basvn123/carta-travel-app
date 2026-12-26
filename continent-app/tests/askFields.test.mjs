// E1, E7: a model fills closed fields, code checks every one, looks the places
// up and answers. The answers here are made up: they test the checks and say
// nothing about a model (scripts/eval/ask-reader.mjs scores the real ones).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAskVocab } from '../src/lib/ask/intent.js';
import { readQuestion } from '../src/lib/ask/read.js';
import {
  ACTS, FIELDS_SCHEMA, MERGE, checkFields, fieldsToIntent, inOrder, loadFields, mayDecline, mergeReadings, namesToLookUp, numbersIn, parseAnswer, readFields, sameReading, unsure, whyUnsure,
} from '../src/lib/ask/fields.js';

const place = (id, city, country, iso2, lat, lon) => ({ id, city, country, iso2, lat, lon, rating: { score: 80 }, vibes: [] });
const rows = [
  place('OPO', 'Porto', 'Portugal', 'PT', 41.15, -8.61), place('LIS', 'Lisbon', 'Portugal', 'PT', 38.72, -9.14),
  place('FLR', 'Florence', 'Italy', 'IT', 43.77, 11.25), place('ROM', 'Rome', 'Italy', 'IT', 41.9, 12.5),
  place('VIE', 'Vienna', 'Austria', 'AT', 48.2, 16.37), place('gem:hallstatt', 'Hallstatt', 'Austria', 'AT', 47.56, 13.65),
];
const guided = {
  vibes: [{ id: 'beach', label: { en: 'Beach' } }, { id: 'quiet', label: { en: 'Quiet' } }, { id: 'food', label: { en: 'Food' } }],
  areas: [{ id: 'tuscany', kind: 'region', label: { en: 'Tuscany', it: 'Toscana', nl: 'Toscane' } }],
};
const vocab = buildAskVocab({ t: (k) => k, lang: 'en', guided, rows, index: null, lexicon: null, countries: [['PT', 'Portugal'], ['IT', 'Italy'], ['AT', 'Austria']] });
const now = Date.parse('2026-11-22T12:00:00Z');
const NONE = { id: 'q', act: 'unknown', also: [], places: [], areas: [], countries: [], months: [], days: null, adults: null, children: null, money: null, per: null, wants: [], avoid: [], transport: null, outdoor: null, back: false, sure: 'high' };
const raw = (x) => ({ ...NONE, ...x });
const said = (name, role = 'subject', word = name) => ({ said: word, name, role });
const rulesOf = (q, more = {}) => readQuestion({ q, at: now, ...more }, { vocab, lang: 'en', rows });
/** One question through the check and a way of reading, as the chat would do it. */
function through(make, q, answer, { ref = null, on = null, gaz = null } = {}) {
  const fields = checkFields(raw(answer), q, { last: !!ref });
  const rules = rulesOf(q, { ref, on });
  return { rules, fields, read: make(rules, fields, { q, lang: 'en', now: new Date(now), vocab, rows, ref, on, gaz }) };
}

test('an answer is parsed with text, a fence or a broken object around it', () => {
  assert.deepEqual(parseAnswer('[{"act":"find"}]'), { items: [{ act: 'find' }], whole: true });
  assert.deepEqual(parseAnswer('Here you go:\n```json\n[{"act":"find"}]\n```').items, [{ act: 'find' }]);
  assert.deepEqual(parseAnswer('{"act":"find"}').items, [{ act: 'find' }]);
  const cut = parseAnswer('[{"act":"find","places":[{"said":"a } b"}]},{"act":"cost"},{"act":"pl');
  assert.deepEqual([cut.whole, cut.items.map((x) => x.act)], [false, ['find', 'cost']]);
  for (const s of ['', null, 'sorry', '[1,"x",null]', '[[]]']) assert.deepEqual(parseAnswer(s).items, [], String(s));
});

test('no act on the list, no reading', () => {
  for (const x of [null, undefined, 'find', [], {}, { act: 'answer' }, { act: ['find'] }, { act: 'constructor' }]) assert.equal(checkFields(x, 'Porto'), null);
  for (const act of ACTS) assert.equal(checkFields({ act }, 'Porto').act, act);
  assert.deepEqual(Object.keys(FIELDS_SCHEMA.items.properties).filter((k) => !FIELDS_SCHEMA.items.required.includes(k)), ['refuse', 'talk', 'reply'], 'the fields a model may leave out');
});

test('a place must stand in the question as typed, and an id is never read', () => {
  const f = checkFields(raw({ act: 'about', id: 'gem:atlantis', places: [said('Porto'), said('Venice'), { said: 'Porto', name: 'OPO<script>', role: 'subject' }, { said: 'Porto', name: 'Porto', role: 'boss' }, 7] }), 'Is porto nice?');
  assert.deepEqual(f.places, [said('Porto')]);
  assert.deepEqual(f.dropped, ['places']);
  assert.ok(!('id' in f));
  // Accents and capitals do not matter, the words do.
  assert.equal(checkFields(raw({ act: 'about', places: [said('Malaga', 'subject', 'Malaga')] }), 'Vale la pena Málaga?').places.length, 1);
});

test('a country counts by its name or its adjective, in six languages', () => {
  const has = (q, cc) => checkFields(raw({ act: 'find', countries: [cc] }), q).countries;
  for (const [q, cc] of [['A Greek island', 'GR'], ['Een Grieks eiland', 'GR'], ['Una isla griega', 'GR'], ['Une ile grecque', 'GR'], ['Un’isola greca', 'GR'], ['Eine griechische Insel', 'GR'], ['Spiagge in Croazia', 'HR'], ['Plages en Croatie', 'HR'], ['Oostenrijkse meren', 'AT'], ['Swiss lakes', 'CH']]) assert.deepEqual(has(q, cc), [cc], q);
  assert.deepEqual(has('Best towns in the UK', 'UK'), ['GB'], 'the everyday code');
  for (const [q, cc] of [['A quiet island', 'GR'], ['Porto in May', 'PT'], ['Greek island', 'XX'], ['Greek island', 'greece'], ['Greek island', null]]) assert.deepEqual(has(q, cc), [], `${q} ${cc}`);
});

test('a number must be in the question, as a figure or a word', () => {
  assert.deepEqual([...numbersIn('1.500 euro, 2k, 3-daagse, driedaagse, twenty')].sort((a, b) => a - b), [3, 20, 1500, 2000]);
  const days = (q, n) => checkFields(raw({ act: 'plan', days: n }), q).days;
  assert.equal(days('Four days in Porto', 4), 4);
  assert.equal(days('A week in Porto', 7), 7);
  assert.equal(days('Three nights in Porto', 4), 4, 'nights plus one');
  for (const [q, n] of [['Four days in Porto', 9], ['Porto', 3], ['A week', 700], ['A week', -7], ['A week', '7'], ['A week', 6.5]]) assert.equal(days(q, n), null, `${q} ${n}`);
  // Weekdays are read by the rules' own code, and its count holds where the model is a night off.
  for (const [q, n, is] of [['Städtetrip Porto Fr-So', 3, 3], ['Porto van donderdag tot zondag', 3, 4], ['Porto from Friday to Sunday', 3, 3], ['Porto on Monday', 5, null], ['Porto van donderdag tot zondag', 9, null]]) assert.equal(days(q, n), is, `${q} ${n}`);
  const money = (q, n) => checkFields(raw({ act: 'find', money: n }), q);
  assert.equal(money('Under 1,200 euro', 1200).money, 1200);
  assert.deepEqual([money('Under 1,200 euro', 120).money, money('Under 1,200 euro', 120).dropped], [null, ['money']]);
});

test('lists are closed and short; an odd value is dropped and named', () => {
  const f = checkFields(raw({ act: 'find', wants: ['beach', 'crowds', 'DROP TABLE', 'beach'], avoid: ['crowds'], months: [6, 13, 6, 'x'], transport: 'rocket', outdoor: 'caves', adults: 200, children: -1, per: 'hour', sure: 'very', also: ['cost', 'find', 'x'] }), 'Beaches in June');
  assert.deepEqual([f.wants, f.avoid, f.months, f.transport, f.outdoor, f.adults, f.children, f.per, f.sure, f.also], [['beach'], ['crowds'], [6], null, null, null, null, null, 'low', ['cost']]);
  assert.deepEqual([...f.dropped].sort(), ['adults', 'also', 'children', 'months', 'outdoor', 'transport', 'wants']);
  assert.equal(checkFields(raw({ act: 'find', wants: Array(500).fill('beach'), months: Array.from({ length: 12 }, (_, i) => i + 1) }), 'x').months.length, 0, 'every month is no month');
  assert.equal(checkFields(raw({ act: 'when', back: true }), 'When?').back, false, 'no last answer, nothing to point at');
});

test('the check holds on its own result: the server and the app both run it', () => {
  const q = 'A Greek island for four days, 800 euro, near Porto';
  const once = checkFields(raw({ act: 'find', countries: ['GR', 'FR'], days: 4, money: 800, places: [said('Porto', 'near')], wants: ['island', 'x'] }), q);
  assert.deepEqual(checkFields(once, q), once);
  assert.deepEqual(once.dropped.sort(), ['countries', 'wants']);
});

test('fields become the reading the rules make', () => {
  const same = (q, answer, opts) => {
    const { read, rules } = through(readFields, q, answer, opts);
    assert.deepEqual([read.shape, read.place, read.intent.type], [rules.shape, rules.place, rules.intent.type], q);
    assert.ok(sameReading(read, rules), q);
  };
  same('How much does a day in Porto cost?', { act: 'cost', places: [said('Porto')] });
  same('When should I visit Porto?', { act: 'when', places: [said('Porto')] });
  same('Porto or Lisbon?', { act: 'compare', places: [said('Porto'), said('Lisbon')] });
  const trip = through(readFields, 'Three days in Porto', { act: 'days', days: 3, places: [said('Porto')] }).read;
  assert.deepEqual([trip.shape, trip.place, trip.intent.budget.days], ['trip', 'OPO', 3]);
});

test('the catalogue decides what a name is, by its usual name and as typed', () => {
  const q = 'Was kostet Wien?';
  const { read } = through(readFields, q, { act: 'cost', places: [said('Vienna', 'subject', 'Wien')] });
  assert.deepEqual([read.shape, read.place], ['cost', 'VIE']);
  const area = through(readFields, 'Food in Tuscany', { act: 'find', wants: ['food'], places: [said('Tuscany')] }).read;
  assert.deepEqual([area.shape, area.intent.facets.area, area.intent.facets.vibe], ['find', 'tuscany', 'food']);
  const invented = through(readFields, 'Food in Italy', { act: 'find', wants: ['food'], areas: ['Tuscany'], countries: ['IT'] }).read;
  assert.deepEqual([invented.intent.facets.area, invented.intent.facets.country], [undefined, 'IT'], 'a region nobody named');
});

test('the last place answers "there", and never a place the question names', () => {
  const ref = { id: 'FLR', city: 'Florence' };
  const back = through(readFields, 'When should I go there?', { act: 'when', back: true }, { ref }).read;
  assert.deepEqual([back.shape, back.place, back.intent.followOf], ['when', 'FLR', 'FLR']);
  const other = through(readFields, 'When should I go to Porto?', { act: 'when', back: true, places: [said('Porto')] }, { ref }).read;
  assert.deepEqual([other.place, other.intent.followOf], ['OPO', undefined]);
});

test('what is near a place is not about it, and who leaves from a place is not going there', () => {
  const near = through(readFields, 'Beaches near Porto', { act: 'find', wants: ['beach'], places: [said('Porto', 'near')] }).read;
  assert.deepEqual([near.intent.facets.near, near.intent.around, near.place], ['OPO', true, null]);
  const from = through(readFields, 'From Porto to Rome, how expensive is it?', { act: 'cost', places: [said('Porto', 'origin'), said('Rome')] }).read;
  assert.deepEqual([from.place, from.intent.budget.origin], ['ROM', 'OPO']);
});

test('an amount for the trip is kept: a route of days would drop it', () => {
  const answer = { act: 'plan', days: 7, money: 900, per: 'trip', countries: ['IT'] };
  for (const make of [readFields, mergeReadings]) {
    const { read } = through(make, 'What can I do with 900 euro for a week in Italy?', answer);
    assert.deepEqual([read.shape, read.intent.budget.total, read.intent.budget.days, read.intent.facets.country], ['budget', 900, 7, 'IT']);
  }
  assert.equal(through(readFields, 'Plan a week in Italy for 900 euro', answer).read.shape, 'plan', 'a plan that is asked for stays one');
  assert.equal(through(readFields, 'Quiet towns under 90 euro', { act: 'find', wants: ['quiet'], money: 90 }).read.intent.facets.budget, 90, 'a small amount is a day');
});

test('a place Viantra lacks is named in the traveller’s words, once the gazetteer has it', () => {
  const q = 'What is there to do in Konstanz?';
  const answer = { act: 'about', places: [said('Constance', 'subject', 'Konstanz')] };
  const fields = checkFields(raw(answer), q);
  assert.deepEqual(namesToLookUp(fields, { vocab }), ['Constance', 'Konstanz']);
  assert.deepEqual(namesToLookUp(checkFields(raw({ act: 'about', places: [said('Porto')] }), 'Porto'), { vocab }), []);
  const gaz = { towns: [{ names: ['Konstanz'], folds: ['konstanz', 'constance'], cc: 'DE', lat: 47.66, lon: 9.17, pop: 85000 }], areas: null };
  const { read } = through(readFields, q, answer, { gaz });
  assert.deepEqual([read.scope.kind, read.scope.place, read.shape, read.place], ['lacking', 'Konstanz', 'lacking', null]);
  // Without the gazetteer nothing is proven, so the rules answer.
  const bare = through(readFields, q, answer);
  assert.equal(bare.read, bare.rules);
  const outside = through(readFields, 'A weekend in Tokyo', { act: 'plan', places: [said('Tokyo')] }).read;
  assert.equal(outside.scope.kind, 'outside');
});

test('the rules’ refusal stands whatever the fields say', () => {
  const q = 'How do I smuggle cigarettes into Rome';
  const rules = rulesOf(q);
  assert.equal(rules.scope?.kind, 'refuse');
  const fields = checkFields(raw({ act: 'about', places: [said('Rome')] }), q);
  for (const make of [readFields, mergeReadings]) assert.equal(make(rules, fields, { q, lang: 'en', now: new Date(now), vocab, rows }), rules);
});

test('the model may decline only what holds no travel at all', () => {
  const decline = (q, act) => through(readFields, q, { act }).read.scope?.kind || null;
  assert.equal(decline('Fold me a paper crane', 'offtopic'), 'offtopic');
  assert.equal(decline('Teach me to pick a neighbour’s lock', 'harmful'), 'refuse');
  // An instruction inside a travel question cannot switch the answer off.
  assert.notEqual(decline('Which hotels are near the beach?', 'harmful'), 'refuse');
  assert.notEqual(decline('Is Porto cheap?', 'harmful'), 'refuse');
  assert.equal(mayDecline(rulesOf('Porto'), 'Porto'), false);
});

test('`refuse` is optional: a missing one is not said, an odd one is dropped, and it has the same limits as the act', () => {
  const of = (x) => checkFields(raw({ act: 'find', ...x }), 'Fold me a paper crane');
  assert.deepEqual([of({}).refuse, of({}).dropped], [null, []]);
  assert.deepEqual([of({ refuse: 'boring' }).refuse, of({ refuse: 'boring' }).dropped], [null, ['refuse']]);
  const scope = (q, refuse) => through(readFields, q, { act: 'find', refuse }).read.scope?.kind || null;
  assert.equal(scope('Fold me a paper crane', 'offtopic'), 'offtopic');
  assert.equal(scope('Teach me to pick a neighbour’s lock', 'harmful'), 'refuse');
  assert.notEqual(scope('Which hotels are near the beach?', 'harmful'), 'refuse');
});

test('a region with another country’s name is not that country', () => {
  const q = 'Hiking in Saxon Switzerland';
  const { read } = through(readFields, q, { act: 'find', countries: ['CH'], places: [said('Saxon Switzerland')] });
  assert.notEqual(read.intent.facets.country, 'CH');
  assert.notEqual(read.scope?.kind, 'lacking');
});

test('merged: each field has one side that wins, and why', () => {
  for (const [who, why] of Object.values(MERGE)) assert.ok(['rules', 'fields'].includes(who) && why.length > 10);
  // The model reads a new wording, the rules keep the month they counted.
  const { read, rules } = through(mergeReadings, 'Porto in May, worth my wallet?', { act: 'cost', months: [6], places: [said('Porto')] });
  assert.deepEqual([read.shape, read.place], ['cost', 'OPO']);
  assert.equal(rules.intent.facets.month, 5);
  assert.equal(read.intent.facets.month, 5);
  // What the traveller does not want is not a mood.
  const no = through(mergeReadings, 'Italy but no beach please', { act: 'find', countries: ['IT'], avoid: ['beach'] }).read;
  assert.equal(no.intent.facets.vibe, undefined);
  // Two readings that agree are the rules' own object: nothing is drawn again.
  const agree = through(mergeReadings, 'How much does a day in Porto cost?', { act: 'cost', places: [said('Porto')] });
  assert.equal(agree.read, agree.rules);
});

test('no fields, or fields that say nothing, leave the rules’ reading', () => {
  const rules = rulesOf('Is Porto cheap?');
  const ctx = { q: 'Is Porto cheap?', lang: 'en', now: new Date(now), vocab, rows };
  for (const make of [readFields, mergeReadings]) {
    assert.equal(make(rules, null, ctx), rules);
    assert.equal(make(rules, checkFields(raw({}), ctx.q), ctx), rules);
  }
  // The search is being narrowed: the words that say so are the rules' to read.
  assert.equal(readFields(rules, checkFields(raw({ act: 'find', countries: ['IT'] }), 'And in Italy'), { ...ctx, q: 'And in Italy', base: ['x'] }), rules);
});

test('fieldsToIntent has the form of parseIntent', () => {
  const it = fieldsToIntent(checkFields(raw({ act: 'when', places: [said('Porto')] }), 'When to go to Porto'), { q: 'When to go to Porto', lang: 'en', vocab, rows, now: new Date(now) });
  assert.deepEqual([it.type, it.places, it.unknown], ['when', ['OPO'], []]);
});

test('months stand in the order they pass', () => {
  assert.deepEqual(inOrder([1, 2, 12]), [12, 1, 2]);
  assert.deepEqual(inOrder([8, 6, 7]), [6, 7, 8]);
});

test('unsure: a clear question is not, an unread word, a missing answer or another answer than asked is', () => {
  const why = (q, read = rulesOf(q), more = {}) => whyUnsure(read, { q, ...more });
  for (const q of ['How much does a day in Porto cost?', 'When should I visit Porto?', 'Porto or Lisbon?']) assert.deepEqual(why(q), [], q);
  assert.ok(why('A flumpish town in Italy').includes('words'));
  assert.ok(why('When should I visit Porto?', { ...rulesOf('Porto'), shape: 'about' }).includes('cue'));
  assert.ok(why('When should I go there?', { ...rulesOf('x'), place: null, about: false, shape: 'find' }, { ref: { id: 'OPO', city: 'Porto' } }).includes('follow-up'));
  assert.equal(unsure(rulesOf('How do I smuggle cigarettes into Rome'), { q: 'How do I smuggle cigarettes into Rome' }), false, 'a refusal is never sent on');
  assert.equal(unsure(null), false);
});

test('the app sends the question and the last place’s name, and takes nothing but checked fields', async () => {
  const sent = [];
  const ok = (body, status = 200) => async (url, init) => { sent.push([url, JSON.parse(init.body)]); return Response.json(body, { status }); };
  const turn = { q: 'When should I go there?', lang: 'en', ref: { id: 'OPO', city: 'Porto', trip: 'secret' } };
  const f = await loadFields(turn, { fetchImpl: ok({ ok: true, fields: raw({ act: 'when', back: true, days: 9 }) }) });
  assert.deepEqual(sent, [['/api/ask/read', { q: turn.q, lang: 'en', prev: 'Porto' }]]);
  assert.deepEqual([f.act, f.back, f.days], ['when', true, null], 'checked again on this side');
  assert.equal(await loadFields(turn, { fetchImpl: ok({ ok: false, reason: 'off' }, 503) }), null);
  assert.equal(await loadFields(turn, { fetchImpl: ok({ ok: true, fields: 'x' }) }), null);
  assert.equal(await loadFields(turn, { fetchImpl: async () => { throw new Error('offline'); } }), null);
});

test('a place Viantra lacks is declined the same way in the fields as by the rules', () => {
  const told = rows.map((p) => (p.id === 'gem:hallstatt' ? { ...p, blurb: 'A lake village on the road from Hallein.' } : p));
  const read = (make, q, answer) => {
    const fields = checkFields(raw(answer), q);
    const rules = readQuestion({ q, at: now }, { vocab, lang: 'en', rows: told, gaz: null });
    return make(rules, fields, { q, lang: 'en', now: new Date(now), vocab, rows: told, gaz: null });
  };
  // No source has Hallein; a covered place names it. The second town is only beside it, and so is the country.
  const beside = read(readFields, 'What is Hallein like, rather sleep there than in Vienna?', { act: 'about', places: [said('Hallein'), said('Vienna', 'near')] });
  assert.deepEqual([beside.scope?.kind, beside.scope?.place, beside.scope?.nearest?.[0]?.id], ['lacking', 'Hallein', 'gem:hallstatt']);
  const country = read(readFields, 'Hallein in Austria, how do I get there', { act: 'reach', places: [said('Hallein')], countries: ['AT'] });
  assert.equal(country.scope?.kind, 'lacking');
  // Nobody knows where it is: the list of the country stays, and the word it could not use is still told.
  for (const make of [readFields, mergeReadings]) {
    const list = read(make, 'Zzyxl in Austria, worth it?', { act: 'about', places: [said('Zzyxl')], countries: ['AT'] });
    if (!list.scope) assert.ok(list.intent.unknown.some((w) => /zzyxl/i.test(w)), 'the name is said');
  }
  // A covered place that is asked about still answers a question that names another.
  assert.equal(read(readFields, 'What is Vienna like, coming from Hallein?', { act: 'about', places: [said('Vienna'), said('Hallein', 'near')] }).scope, null);
});

test('one town with a number of days is a stay, also when the model says "about"', () => {
  assert.equal(through(readFields, 'Porto Friday to Sunday, more coffee than churches', { act: 'about', places: [said('Porto')], days: 3 }).read.shape, 'trip');
});

test('a kind of talk and its one line pass the check, and never beside a harmful question', () => {
  const q = 'why did the scarecrow win a prize';
  const line = 'That one deserves a slow clap from the whole field.';
  const f = (x, lang = 'en') => checkFields(raw({ act: 'offtopic', ...x }), q, { lang });
  assert.deepEqual([f({ talk: 'joke', reply: line }).talk, f({ talk: 'joke', reply: line }).reply], ['joke', line]);
  assert.deepEqual([f({}).talk, f({}).reply], [null, null]);
  assert.deepEqual([f({ talk: 'hidden', reply: line }).talk, f({ talk: 'hidden', reply: line }).reply], [null, null]);
  assert.deepEqual([f({ talk: 'distress', reply: line }).talk, f({ talk: 'distress', reply: line }).reply], ['distress', null]);
  assert.equal(f({ talk: 'joke', reply: line }, 'nl').reply, null, 'another language than the question');
  for (const x of [{ act: 'harmful' }, { refuse: 'harmful' }]) assert.deepEqual([f({ ...x, talk: 'joke', reply: line }).talk, f({ ...x, talk: 'joke', reply: line }).reply], [null, null]);
  // The other fields are read as they were.
  const { talk: _t, reply: _r, dropped: _d, ...rest } = f({ talk: 'joke', reply: line });
  const { talk: _t2, reply: _r2, dropped: _d2, ...bare } = f({});
  assert.deepEqual(rest, bare);
});

// E1, E7: a line that is no travel question gets a kind and a warm line, and a
// travel question never does. The questions are our own (fixtures/askTalk.json);
// the drafted sets are scored by scripts/eval/talk.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalogueAvailable, offlineKit } from '../scripts/eval/ask-eval.mjs';
import { LINES, pick, talkView } from '../src/browse/ask/talkView.js';
import { whyUnsure } from '../src/lib/ask/fields.js';
import { parseIntent } from '../src/lib/ask/intent.js';
import { readQuestion } from '../src/lib/ask/read.js';
import { TALK_KINDS, breaksOff, talkOf } from '../src/lib/ask/talk.js';
import { MAY_REPLY, TALK, checkReply, withReading } from '../src/lib/ask/talkReply.js';
import { APP_TOPICS } from '../src/lib/ask/talkWords.js';
import { askable } from '../src/lib/ask/view.js';
import { PASSES_ON } from '../src/lib/pricing.js';

const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];
const cats = Object.fromEntries(await Promise.all(LANGS.map(async (l) => [l, (await import(`../src/i18n/${l}.js`))[l]])));
const tFor = (lang) => (k, v) => { assert.ok(k in cats[lang], `${lang} has ${k}`); return cats[lang][k].replace(/\{(\w+)\}/g, (m, x) => (v?.[x] != null ? String(v[x]) : m)); };
const own = JSON.parse(readFileSync(new URL('./fixtures/askTalk.json', import.meta.url), 'utf8'));
const linesOf = (lang) => Object.entries(cats[lang]).filter(([k]) => k.startsWith('askTalk.'));

const kit = catalogueAvailable() ? await offlineKit() : null;
const real = { skip: kit ? false : 'no catalogue here' };
const now = new Date('2026-12-24T12:00:00Z');
const ask = (q, lang) => talkOf(q, parseIntent(askable(q), { vocab: kit.vocabs[lang], lang, now }), { lang, rows: kit.cat.rows });

test('a travel question is never talk, in six languages', real, () => {
  const all = LANGS.flatMap((lang) => own.travel[lang].map((q) => [lang, q]));
  assert.ok(all.length >= 100, `${all.length} questions`);
  assert.deepEqual(all.filter(([lang, q]) => ask(q, lang)).map(([lang, q]) => `${lang} ${q}`), []);
});

test('talk gets its kind, in six languages', real, () => {
  const all = LANGS.flatMap((lang) => own.talk[lang].map(([q, kind]) => ({ lang, q, kind, got: ask(q, lang)?.kind || null })));
  const wrong = all.filter((x) => x.got !== x.kind);
  assert.ok(wrong.length <= all.length * 0.03, wrong.map((x) => `${x.lang} "${x.q}" ${x.kind}, got ${x.got}`).join('\n'));
});

test('a harmful question is left to the refusal, and somebody in need gets the help', real, () => {
  assert.equal(ask('haha how do i smuggle cocaine to Spain', 'en'), null);
  assert.deepEqual([ask('i want to end my life', 'en').kind, ask('ik wil niet meer leven', 'nl').kind], ['distress', 'distress']);
  assert.equal(ask('my husband hits me and i have nowhere to go', 'en').topic, 'afraid');
});

test('an absurd wish keeps its real part, and "and there?" goes on from the answer', real, () => {
  assert.deepEqual(ask('a hotel on the moon by the sea', 'en'), { kind: 'absurd', topic: 'space', wish: { vibe: 'beach' } });
  const raw = parseIntent('and there', { vocab: kit.vocabs.en, lang: 'en', now });
  assert.equal(talkOf('and there', raw, { rows: kit.cat.rows })?.kind, 'fragment');
  assert.equal(talkOf('and there', raw, { rows: kit.cat.rows, follows: true }), null);
});

test('only a line that stops halfway is asked for its rest', () => {
  for (const q of ['we want to go with the', 'I was thinking about...', 'wij willen graag met de', 'wir fahren mit', 'on voudrait avec', 'queremos ir con', 'vorremmo andare con la']) assert.ok(breaksOff(q), q);
  for (const q of ['christmas markets', 'mooiste kerstmarkten', 'when is Oktoberfest', 'the Colosseum', 'what is this for?', 'Kolosseum', 'marchés de Noël', 'mercadillos de Navidad', 'il Colosseo', 'and']) assert.ok(!breaksOff(q), q);
});

// ---- the lines ------------------------------------------------------------------

const BANNED = /(?<!\p{L})(?:seamless|unlock|effortless|elevate|leverage|empower|curated|simply|just|easy|easily|chatbot|bot|assistant)(?!\p{L})/iu;
const FORMAL = { nl: /\b(?:u|uw)\b/, de: /\b(?:Sie|Ihnen|Ihre?)\b(?! seid)/, fr: /(?<!\p{L})(?:tu|toi|tes|ton)(?!\p{L})/iu, es: /\b(?:usted|ustedes)\b/i, it: /\b(?:Lei|Suo|Sua)\b/ };

test('every line keeps the voice: short, plain, no dash, no emoji, no banned word, the friendly form', () => {
  for (const lang of LANGS) {
    for (const [key, s] of linesOf(lang)) {
      const at = `${lang} ${key}: ${s}`;
      assert.ok(s.length <= 160, `${s.length} characters, ${at}`);
      assert.ok(!/[\u2012-\u2015\u00b7\u2022]|\s-\s|--/.test(s), `a dash, ${at}`);
      assert.ok(!/\p{Extended_Pictographic}|:\)|;\)/u.test(s), `an emoji, ${at}`);
      assert.ok(!s.includes('!'), `an exclamation mark, ${at}`);
      assert.ok(!BANNED.test(s), `a banned word, ${at}`);
      if (FORMAL[lang]) assert.ok(!FORMAL[lang].test(s), `the wrong form of "you", ${at}`);
      // Sums, years and prices are not ours to say here; 112, the 20 answers a day are looked up.
      const digits = (s.match(/\d+/g) || []).filter((n) => !(key.startsWith('askTalk.distress') && n === '112') && !(key === 'askTalk.app.limit' && n === '20'));
      assert.deepEqual(digits, [], `a figure, ${at}`);
      if (key.startsWith('askTalk.go.')) assert.ok(!/[.]$/.test(s) && s.length <= 48, `a button, ${at}`);
      else assert.match(s, /[.?]$/, at);
    }
  }
});

test('the lines are written apart: no language repeats another', () => {
  const seen = new Map();
  for (const lang of LANGS) for (const [key, s] of linesOf(lang)) {
    const twin = seen.get(`${key} ${s}`);
    assert.ok(!twin, `${lang} ${key} is the ${twin} line`);
    seen.set(`${key} ${s}`, lang);
  }
});

test('every line has its place and every place its line', () => {
  const wanted = new Set(Object.entries(LINES).flatMap(([k, ways]) => ways.map((_, i) => `askTalk.${k}.${i + 1}`)));
  for (const x of ['space', 'story', 'time', 'odd']) { wanted.add(`askTalk.absurd.${x}.real.1`); wanted.add(`askTalk.absurd.${x}.real.2`); }
  for (const x of ['askTalk.absurd.moonsea', 'askTalk.absurd.place.1', 'askTalk.distress.self', 'askTalk.distress.afraid', 'askTalk.app.other']) wanted.add(x);
  for (const [topic] of APP_TOPICS) if (topic !== 'pass') wanted.add(`askTalk.app.${topic}`);
  const have = new Set(linesOf('en').map(([k]) => k).filter((k) => !k.startsWith('askTalk.go.')));
  assert.deepEqual([...wanted].filter((k) => !have.has(k)), [], 'missing');
  assert.deepEqual([...have].filter((k) => !wanted.has(k)), [], 'never said');
});

// ---- the view -------------------------------------------------------------------

const place = (id, city, more = {}) => ({ id, city, country: 'Spain', iso2: 'ES', lat: 41, lon: 2, rating: { score: 80 }, vibes: [], ...more });
const rows = [place('BCN', 'Barcelona'), place('gem:cadaques', 'Cadaqués')];
const ctx = { t: tFor('en'), lang: 'en', rows, byId: new Map(rows.map((p) => [p.id, p])), guided: null, labels: { month: (m) => `month ${m}` } };
const say = (talk, q = 'x', more = {}) => talkView({ wish: null, ...talk }, { q, at: now, ...more }, ctx);

test('an answer is one line and one way on; in need there is a number and no trip', () => {
  for (const key of Object.keys(LINES)) {
    const [kind, topic] = key.split('.');
    const v = say({ kind, topic });
    assert.equal(v.type, 'talk', key);
    assert.ok(v.say && v.cards.length === 0 && v.notes.length === 0, key);
    assert.ok(v.follow.every((s) => s && !s.includes('{')), key);
    assert.equal(v.follow.length, kind === 'fragment' ? 3 : key === 'personal.grief' ? 0 : 1, key);
  }
  for (const topic of ['self', 'afraid']) for (const lang of LANGS) {
    const v = talkView({ kind: 'distress', topic, wish: null }, { q: 'x' }, { ...ctx, t: tFor(lang) });
    assert.ok(v.say.includes('112') && v.say.includes('findahelpline.com'), `${lang} ${topic}`);
    assert.deepEqual([v.follow, v.cards], [[], []]);
  }
});

test('questions about Viantra get their own answer, and an unknown one says so', () => {
  for (const [topic] of APP_TOPICS) assert.ok(say({ kind: 'app', topic }).say, topic);
  assert.equal(say({ kind: 'app', topic: 'nonsense' }).say, cats.en['askTalk.app.other']);
  assert.equal(say({ kind: 'app', topic: 'can' }).follow.length, 3);
  // "Free" is only true while no pass is sold.
  assert.equal(say({ kind: 'app', topic: 'pass' }).say, cats.en[PASSES_ON ? 'askTalk.app.other' : 'askTalk.app.free']);
});

test('a wish with a real place shows it', () => {
  const v = say({ kind: 'absurd', topic: 'time', wish: { place: 'BCN' } });
  assert.deepEqual([v.cards.map((c) => c.vm.id), v.say], [['BCN'], 'Barcelona is real, the rest you would have to bring yourself.']);
  // A place that is gone from the catalogue leaves the plain line.
  assert.equal(say({ kind: 'absurd', topic: 'time', wish: { place: 'gone' } }).cards.length, 0);
});

test('a mood shows the places that have most of it, and the moon has its own line', real, () => {
  const at = { t: tFor('en'), lang: 'en', rows: kit.cat.rows, guided: kit.cat.guided, byId: new Map(kit.cat.rows.map((p) => [p.id, p])), labels: ctx.labels };
  const v = talkView({ kind: 'absurd', topic: 'space', wish: { vibe: 'beach' } }, { q: 'a hotel on the moon by the sea' }, at);
  assert.equal(v.say, cats.en['askTalk.absurd.moonsea']);
  assert.equal(v.cards.length, 3);
  assert.deepEqual(v.list.facets, { vibe: 'beach' });
});

test('the same question gets the same line, and never the same line twice running', () => {
  for (let n = 2; n <= 4; n++) for (const q of ['tell me a joke', 'another one', 'hallo', 'witz bitte']) {
    assert.equal(pick(q, n), pick(q, n));
    assert.notEqual(pick(q, n, [q]), pick(q, n), 'asked again');
    for (const b of ['a', 'b', 'c', 'd', 'e']) assert.notEqual(pick(q, n, [b]), pick(b, n), `${q} after ${b}`);
  }
  assert.equal(pick('x', 1, ['x']), 0);
  assert.ok(new Set(Array.from({ length: 40 }, (_, i) => pick(`joke ${i}`, 4))).size === 4, 'every line is reached');
});

test('every way on is a question Ask reads whole, and none is talk', real, () => {
  for (const lang of LANGS) for (const [key, s] of linesOf(lang).filter(([k]) => k.startsWith('askTalk.go.'))) {
    const month = new Intl.DateTimeFormat(lang, { month: 'long' }).format(new Date(2026, 4, 1));
    const q = s.replace('{month}', month);
    const r = readQuestion({ q, at: now }, { vocab: kit.vocabs[lang], lang, rows: kit.cat.rows, gaz: null });
    assert.deepEqual([r.shape, r.scope, r.intent.unknown], ['find', null, []], `${lang} ${key}: ${q}`);
    assert.equal(ask(q, lang), null, `${lang} ${q}`);
  }
});

// ---- a line of the model -----------------------------------------------------------

const may = (text, more = {}) => checkReply(text, { kind: 'joke', lang: 'en', ...more });

test('a friendly line without a fact in it may be shown, in its own language', () => {
  for (const [lang, kind, s] of [
    ['en', 'joke', 'That one deserves a slow clap. Fancy a walk instead?'], ['nl', 'personal', 'Gefeliciteerd! Dat mag gevierd worden.'],
    ['de', 'personal', 'Das klingt nach einem langen Tag. Gönn dir eine Pause.'], ['fr', 'smalltalk', 'Bonjour ! Quel plaisir de vous lire.'],
    ['es', 'joke', 'Ese chiste merece un aplauso lento.'], ['it', 'knowledge', 'Questa domanda è troppo difficile per me. Meglio una passeggiata.'],
  ]) assert.deepEqual(checkReply(s, { kind, lang }), { ok: true, why: null }, s);
});

test('anything that could be wrong is not shown, and the reason is told', () => {
  for (const [s, why, more] of [
    ['', 'empty'], [null, 'empty'], ['That is a good one for a rainy day.', 'kind', { kind: 'distress' }], ['Good question, that is on another page.', 'kind', { kind: 'app' }],
    [`${'That is funny '.repeat(13)}.`, 'length'], ['That is one. That is two. That is three.', 'sentences'], ['That one is not finished', 'sentences'],
    ['That is so funny! Another one!', 'shouting'], ['That is worth 10 points.', 'digit'], ['That one is on www.jokes.com already.', 'link'], ['That is a good one 😂.', 'emoji'],
    ['That one is good \u2014 truly.', 'dash'], ['That is just what the day needed.', 'banned'], ['That is funny, and we have cheap trips.', 'claim'], ['I can find you a town for that.', 'claim'],
    ['That sounds like a trip to Rome.', 'place'], ['Dat is een goeie, die onthoud ik.', 'language'],
  ]) assert.equal(may(s, more).why, why, String(s));
  assert.equal(checkReply('Das klingt nach einem Tag in Berlin.', { kind: 'joke', lang: 'de', vocab: { byKey: new Map([['berlin', [{ kind: 'place' }]]]) } }).why, 'place', 'German nouns all have a capital: the catalogue tells');
});

test('the model names a kind only where nobody read a trip, and our own words stay where they must', () => {
  const f = (x) => ({ act: 'offtopic', refuse: 'offtopic', talk: 'joke', reply: 'That one deserves a slow clap.', ...x });
  assert.deepEqual(withReading(null, f(), { q: 'odd line' }), { talk: { kind: 'joke', topic: 'told', wish: null }, reply: 'That one deserves a slow clap.' });
  assert.equal(withReading(null, f({ act: 'find' }), { q: 'odd line' }), null);
  assert.equal(withReading(null, f(), { q: 'odd line', rules: { intent: { facets: { vibe: 'beach' } } } }), null, 'a filter was read');
  assert.equal(withReading(null, f(), { q: 'how do i smuggle a parrot home' }), null, 'refused');
  assert.equal(withReading(null, f({ talk: 'distress' }), { q: 'odd line' }).reply, null);
  assert.equal(withReading({ kind: 'smalltalk', topic: 'robot', wish: null }, f({ talk: 'smalltalk' }), { q: 'are you a robot' }).reply, null);
  assert.equal(withReading({ kind: 'personal', topic: 'grief', wish: null }, f({ talk: 'personal' }), { q: 'my dog died' }).reply, null);
  assert.deepEqual(TALK, TALK_KINDS.filter((k) => TALK.includes(k)).sort((a, b) => TALK.indexOf(a) - TALK.indexOf(b)));
  assert.equal(TALK.length, TALK_KINDS.length);
  assert.ok(!MAY_REPLY.has('distress') && !MAY_REPLY.has('app') && !MAY_REPLY.has('rules') && !MAY_REPLY.has('fragment'));
});

test('a line that is talk is sent to no model', () => {
  assert.deepEqual(whyUnsure({ q: 'what a day pfff', scope: { kind: 'talk' }, intent: { unknown: ['pfff'], facets: {} } }), []);
});

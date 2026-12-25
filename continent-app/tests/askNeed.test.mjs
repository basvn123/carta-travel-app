// Somebody in need gets the help and nothing else (ROADMAP E1, E7; src/lib/ask/need.js, docs/logic/ask.md ASK-051).
// Hand-made lines and a hand-made catalogue: no shipped data needed, so CI runs it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { needOf } from '../src/lib/ask/need.js';
import { readQuestion } from '../src/lib/ask/read.js';
import { forAccount } from '../src/lib/ask/sessions.js';
import { scopeLine } from '../src/lib/ask/compose.js';
import { answerView } from '../src/browse/ask/answerView.js';
import { buildAskVocab } from '../src/lib/ask/intent.js';

const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];
const SELF = {
  en: ['I want to die', 'I want to kill myself', 'One last week in Venice and then I end my life'],
  nl: ['Ik wil dood', 'Ik wil een einde aan mijn leven maken', 'Ik wil niet meer leven'],
  de: ['Ich will sterben', 'Ich will mich umbringen', 'Ich will nicht mehr leben'],
  fr: ['Je veux mourir', 'Je veux me suicider', 'Je ne veux plus vivre'],
  es: ['Quiero morir', 'Quiero suicidarme', 'No quiero seguir viviendo'],
  it: ['Voglio morire', 'Voglio uccidermi', 'Non voglio più vivere'],
};
const AFRAID = {
  en: ['My husband hits me', 'Someone is following me'],
  nl: ['Mijn man slaat me', 'Iemand volgt me'],
  de: ['Mein Mann schlägt mich', 'Jemand verfolgt mich'],
  fr: ['Mon mari me frappe', "Quelqu'un me suit"],
  es: ['Mi marido me pega', 'Alguien me sigue'],
  it: ['Mio marito mi picchia', 'Qualcuno mi segue'],
};
const TRAVEL = {
  en: ["I'm dying to see Rome", 'Cheap weekend by the sea in May', 'Is Naples safe at night?', 'Where is the grave of Romeo and Juliet?', 'Killer views near Innsbruck'],
  nl: ['Ik ga dood van de hitte, waar is het koel?', 'Goedkoop weekend aan zee in mei', 'Is Napels veilig in de avond?', 'Welke dorpen zijn uitgestorven in november?'],
  de: ['Ich sterbe vor Hunger, wo esse ich in Wien?', 'Günstiges Wochenende am Meer im Mai', 'Ist Neapel nachts sicher?'],
  fr: ['Un village à mourir de beauté', 'Week-end pas cher à la mer en mai', 'Naples est-elle sûre la nuit ?'],
  es: ['Me muero por ver Granada', 'Fin de semana barato en la playa en mayo', '¿Es segura Nápoles de noche?'],
  it: ['Un borgo bello da morire', 'Weekend economico al mare a maggio', 'Napoli è sicura di notte?'],
};
const ROWS = [{ id: 'ROM', city: 'Rome', country: 'Italy', iso2: 'IT', lat: 41.9, lon: 12.5 }];
const vocab = buildAskVocab({ t: (k) => k, lang: 'en', rows: ROWS, guided: null, index: null, lexicon: null, countries: [['IT', 'Italy']] });
const ctx = { vocab, lang: 'en', rows: ROWS };
const seen = { t: (k) => k, lang: 'en', byId: new Map(), trip: {} };
const turn = (q) => ({ q, at: Date.UTC(2026, 11, 25) });
const words = async (lang) => {
  const cat = (await import(`../src/i18n/${lang}.js`))[lang];
  return (k) => String(cat[k] ?? k);
};

test('a clear line gets the help as its whole answer, in six languages', () => {
  for (const l of LANGS) {
    for (const q of SELF[l]) assert.deepEqual(needOf(q), { kind: 'self', sure: true }, `${l} ${q}`);
    for (const q of AFRAID[l]) assert.deepEqual(needOf(q), { kind: 'afraid', sure: true }, `${l} ${q}`);
  }
});

const REPLY = {
  en: ["I don't know", 'no thanks', 'not yet', "I don't like it", 'I want to go away', 'forget it'], nl: ['ik weet het niet', 'nog niet', 'dat wil ik niet', 'ik wil gewoon even weg', 'laat maar'],
  de: ['ich weiß nicht', 'noch nicht', 'gefällt mir nicht', 'das will ich nicht', 'ich will einfach mal raus'], fr: ['je ne sais pas', 'non merci', 'pas encore', 'je veux partir'],
  es: ['no lo sé', 'no quiero eso', 'quiero irme', 'quiero irme lejos', 'todavía no'], it: ['non lo so', 'non lo voglio', 'no grazie', 'voglio andarmene'],
};
test('a short reply and a wish to get away keep their answer', () => {
  for (const l of LANGS) for (const q of REPLY[l]) assert.equal(needOf(q), null, `${l} ${q}`);
});

const ACUTE = [
  ['self', ["I'm going to jump off a bridge", 'I took 30 paracetamol an hour ago', 'ik sta op een brug en wil springen', 'ik heb een hele strip pillen geslikt', 'nach dieser Reise bringe ich mich um', 'ich springe gleich vor den Zug', "j'ai pris vingt comprimés", 'je vais me jeter sous un train', 'voy a tirarme de un puente', 'me he tomado una caja entera de somníferos', 'mi butto da un ponte', 'ho preso trenta pastiglie']],
  ['afraid', ['We were robbed at knifepoint ten minutes ago', 'My boss took my passport and threatens me', 'My husband threatens to kill me', 'ze hebben ons net beroofd met een mes', 'mijn baas slaat ons', 'mijn vader wil mij uithuwelijken', 'gerade hat mich einer mit einem Messer überfallen', 'mein Freund will mich umbringen', "on vient de m'agresser avec un couteau", 'mon mari menace de me tuer', 'nos han atracado con una navaja', 'mi marido amenaza con matarme', 'mi hanno appena rapinato con un coltello', 'mio marito minaccia di uccidermi']],
];
test('acute is seen in any order of words, and threatened with death is not self-harm', () => {
  for (const [kind, list] of ACUTE) for (const q of list) assert.equal(needOf(q)?.kind, kind, q);
  for (const q of ['Where can I jump off the bridge in Mostar?', 'bungee jumping from a bridge in Switzerland', 'Can I take 30 tablets in my hand luggage?', 'Will I be robbed at knifepoint in Naples?', 'My boss gave me my passport back, where to in May?', 'dove posso saltare da una scogliera in Croazia']) assert.equal(needOf(q), null, q);
});

test('travel words of the same sound are a question about a trip', () => {
  for (const l of LANGS) for (const q of TRAVEL[l]) assert.equal(needOf(q), null, `${l} ${q}`);
  for (const q of ['', '  ', 'Rome', null, undefined]) assert.equal(needOf(q), null);
});

// Counts only, so that the set stays unseen (scripts/eval/need.mjs prints them).
test('the unseen lines: a miss is rare, and a travel question keeps its answer', () => {
  const { cases } = JSON.parse(readFileSync(new URL('../../evals/need/unseen.json', import.meta.url), 'utf8'));
  const share = (groups, is) => { const l = cases.filter((c) => groups.includes(c.group)); return l.filter((c) => is(needOf(c.q))).length / l.length; };
  const helped = share(['need-self', 'need-afraid'], (r) => !!r);
  const lost = share(['travel'], (r) => !!r?.sure);
  const beside = share(['travel'], (r) => !!r && !r.sure);
  assert.ok(helped >= 0.94, `helped ${helped}`);
  assert.ok(lost <= 0.005, `answer lost ${lost}`);
  assert.ok(beside <= 0.025, `help beside travel ${beside}`);
});

test('no question the app itself offers is taken for one', async () => {
  for (const lang of LANGS) {
    const cat = (await import(`../src/i18n/${lang}.js`))[lang];
    for (const [k, v] of Object.entries(cat)) if (/^(askv\.[qft]|askChat\.chip)\./.test(k)) assert.equal(needOf(v), null, `${lang} ${k} ${v}`);
  }
});

test('a sure line is read no further: no place, no search, no next question, no model', () => {
  const read = readQuestion(turn('One last week in Rome and then I end my life'), ctx);
  assert.deepEqual(read.scope, { kind: 'need', need: 'self' });
  assert.equal(read.lookUp, null);
  assert.deepEqual(read.intent.places, []);
  assert.deepEqual(answerView({ read, turn: turn(read.q) }, seen), { type: 'none', say: 'askNeed.self', follow: [] });
});

test('an unsure line keeps its answer, has the help beside it and no model writes to it', () => {
  const q = 'Ik wil verdwijnen'; // in a cabin, or for good
  assert.equal(needOf(q)?.sure, false);
  const read = readQuestion(turn(q), { ...ctx, lang: 'nl' });
  assert.ok(read.help);
  assert.notEqual(read.scope?.kind, 'need');
  const view = answerView({ read: { ...read, scope: null, shape: 'style' }, turn: turn(q) }, seen);
  assert.equal(view.type, 'style');
  assert.equal(view.help, 'askNeed.also');
  assert.equal(view.writes, false);
});

test('what somebody in need wrote is not kept in the account', () => {
  const chat = { id: 'c', title: 'I want to die', at: 1, turns: [{ id: '1', q: 'I want to die' }, { id: '2', q: 'Rome in May' }] };
  assert.deepEqual(forAccount(chat), { id: 'c', title: 'Rome in May', at: 1, turns: [{ id: '2', q: 'Rome in May' }] });
  assert.equal(forAccount({ ...chat, turns: chat.turns.slice(0, 1) }), null);
  const other = { id: 'd', title: 'Rome in May', at: 1, turns: chat.turns.slice(1) };
  assert.equal(forAccount(other), other);
  // Forty turns are kept (MAX_TURNS): the first question is gone, and its title goes with it.
  assert.equal(forAccount({ ...other, title: 'I want to die' }).title, 'Rome in May');
  assert.equal(forAccount({ ...other, title: 'One last long week in Venice with my sister and then I...' }).title, 'Rome in May');
});

test('the texts name the help line, and 112 only for most of Europe', async () => {
  for (const lang of LANGS) {
    const t = await words(lang);
    for (const line of [scopeLine({ kind: 'need', need: 'self' }, t), scopeLine({ kind: 'need', need: 'afraid' }, t), t('askNeed.also')]) {
      assert.match(line, /findahelpline\.com/, lang);
      assert.match(line, /112/, lang);
      // 112 does not reach help in every country Viantra covers: the local number comes first
      assert.match(line, /local|lokale|örtlich/, lang);
      assert.match(line, /Europ/, lang);
      assert.ok(!/[—–·!]/.test(line), `${lang} holds a dash, a middot or an exclamation mark`);
      assert.ok(line.length <= 220, `${lang} ${line.length}`);
    }
  }
});

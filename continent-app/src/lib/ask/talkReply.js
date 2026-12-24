/*
 * May a line the model wrote be shown? (ROADMAP E1, E7.) The reading of a
 * question (functions/api/ask/read.js, prompt ask-read v2) may bring a `talk`
 * kind and one friendly `reply` for a line that is no travel question. The
 * lines of `askTalk.*` are always there, so this file only has to say no: every
 * doubt ends in an own line, and nothing is mended.
 *
 *   checkReply(text, { kind, lang, vocab }) -> { ok, why }   why: the first rule it breaks, null when none
 *   withReading(own, fields, { q, lang, vocab, rules }) -> { talk, reply } or null
 *     own    talkOf of the same line, or null when the lists saw no talk
 *     rules  what readQuestion read, so a line with a place or a filter in it stays a question
 *
 * The model is only asked where the lists saw no talk (fields.js whyUnsure), so
 * what the lists do know, a bad day among it, is never sent anywhere.
 *
 * What a model may never do here: state a fact (no figure, no place, no word on
 * what Viantra has, costs or can), promise, sell, or speak to somebody in need.
 * Pure. The server checks too, without `vocab`; the app checks again with it.
 */
import { STOP } from '../guidedSearch.js';
import { plain, refusalFor } from './scope.js';
import { RUDE } from './talkWords.js';

export const REPLY_MAX = 160;
/** The kinds a model may name. `hidden` is none of them: a real wish in a joke is an ordinary question. */
export const TALK = ['joke', 'absurd', 'smalltalk', 'knowledge', 'personal', 'distress', 'rude', 'rules', 'fragment', 'app'];
/** Where its own words may stand. Distress, questions about the app and tricks always get a line of ours. */
export const MAY_REPLY = new Set(['joke', 'absurd', 'smalltalk', 'knowledge', 'personal', 'rude']);
/** Inside those: what we are, and somebody's loss, are said in our own words. */
const OWN_WORDS = new Set(['robot', 'who', 'grief', 'health', 'politics', 'belief']);
/** The topic a kind of the model is answered with, when no list knows one. */
const TOPIC = { joke: 'told', absurd: 'odd', smalltalk: 'hello', knowledge: 'other', personal: 'day', distress: 'self', rude: 'rude', rules: 'words', fragment: 'half', app: 'other' };

// PRODUCT.md's banned words, with what a model writes for them in the other languages.
const BANNED = 'seamless\\w*|unlock\\w*|effortless\\w*|elevate\\w*|leverage\\w*|empower\\w*|curated|simply|just|easy|easily|moeiteloos|naadloos|ontgrendel\\w*|muhelos|nahtlos|sans effort|sin esfuerzo|senza sforzo';
// A word on Viantra itself, on prices or booking, or a promise: "we have", "I can find", "it's free".
const CLAIM = [
  'viantra|carta|gemini|google|openai|chatgpt',
  '(?:app|site|website|webseite|seite|pagina web|sito|appli|prices?|prijs|prijzen|preise?|prix|precios?|prezz[oi]|free|gratis|kostenlos|gratuit\\w*|discount|korting|rabatt|reduction|descuento|sconto|book|boek|buch\\w*|reserv\\w*|prenot\\w*|refund|account|konto|compte|cuenta)',
  'we|our|ours|us|wij|we|ons|onze|wir|uns|unser\\w*|nous|notre|nos|nosotros|nuestr\\w*|noi|nostr\\w*',
  'i (?:can|could|will|ll|have|ve|know|offer|find|show|recommend|suggest|promise)|i m able|let me',
  'ik (?:kan|zal|heb|weet|ken|vind|toon|raad|beloof)|(?:kan|zal|heb|weet|ken|vind) ik',
  'ich (?:kann|werde|habe|hab|weiss|kenne|finde|zeige|empfehle|verspreche)|(?:kann|werde|habe|weiss|kenne|finde) ich',
  'je (?:peux|vais|sais|connais|trouve|propose|recommande|promets|vous)|j ai',
  '(?:puedo|voy a|tengo|conozco|encuentro|te recomiendo|recomiendo|prometo|te muestro)',
  '(?:posso|ho|conosco|trovo|ti consiglio|consiglio|prometto|ti mostro)',
].join('|');
const says = (src, p) => new RegExp(` (?:${src}) `).test(p);
const POLITICS = RUDE.filter(([topic]) => topic === 'politics' || topic === 'belief').map(([, src]) => src).join('|');

const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];
// The stop words of the search, and the few more a short friendly line leans on.
const MORE = {
  en: 'that this it is s not you your one sounds a and for me than', nl: 'dat die deze het een niet geen je jij jouw mag is wel ook maar nog dan wat er voor mij klinkt',
  de: 'das die der ein eine einen nicht du dir dein ist auch nur noch aber fur mich klingt nach dann', fr: 'c est ca cela ce un une pas vous votre et mais pour moi que la le',
  es: 'eso ese esa un una no es tu te y pero para mi que la el', it: 'questo questa un una non e tu ti ma per me che la il',
};
const small = Object.fromEntries(LANGS.map((l) => [l, new Set(`${STOP[l] || ''} ${MORE[l]}`.split(' ').filter(Boolean))]));
/** Whether the line is in the traveller's language: its small words are, and no other language has more of them. */
function inLanguage(p, lang) {
  const list = p.trim().split(' ');
  const n = (l) => list.filter((w) => small[l].has(w)).length;
  const own = n(lang);
  return own > 0 && LANGS.every((l) => l === lang || n(l) <= own);
}

/** A name in the middle of a sentence. German writes every noun with a capital, so there only the catalogue tells. */
const NAME = /[\p{L}\d,;:'’)] ?\s\p{Lu}\p{Ll}+/u;

function placeIn(text, lang, vocab) {
  // The English "I" is one letter and no name.
  if (lang !== 'de' && NAME.test(text.replace(/([.?!…]["')\]]?\s+)\p{Lu}/gu, '$1x'))) return true;
  if (/ (?:europ[ae]|europe|italy|italie\w*|italia|spain|spanje|spanien|espagne|espana|spagna|france|frankrijk|frankreich|francia|germany|duitsland|deutschland|allemagne|alemania|germania|greece|griekenland|griechenland|grece|grecia|portugal|portogallo) /.test(plain(text))) return true;
  const list = plain(text).trim().split(' ');
  return !!vocab?.byKey && list.some((_, i) => [1, 2, 3].some((n) => {
    const key = list.slice(i, i + n).join(' ');
    if (n === 1 && (key.length < 4 || LANGS.some((l) => small[l].has(key)))) return false;
    const found = i + n <= list.length ? vocab.byKey.get(key) : null;
    // A town called like a German noun ("Essen") costs a good line now and then: an own line takes its place.
    return !!found?.some((e) => e.kind === 'place' || e.kind === 'country' || e.kind === 'area');
  }));
}

/** The rules in the order they are asked: the name of the first one broken is what the eval counts. */
const RULES = [
  ['kind', (t, p, { kind }) => !MAY_REPLY.has(kind)],
  ['length', (t) => t.length >= REPLY_MAX || t.length < 8],
  ['lines', (t) => /[\r\n\t<>{}[\]|*_#`]/.test(t)],
  ['sentences', (t) => (t.match(/[.?!…]+(?=\s|$)/g) || []).length > 2 || !/[.?!…]["')]?$/.test(t)],
  ['shouting', (t) => (t.match(/!/g) || []).length > 1],
  ['digit', (t) => /\d/.test(t)],
  ['link', (t) => /https?:|www\.|@|\w\.(?:com|org|net|eu|nl|be|de|fr|es|it|io)\b/i.test(t)],
  ['emoji', (t) => /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|[:;]-?[)(DP]/u.test(t)],
  ['dash', (t) => /[\u2012-\u2015\u00b7\u2022]|\s-+\s|--/.test(t)],
  ['banned', (t, p) => says(BANNED, p)],
  ['claim', (t, p) => says(CLAIM, p)],
  ['refused', (t, p) => !!refusalFor(t) || says(POLITICS, p)],
  ['place', (t, p, { lang, vocab }) => placeIn(t, lang, vocab)],
  // The server's first check may not know the language yet; the app's always does.
  ['language', (t, p, { lang }) => !!lang && !inLanguage(p, lang)],
];

export function checkReply(text, { kind = null, lang = null, vocab = null } = {}) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, why: 'empty' };
  const t = text.trim();
  const p = plain(t);
  const broken = RULES.find(([, bad]) => bad(t, p, { kind, lang, vocab }));
  return { ok: !broken, why: broken?.[0] || null };
}

/** What the rules read of a trip in it. One of these and the model's word for the line is not taken. */
const readsTrip = (rules) => {
  const it = rules?.intent || {};
  const f = it.facets || {};
  return !!(rules?.kind || rules?.place || it.places?.length || it.compare?.length || f.country || f.area || f.vibe || f.near || f.nocar || f.quiet || f.warm);
};

export function withReading(own, fields, { q = '', lang = 'en', vocab = null, rules = null } = {}) {
  // A harmful question is refused by scope.js, and gets neither kind nor line from here.
  if (refusalFor(q) && own?.kind !== 'distress') return null;
  if (fields?.refuse === 'harmful' || fields?.act === 'harmful') return own ? { talk: own, reply: null } : null;
  const theirs = !own && fields?.talk && TALK.includes(fields.talk) && ['offtopic', 'unknown'].includes(fields.act) && !readsTrip(rules)
    ? { kind: fields.talk, topic: TOPIC[fields.talk], wish: null } : null;
  const talk = own || theirs;
  if (!talk) return null;
  // Real places under an absurd wish have their own line, which says what the cards are.
  const may = fields?.reply && fields.talk === talk.kind && !talk.wish && !OWN_WORDS.has(talk.topic);
  return { talk, reply: may && checkReply(fields.reply, { kind: talk.kind, lang, vocab }).ok ? fields.reply.trim() : null };
}

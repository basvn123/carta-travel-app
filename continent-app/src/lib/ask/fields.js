/*
 * A second way to understand a question (ROADMAP E1, E7): a small model call
 * fills a closed set of fields (functions/api/ask/read.js) and this file does
 * the rest in code. It checks every field against the question, looks every
 * place up in Viantra's own catalogue or gazetteer, and makes the same reading
 * read.js makes from the rules, so the answer is drawn as it always was.
 *
 * The model is good with wordings and bad with facts, so nothing it writes on a
 * trip is shown (a friendly `reply` to a joke may be, once talkReply.js lets it
 * through, and no field below reads it): a name it gives is only looked up, and a place Viantra lacks is named
 * in the traveller's own words. An id from the model is never read.
 *
 *   FIELDS_SCHEMA                 the answer's shape, for a provider that takes one
 *   parseAnswer(text)             the objects in an answer, also with text around them
 *   checkFields(raw, q, { last, lang }) the fields that hold, or null when the reading is no use
 *   namesToLookUp(fields, ctx)    names only the gazetteer can place, to load first
 *   readFields(rules, fields, ctx)      a reading from the fields
 *   mergeReadings(rules, fields, ctx)   a reading from both, field by field (MERGE)
 *   fieldsToIntent(fields, ctx)   the intent alone, as parseIntent gives it
 *   whyUnsure(read, turn), unsure(read, turn)   is a reading by the rules worth a second look
 *   sameReading(a, b)             would both show the same answer (for `shadow`)
 *   loadFields(turn, opts)        asks the server; null on any failure
 *
 *   rules  what readQuestion returned for the same question; every failure ends in it
 *   ctx    { q, lang, now, vocab, rows, ref, on, base, gaz }
 *          q, ref, on, base   as in read.js: the question as typed, the last place, the page, the search it narrows
 *          gaz                { towns, areas } for namesToLookUp's names, or null when the gazetteer cannot say
 *
 * Pure, apart from loadFields: no React, no storage.
 */
import { STOP, kmBetween, words } from '../guidedSearch.js';
import { asksOf, parseIntent } from './intent.js';
import { placeCandidate } from './outside.js';
import { askScope, borrowedRegion, coveredName, nearestCovered, plain, townNamed } from './scope.js';
import { TRAVEL_WORDS } from './scopeWords.js';
import { isReadWord, readKind } from './kinds.js';
import { pointsBack } from './followup.js';
import { REPLY_MAX, TALK, checkReply } from './talkReply.js';
import { placeOf, refines, shapeOf } from './view.js';
import { emptyState } from '../../browse/filters/kindFilters.js';

// ---- The closed set ----------------------------------------------------------

export const ACTS = ['find', 'about', 'when', 'days', 'cost', 'compare', 'plan', 'reach', 'around', 'outdoor', 'practical', 'style', 'offtopic', 'harmful', 'unknown'];
export const ROLES = ['subject', 'origin', 'near'];
export const WANTS = ['beach', 'lake', 'island', 'mountain', 'views', 'nature', 'hiking', 'adventure', 'city', 'village', 'oldtown', 'castles', 'unesco', 'art', 'food', 'nightlife', 'spa', 'romantic', 'family', 'quiet', 'warm', 'cheap'];
export const AVOID = [...WANTS, 'crowds'];
export const TRANSPORT = ['car', 'nocar', 'public', 'fly'];
export const OUTDOOR = ['trails', 'beaches', 'lakes', 'mountains', 'cycling'];
export const SURE = ['high', 'medium', 'low'];
const PER = ['day', 'trip'];
export const REFUSE = ['harmful', 'offtopic'];
const MAX = { also: 2, places: 4, areas: 3, countries: 3, months: 12, wants: 6, avoid: 6 };

const oneOf = (list, nullable = false) => ({ type: 'STRING', enum: list, ...(nullable ? { nullable: true } : {}) });
const listOf = (items, maxItems) => ({ type: 'ARRAY', items, maxItems });
const whole = { type: 'INTEGER', nullable: true };
const PROPS = {
  id: { type: 'STRING' },
  act: oneOf(ACTS), also: listOf(oneOf(ACTS), MAX.also),
  places: listOf({ type: 'OBJECT', properties: { said: { type: 'STRING' }, name: { type: 'STRING' }, role: oneOf(ROLES) }, required: ['said', 'name', 'role'] }, MAX.places),
  areas: listOf({ type: 'STRING' }, MAX.areas), countries: listOf({ type: 'STRING' }, MAX.countries),
  months: listOf({ type: 'INTEGER' }, MAX.months), days: whole, adults: whole, children: whole,
  money: whole, per: oneOf(PER, true), wants: listOf(oneOf(WANTS), MAX.wants), avoid: listOf(oneOf(AVOID), MAX.avoid),
  transport: oneOf(TRANSPORT, true), outdoor: oneOf(OUTDOOR, true), back: { type: 'BOOLEAN' }, sure: oneOf(SURE),
};
/** Said beside the act, and only when it applies: a missing one means "not said", never "it is fine". */
const OPTIONAL = { refuse: oneOf(REFUSE, true), talk: oneOf(TALK, true), reply: { type: 'STRING', nullable: true } };
/** Gemini's responseSchema: a list, because the prompt asks for one object per question. */
export const FIELDS_SCHEMA = { type: 'ARRAY', items: { type: 'OBJECT', properties: { ...PROPS, ...OPTIONAL }, required: Object.keys(PROPS) } };

// ---- Reading an answer --------------------------------------------------------

const tryJson = (s) => { try { return JSON.parse(s); } catch { return undefined; } };
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Every balanced {...} on the top level, so one broken object does not cost the others. */
function objectsIn(text) {
  const out = [];
  let depth = 0; let from = 0; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '\\') i++; else if (c === '"') quoted = false; continue; }
    if (c === '"' && depth) quoted = true;
    else if (c === '{') { if (!depth) from = i; depth++; }
    else if (c === '}' && depth && --depth === 0) out.push(text.slice(from, i + 1));
  }
  return out;
}

/** The objects of an answer: { items, whole }. `whole` is false when the list itself did not parse. */
export function parseAnswer(text) {
  const s = String(text ?? '');
  const a = s.indexOf('[');
  const b = s.lastIndexOf(']');
  const list = tryJson(s.trim()) ?? (a >= 0 && b > a ? tryJson(s.slice(a, b + 1)) : undefined);
  if (Array.isArray(list)) return { items: list.filter(isObj), whole: true };
  if (isObj(list)) return { items: [list], whole: true };
  return { items: objectsIn(s).map(tryJson).filter((x) => isObj(x) && 'act' in x), whole: false };
}

// ---- Does a field stand in the question? ---------------------------------------

const NUMBERS = {
  1: 'one a an een ein eine einen un une una uno', 2: 'two twee zwei deux dos due couple', 3: 'three drie drei trois tres tre', 4: 'four vier quatre cuatro quattro',
  5: 'five vijf funf fuenf cinq cinco cinque', 6: 'six zes sechs seis sei', 7: 'seven zeven sieben sept siete sette', 8: 'eight acht huit ocho otto',
  9: 'nine negen neun neuf nueve nove', 10: 'ten tien zehn dix diez dieci', 11: 'eleven elf onze once undici', 12: 'twelve twaalf zwolf zwoelf douze doce dodici',
  14: 'fourteen veertien vierzehn quatorze catorce quattordici', 15: 'fifteen vijftien funfzehn quinze quince quindici', 20: 'twenty twintig zwanzig vingt veinte venti', 21: 'eenentwintig', 30: 'thirty dertig dreissig trente treinta trenta',
  100: 'hundred honderd hundert cent cien cento', 1000: 'thousand duizend tausend mille mil',
};
const NUMBER_OF = new Map(Object.entries(NUMBERS).flatMap(([n, l]) => l.split(' ').map((w) => [w, Number(n)])));
// A stretch of time that holds its number of days without saying it.
const SPAN = /\b(?:week|weken|woche|midweek|fortnight|semaine|quinzaine|week end|semana|fin de semana|settiman|fine settimana|puente|ponte|weekend|wochenende|month|maand|monat|mois|mes|mese)/;
const NIGHT = /\b(?:night|nacht|nuit|noche|notte|notti)/;

/** The numbers a question holds, as digits ("1.500", "2k", "3-daagse") or as words ("driedaagse"). */
export function numbersIn(q) {
  const out = new Set();
  const digits = String(q || '').replace(/(\d)[., \u00a0\u202f](\d{3})(?!\d)/g, '$1$2');
  for (const [, n, k] of digits.matchAll(/(\d+(?:[.,]\d+)?)(\s?k\b)?/gi)) {
    const v = Number(n.replace(',', '.'));
    out.add(k ? Math.round(v * 1000) : Math.floor(v));
  }
  for (const w of plain(q).trim().split(' ')) {
    if (NUMBER_OF.has(w)) out.add(NUMBER_OF.get(w));
    else for (const [word, n] of NUMBER_OF) if (word.length > 3 && w.startsWith(word)) out.add(n);
  }
  return out;
}

// The rules read a stay typed as weekdays ("Fr-So", "van donderdag tot zondag"). They need no names for it.
const NO_NAMES = { byKey: new Map(), entries: [] };
const stayIn = (q) => parseIntent(String(q || ''), { vocab: NO_NAMES }).budget?.days ?? null;
/** A stay the question holds in another way than as a figure: the length code reads, when the model says about the same (its nights). */
const readStay = (q, days) => { const n = days == null ? null : stayIn(q); return n != null && Math.abs(n - days) <= 1 ? n : null; };
const saysDays = (q, days, nums = numbersIn(q)) => nums.has(days) || SPAN.test(plain(q)) || (NIGHT.test(plain(q)) && nums.has(days - 1));

/*
 * A country is named by its name in one of the six languages or by its
 * adjective ("a Greek island"). The names come from Intl and are compared on
 * their first letters, which finds most adjectives too. Below are the ones it
 * does not find, folded, as the start of a word.
 */
const COUNTRY_STEMS = {
  AT: 'autri', BE: 'belg', CH: 'swiss schwyz', CY: 'zypr', CZ: 'czech tsjec tschec tchec chec cec', DE: 'german duits deutsch tedesc',
  DK: 'danish deens dan danois danes', EE: 'est', ES: 'spanish spaans espan spagn', FI: 'finnish fins', FO: 'faroe faeroe faro fero',
  FR: 'french frans franz franc', GB: 'uk vk british brits briti britan engl angl ingl ingh inglat scot schot ecos escoc scoz wales welsh galles great groot',
  GR: 'greek grieg greco greca grec', HU: 'ungar unger hongaar hungar ungher', IE: 'irish iers irisch irland irlan',
  IS: 'iceland ijsland island islan', IT: 'ital', LV: 'latv lets lett', LT: 'litou litau litu', ME: 'monten', MK: 'maced mazed',
  NL: 'dutch holland hollan oland neerl nederl niederl', NO: 'noors norweg norveg norue', PL: 'polish pools poln polac polon polsk', PT: 'portu',
  RO: 'roemeen rumen roum ruman', SE: 'swed zweed schwed sued suec sved', SI: 'sloven sloveen slowen eslov', SK: 'slova slowak eslova', TR: 'turk turc turq',
};
// Words of a country's name that say nothing on their own.
const GENERIC = new Set('north noord nord norte united verenigd vereinigtes royaume reino regno unido unito kingdom koninkrijk konigreich republic republiek republik republique republica repubblica pays paises paesi bajos bassi saint islands islas isole iles and herzegovina'.split(' '));
const ALIAS = { UK: 'GB', EL: 'GR' };
const LANGS = ['en', 'nl', 'de', 'fr', 'es', 'it'];
const regionNames = new Map();
function nameIn(cc, lang) {
  if (!regionNames.has(lang)) { try { regionNames.set(lang, new Intl.DisplayNames([lang], { type: 'region' })); } catch { regionNames.set(lang, null); } }
  try { return regionNames.get(lang)?.of(cc) || ''; } catch { return ''; }
}
const stemsOf = new Map();
function countryStems(cc) {
  if (!stemsOf.has(cc)) {
    const own = (COUNTRY_STEMS[cc] || '').split(' ').filter(Boolean);
    const names = LANGS.flatMap((l) => plain(nameIn(cc, l)).trim().split(' ')).filter((w) => w.length >= 4 && !GENERIC.has(w));
    stemsOf.set(cc, [...new Set([...own, ...names.map((w) => w.slice(0, w.length >= 7 ? 5 : 4))])]);
  }
  return stemsOf.get(cc);
}
// Words that start like a country and are not one: Porto (Portogallo), islands (Island is Iceland in German).
const NO_COUNTRY = new Set(['porto', 'islands']);
const saysCountry = (q, cc) => { const list = plain(q).trim().split(' ').filter((w) => !NO_COUNTRY.has(w)); return countryStems(cc).some((s) => list.some((w) => (s.length < 4 ? w === s || (s.length === 3 && w.startsWith(s) && w.length <= 8) : w.startsWith(s)))); };

/** A name as a name: letters, marks, figures and the few signs a place has. */
const NAME = /^[\p{L}\p{M}\d][\p{L}\p{M}\d .,'’()&/-]{0,59}$/u;
const list = (v) => (Array.isArray(v) ? v : []);
const uniq = (l) => [...new Set(l)];
const wholeIn = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);

/**
 * The fields that hold. null when the reading is no use: no object, or no act.
 * `dropped` names the fields the model filled with something the question does
 * not say; a reading with a dropped place is not trusted over the rules.
 * Safe to run on its own result (the server and the app both do).
 */
export function checkFields(raw, q, { last = false, lang = null } = {}) {
  if (!isObj(raw) || !ACTS.includes(raw.act)) return null;
  const text = plain(q);
  const nums = numbersIn(q);
  const dropped = list(raw.dropped).filter((k) => k in PROPS || k in OPTIONAL);
  const drop = (field) => { dropped.push(field); return null; };
  const keep = (field, from, max) => { const all = list(raw[field]); const ok = uniq(all.filter((x) => from.includes(x))).slice(0, max); if (ok.length < all.length) drop(field); return ok; };

  const places = [];
  for (const p of list(raw.places).slice(0, MAX.places)) {
    const said = typeof p?.said === 'string' ? p.said.trim() : '';
    const name = typeof p?.name === 'string' ? p.name.trim() : '';
    const words1 = plain(said);
    if (!NAME.test(said) || !NAME.test(name) || !ROLES.includes(p.role) || !words1.trim() || !text.includes(words1)) { drop('places'); continue; }
    if (!places.some((x) => plain(x.name) === plain(name))) places.push({ said, name, role: p.role });
  }
  const countries = [];
  for (const c of list(raw.countries).slice(0, MAX.countries)) {
    const cc = ALIAS[String(c).toUpperCase()] || String(c).toUpperCase();
    const real = /^[A-Z]{2}$/.test(cc) && nameIn(cc, 'en') && nameIn(cc, 'en') !== cc;
    if (!real || !saysCountry(q, cc)) drop('countries');
    else if (!countries.includes(cc)) countries.push(cc);
  }
  const some = (field, ok, value) => (raw[field] == null ? null : ok ? value : drop(field));
  const typed = wholeIn(raw.days, 1, 60);
  const holds = typed != null && (saysDays(q, typed, nums) || typed === 1);
  const days = holds ? typed : readStay(q, typed);
  const money = wholeIn(raw.money, 1, 100000);
  const harmful = raw.act === 'harmful' || raw.refuse === 'harmful';
  const months = uniq(list(raw.months).filter((m) => wholeIn(m, 1, 12)));
  if (months.length < list(raw.months).length) drop('months');
  return {
    act: raw.act,
    also: keep('also', ACTS, MAX.also).filter((a) => a !== raw.act && a !== 'unknown'),
    places,
    // Whether a region stands in the question is asked where the vocabulary is (areaOf).
    areas: uniq(list(raw.areas).filter((a) => typeof a === 'string' && NAME.test(a.trim())).map((a) => a.trim())).slice(0, MAX.areas),
    countries,
    months: months.length === 12 ? [] : months,
    days: some('days', days != null, days),
    adults: some('adults', wholeIn(raw.adults, 1, 20) != null, raw.adults),
    children: some('children', wholeIn(raw.children, 0, 12) != null, raw.children),
    money: some('money', money != null && nums.has(money), money),
    per: PER.includes(raw.per) ? raw.per : null,
    wants: keep('wants', WANTS, MAX.wants),
    avoid: keep('avoid', AVOID, MAX.avoid),
    transport: some('transport', TRANSPORT.includes(raw.transport), raw.transport),
    outdoor: some('outdoor', OUTDOOR.includes(raw.outdoor), raw.outdoor),
    // "There" without a last answer points at nothing.
    back: raw.back === true && !!last,
    sure: SURE.includes(raw.sure) ? raw.sure : 'low',
    refuse: some('refuse', REFUSE.includes(raw.refuse), raw.refuse),
    talk: harmful ? null : some('talk', TALK.includes(raw.talk), raw.talk),
    reply: harmful || typeof raw.reply !== 'string' ? null : some('reply', raw.reply.length <= REPLY_MAX && checkReply(raw.reply, { kind: raw.talk, lang }).ok, raw.reply.trim()),
    dropped: uniq(dropped),
  };
}

// ---- From a name to something Viantra knows -------------------------------------

const keyOf = (name) => words(name).join(' ');
const entriesOf = (name, vocab) => vocab?.byKey?.get(keyOf(name)) || (/,/.test(name) ? vocab?.byKey?.get(keyOf(name.split(',')[0])) : null) || [];
const heaviest = (entries) => [...entries].sort((a, b) => (b.weight || 0) - (a.weight || 0))[0] || null;

/** What the vocabulary has under the usual name, else under the words as typed. */
function knownAs(place, vocab) {
  for (const name of [place.name, place.said]) {
    const found = entriesOf(name, vocab).filter((e) => ['place', 'area', 'country'].includes(e.kind));
    if (found.length) return found;
  }
  return [];
}

/** The names only the gazetteer can place, each to be loaded (loadTownsFor) before a reading is made. */
export function namesToLookUp(fields, { vocab }) {
  return uniq((fields?.places || []).filter((p) => p.role !== 'origin' && !knownAs(p, vocab).length).flatMap((p) => (plain(p.name) === plain(p.said) ? [p.name] : [p.name, p.said])));
}

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const outsideOf = (name, shown, rows) => {
  const raw = { places: [], compare: [], facets: {}, unknown: words(name) };
  if (!placeCandidate(`to ${name}`, raw)?.sure) return null;
  const s = askScope(`to ${name}`, raw, { rows });
  return s.kind === 'outside' ? { ...s, place: shown } : null;
};
const SAME_KM = 30;

/** A name the vocabulary does not hold: the covered place it is, or the proof that Viantra has none. Rules of scope.js, asked of one name. */
function judgeName(place, { rows, gaz, q = '' }) {
  const shown = capital(place.said);
  // "Saxon Switzerland" is Germany: the town that stands for it.
  const region = askScope(place.said, { places: [], compare: [], facets: {}, unknown: words(place.said) }, { rows });
  if (region.region && region.is) return { id: region.is.id };
  for (const name of uniq([place.name, place.said])) {
    const outside = outsideOf(name, shown, rows);
    if (outside) return { scope: outside };
  }
  const town = townNamed(gaz?.towns, place.name) || townNamed(gaz?.towns, place.said);
  const same = town && (rows || []).find((p) => p.iso2 === town.cc && town.folds.includes(words(p.city).join(' ')) && kmBetween(p, town) < SAME_KM);
  if (same) return { id: same.id };
  if (coveredName(rows, place.name, { areas: gaz?.areas || null, towns: gaz?.towns || null, text: place.name })) return { covered: true };
  if (town) return { scope: { kind: 'lacking', place: shown, cc: town.cc, nearest: nearestCovered(town, rows) } };
  // A hamlet no source has ("Karytaina") is declined the way the rules decline one, by a covered place whose own
  // text names it. Without such a place nothing is proven: the list stays, and says which word it could not use.
  if (q.includes(place.said) && /^\p{Lu}/u.test(place.said)) {
    const s = askScope(`to ${shown}`, { places: [], compare: [], facets: {}, unknown: words(shown) }, { rows });
    if (s.kind === 'lacking' && s.nearest.length) return { scope: { ...s, place: shown } };
  }
  return {};
}

/** Where a name that is both a town and a region ("Crete") is meant as the region. */
const WIDE = new Set(['find', 'plan', 'outdoor']);

function lookUp(place, act, ctx) {
  const found = knownAs(place, ctx.vocab);
  const of = (kind) => heaviest(found.filter((e) => e.kind === kind))?.value;
  if (of('area') && (WIDE.has(act) || !of('place'))) return { area: of('area') };
  if (of('place')) return { id: of('place') };
  if (of('country')) return { country: of('country') };
  return judgeName(place, ctx);
}

/** A region the model names in English, when one of its names in the vocabulary stands in the question. */
function areaOf(name, q, vocab) {
  const entry = entriesOf(name, vocab).find((e) => e.kind === 'area');
  if (!entry) return null;
  const list1 = plain(q).trim().split(' ');
  const said = (entry.keys || []).some((k) => plain(q).includes(plain(k)) || k.split(' ').some((w) => w.length >= 5 && !GENERIC.has(w) && list1.some((x) => x.startsWith(w.slice(0, 5)))));
  return said ? entry.value : null;
}

// ---- One flat form for both readings ---------------------------------------------

/** Months in the order they pass, so a winter is December, January, February. */
export function inOrder(months) {
  const all = new Set(months);
  const first = months.filter((m) => !all.has(((m + 10) % 12) + 1)).sort((a, b) => a - b)[0] ?? Math.min(...months);
  return [...all].sort((a, b) => ((a - first + 12) % 12) - ((b - first + 12) % 12));
}

const SIZES = new Set(['village', 'city']);
const NEARBY = { beach: 'beach', lake: 'lake', hiking: 'trail' };
const VIBE_OF_NEARBY = { beach: 'beach', lake: 'lake', trail: 'hiking' };
const KIND_VIBE = { trails: 'hiking', beaches: 'beach', lakes: 'lake', mountains: 'mountain', cycling: 'adventure' };
const PER_DAY_BELOW = 300; // "under 90 euro" is a day, "800 euro" is the trip: the same line intent.js draws

/** Asked of one place: when that is the place Viantra lacks, another name in the question is only beside it. */
const OF_ONE = new Set(['about', 'when', 'days', 'cost', 'reach', 'around', 'practical']);

function slotsOfFields(f, ctx) {
  const { vocab, rows, ref, lang, q } = ctx;
  const out = { act: f.act, ids: [], origin: null, area: null, country: null, scope: null, bound: false, around: false, doubt: f.dropped.includes('places'), lacking: [] };
  for (const p of f.places) {
    const hit = lookUp(p, f.act, ctx);
    if (p.role === 'origin') { out.origin = hit.id || null; continue; }
    if (hit.id) { if (!out.ids.length) out.around = p.role === 'near'; if (!out.ids.includes(hit.id)) out.ids.push(hit.id); }
    else if (hit.area) out.area ||= hit.area;
    else if (hit.country) out.country ||= hit.country;
    else if (hit.scope) { out.scope ||= hit.scope; out.lacking.push(p); }
    else if (!hit.covered) { out.doubt = true; out.lacking.push(p); }
  }
  for (const a of f.areas) out.area ||= areaOf(a, q, vocab);
  // A region that carries another country's name does not name that country.
  const borrowed = borrowedRegion(q, null, rows);
  const covered = f.countries.filter((cc) => !(borrowed && cc === 'CH') && vocab?.entries?.some((e) => e.kind === 'country' && e.value === cc));
  if (!out.ids.length && !out.area) {
    out.country ||= covered[0] || null;
    if (!out.country && !out.scope && f.countries.length) out.scope = outsideOf(nameIn(f.countries[0], 'en'), nameIn(f.countries[0], lang), rows);
  }
  // One covered place answers a question that also names another.
  // But not when the lacking one is what it asks about ("What is Hallein like, rather sleep there than in Salzburg?"),
  // and "Rattenberg in Austria" only says where the town is.
  const lacks = out.scope?.kind === 'lacking';
  const [main] = f.places.filter((p) => p.role !== 'origin');
  if (lacks && OF_ONE.has(f.act) && main?.role === 'subject' && out.lacking[0] === main && out.scope.place === capital(main.said)) Object.assign(out, { ids: [], area: null, country: null });
  if (out.ids.length || out.area || (out.country && !(lacks && (!out.scope.cc || out.scope.cc === out.country)))) out.scope = null;
  if (out.scope) out.country = null;
  if (f.back && ref?.id && !out.ids.length && !out.area && !out.country && !out.scope) { out.ids = [ref.id]; out.bound = true; }
  const wants = f.wants.filter((w) => !f.avoid.includes(w));
  const total = f.money != null && (f.per === 'trip' || (f.per == null && f.money >= PER_DAY_BELOW));
  return {
    ...out,
    months: f.months.length ? inOrder(f.months) : [], days: f.days, adults: f.adults, children: f.children,
    perDay: f.money != null && !total ? f.money : null, total: total ? f.money : null,
    vibes: wants.filter((w) => !['quiet', 'warm', 'cheap'].includes(w)),
    quiet: wants.includes('quiet') || f.avoid.includes('crowds'), warm: wants.includes('warm'), cheap: wants.includes('cheap'),
    // "Do I need a car there?" asks about a car; only a search asks for places without one.
    nocar: f.transport === 'nocar', mode: f.transport && f.transport !== 'nocar' ? f.transport : null,
    kind: f.act === 'outdoor' || f.act === 'find' ? f.outdoor : null,
  };
}

const ACT_OF_SHAPE = { versus: 'compare', when: 'when', cost: 'cost', plan: 'plan', budget: 'find', find: 'find', style: 'style', about: 'about', kind: 'outdoor' };

function slotsOfRules(read) {
  const it = read.intent || {};
  const f = it.facets || {};
  const b = it.budget || {};
  const near = f.near || read.kind?.near || null;
  const vibes = uniq([f.vibe, ...(f.nb || []).map((n) => VIBE_OF_NEARBY[n]), read.size].filter((v) => v && v !== 'quiet'));
  return {
    act: read.shape === 'trip' ? (it.type === 'plan' ? 'plan' : 'days') : ACT_OF_SHAPE[read.shape] || 'unknown',
    ids: it.compare?.length > 1 ? it.compare : it.places?.length ? it.places : near ? [near] : [],
    origin: b.origin || null, area: f.area || null, country: f.country || read.kind?.state?.cc?.[0] || null,
    months: f.month ? [f.month] : it.monthRange || (read.kind?.state?.m ? [read.kind.state.m] : []),
    days: b.days ?? null, adults: b.adults ?? null, children: b.children ?? null,
    perDay: b.perDay ?? f.budget ?? null, total: b.total ?? null, vibes,
    quiet: !!f.quiet || f.vibe === 'quiet', warm: !!f.warm, cheap: f.sort === 'cost', nocar: !!f.nocar, mode: b.mode || null,
    kind: read.kind?.kind || null, bound: !!it.followOf, around: !!it.around, scope: read.scope?.kind === 'answer' ? null : read.scope || null, doubt: false,
  };
}

// ---- The face of an answer --------------------------------------------------------

const SIDE_BY_SIDE = new Set(['compare', 'when', 'cost', 'about']);

/** Which shape of answer the slots ask for: view.js's shapes, with the intent type rank.js reads. */
function faceOf(s) {
  const n = s.ids.length;
  if (s.kind && (s.act === 'outdoor' || s.act === 'find')) return { type: 'find', shape: 'kind' };
  if (n > 1 && SIDE_BY_SIDE.has(s.act)) return { type: 'compare', shape: 'versus' };
  if (!n && s.act === 'style') return { type: 'find', shape: 'style' };
  if (s.act === 'days' || s.act === 'plan') {
    // A short stay in one place is that place day by day; more is a route.
    const stay = n === 1 && !s.total && (s.act === 'days' || (s.days || 3) <= 4);
    return { type: 'plan', shape: stay ? 'trip' : 'plan' };
  }
  // "Turin, Friday to Sunday" is a stay, whatever the model calls it.
  if (n === 1 && s.act === 'about' && s.days > 1 && !s.total) return { type: 'plan', shape: s.days <= 4 ? 'trip' : 'plan' };
  if (n && s.act === 'when') return s.months.length ? { type: 'about', shape: 'about' } : { type: 'when', shape: 'when' };
  if (n && s.act === 'cost') return { type: 'about', shape: 'cost' };
  if (n && ['about', 'around', 'reach', 'compare'].includes(s.act)) return { type: 'about', shape: 'about' };
  if (s.total) return { type: 'budget', shape: 'budget' };
  if (n && (s.act === 'practical' || s.vibes.length || s.perDay || s.quiet || s.nocar || s.warm)) return { type: 'near', shape: 'find' };
  return n ? { type: 'about', shape: 'about' } : { type: 'find', shape: 'find' };
}

const ONE_PLACE = new Set(['trip', 'when', 'cost', 'about', 'versus']);
const NOTHING = ['ids', 'area', 'country', 'months', 'days', 'perDay', 'total', 'vibes', 'quiet', 'warm', 'cheap', 'nocar', 'kind', 'scope'];
const empty = (v) => v == null || v === false || (Array.isArray(v) && !v.length);
const saysNothing = (s) => s.act !== 'style' && NOTHING.every((k) => empty(s[k]));

/** A reading in readQuestion's form, made of slots. */
function readOf(s, rules, fields, ctx) {
  const { lang, now = new Date() } = ctx;
  const q = rules.q || ctx.q;
  if (s.scope) {
    return { q, intent: rules.intent, kind: null, size: null, shape: s.scope.kind, scope: s.scope, lookUp: null, outside: s.scope.kind === 'outside' ? s.scope.place : null, place: null, about: false };
  }
  // The outdoor lists know countries and places, no regions: there the towns answer, by their mood.
  const slots = s.kind && s.area ? { ...s, kind: null, act: 'find', vibes: uniq([KIND_VIBE[s.kind], ...s.vibes]) } : s;
  const { type, shape } = faceOf(slots);
  const { ids, months, vibes } = slots;
  const one = ONE_PLACE.has(shape);
  const facets = {};
  const put = (k, v) => { if (!empty(v)) facets[k] = v; };
  if (!one && shape !== 'kind') {
    const mood = vibes.find((v) => !SIZES.has(v)) || vibes[0] || (slots.quiet ? 'quiet' : null);
    put('vibe', mood);
    put('nb', vibes.filter((v) => v !== mood && NEARBY[v]).map((v) => NEARBY[v]));
    put('budget', slots.perDay);
    put('warm', slots.warm);
    if (slots.cheap) facets.sort = 'cost';
  }
  if (shape !== 'versus') { put('quiet', slots.quiet); put('nocar', slots.nocar && !one); }
  if (!one) {
    if (ids.length) facets.near = ids[0]; else if (slots.area) facets.area = slots.area; else put('country', slots.country);
  }
  if (months.length === 1) [facets.month] = months;
  const budget = {};
  for (const k of ['days', 'adults', 'children', 'perDay', 'total', 'mode', 'origin']) if (slots[k] != null) budget[k] = slots[k];
  // Words neither reading could use stay said ("can't search for X yet"); the places' own words are used.
  const used = new Set((fields?.places || []).filter((p) => !s.lacking?.includes(p)).flatMap((p) => plain(p.said).trim().split(' ')));
  const intent = {
    type, facets, monthRange: months.length > 1 ? months : null, budget,
    places: shape === 'versus' || shape === 'kind' || type === 'near' ? [] : [...ids],
    compare: shape === 'versus' ? [...ids] : [],
    unknown: one || shape === 'style' ? [] : (rules.intent?.unknown || []).filter((w) => !used.has(plain(w).trim())),
    fragment: rules.intent?.fragment ?? '', text: rules.intent?.text ?? q,
    ...(slots.bound && ids.length ? { followOf: ids[0] } : {}),
    // "Day trips from Florence" are not about Florence.
    around: !!slots.around && facets.near != null,
  };
  const size = one || shape === 'kind' ? null : vibes.find((v) => SIZES.has(v)) || null;
  const base = { q, intent, size, scope: null, lookUp: null, outside: null, about: !!slots.bound };
  if (shape === 'kind') {
    // The options (easy, by the sea, sandy) are words of the question, read by the kind's own rules.
    const keep = rules.kind?.kind === slots.kind ? rules.kind : { kind: slots.kind, state: emptyState(slots.kind), near: null };
    const kind = readKind(q, { lang, facets, monthRange: intent.monthRange, today: now, keep });
    return { ...base, kind, shape: 'kind', place: placeOf(intent) };
  }
  // Without a place the wording still decides between a list and a country's own figure.
  const face = shape === 'find' && !ids.length ? shapeOf(q, intent) : shape;
  return { ...base, kind: null, shape: face, place: placeOf(intent) };
}

// ---- The rules that always hold ----------------------------------------------------

// Talk (talk.js) neither: a bad day is told to Ask, so it goes to no other company, and its line is ready.
const DECLINED = new Set(['refuse', 'offtopic', 'talk']);
const TRAVEL = new RegExp(` (?:${TRAVEL_WORDS}) `);

/** The model may add a refusal only where the rules saw no covered place, no outdoor kind and no travel word. */
export function mayDecline(rules, q) {
  const s = slotsOfRules(rules);
  if (s.ids.length || s.area || s.country || s.kind || s.vibes.length || s.nocar || s.scope) return false;
  return !TRAVEL.test(plain(q));
}

/** What ends the matter before any field is read: { read }, or null to go on. */
function settled(rules, fields, ctx) {
  // The rules' own refusals stand, and a question that narrows the last search has its words there.
  if (!fields || DECLINED.has(rules.scope?.kind) || ctx.base?.length) return rules;
  const no = REFUSE.includes(fields.act) ? fields.act : fields.refuse;
  if (!no) return null;
  if (!mayDecline(rules, ctx.q)) return rules;
  const scope = no === 'harmful' ? { kind: 'refuse', reason: 'read' } : { kind: 'offtopic' };
  return readOf({ scope }, rules, fields, ctx);
}

/**
 * The rules decline a place Viantra lacks, the model names that same place, and
 * nothing here places it either. Then the country beside it ("Zheravna,
 * Bulgaria") or a second town ("rather than in Salzburg") is no answer to what
 * was asked: the rules' decline stands, with its nearest places.
 */
function standsDeclined(rules, s) {
  const { kind, place } = rules.scope || {};
  if ((kind !== 'lacking' && kind !== 'outside') || !place) return false;
  const name = plain(place).trim();
  return s.lacking.some((p) => [p.said, p.name].some((x) => { const w = plain(x).trim(); return w === name || ` ${w} `.includes(` ${name} `) || ` ${name} `.includes(` ${w} `); }));
}

/** The page the traveller stands on is the last place; its country or region is what the rules put in. */
const onPage = (ctx) => (ctx.on?.kind === 'place' ? { ...ctx, ref: { id: ctx.on.id, city: ctx.on.name } } : ctx.on ? { ...ctx, ref: null } : ctx);

/** An amount for the whole trip, no place and no word for a plan: what fits it. A route of days would drop the amount. */
const spend = (s, rules) => (s.act === 'plan' && s.total && !s.ids.length && rules.intent?.type !== 'plan' ? { ...s, act: 'find' } : s);

/** The question read from the fields. The rules' reading when the fields hold nothing. */
export function readFields(rules, fields, context) {
  const ctx = onPage(context);
  const done = settled(rules, fields, ctx);
  if (done) return done;
  const s = slotsOfFields(fields, ctx);
  if (standsDeclined(rules, s)) return rules;
  const r = slotsOfRules(rules);
  if (ctx.on && !s.ids.length && !s.area && !s.country && !s.scope) Object.assign(s, { ids: r.ids, area: r.area, country: r.country });
  // A name no source knows, and nothing else to stand on: the rules may have read it (a peak, a hamlet).
  if (saysNothing(s) || (s.doubt && !s.ids.length && !s.area && !s.country && !s.scope)) return rules;
  return readOf(spend(s, rules), rules, fields, ctx);
}

/**
 * Who is followed when both readings hold a field and they differ. When they
 * agree there is nothing to choose, and when only one has a field, it is taken.
 */
export const MERGE = {
  act: ['fields', 'what is asked is a matter of wording, and new wordings are what the rules miss'],
  ids: ['fields', 'the model said which words are the name and the catalogue has it; the rules also match ordinary words'],
  origin: ['fields', 'who starts where is grammar, not a word list'],
  area: ['rules', 'a closed list of names, matched whole'],
  country: ['rules', 'a closed list of names, matched whole'],
  months: ['rules', 'a month or season is a word on a list, and "next month" is counted by code'],
  days: ['rules', 'a figure beside the word for a day, read by code'],
  adults: ['rules', 'a figure beside the word for a person'],
  children: ['rules', 'a figure beside the word for a child'],
  perDay: ['rules', 'an amount and its span, read by code'],
  total: ['rules', 'an amount and its span, read by code'],
  vibes: ['fields', 'the rules hold one mood and take the first word that has one'],
  mode: ['rules', 'a closed list of words'],
  kind: ['rules', 'the kind and its options come from one word list, shared with the filters'],
};
const FLAGS = ['quiet', 'warm', 'cheap', 'nocar'];
const same = (a, b) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x) => b.includes(x)) : (a ?? null) === (b ?? null));

/** The two readings as one set of slots, field by field. */
function mergeSlots(r, f, fields) {
  const out = { ...r, bound: r.bound || f.bound, lacking: f.lacking };
  for (const [k, [who]] of Object.entries(MERGE)) {
    const a = r[k]; const b = f[k];
    if (k === 'act') { out.act = b === 'unknown' || (fields.sure === 'low' && a !== 'unknown') ? a : b; continue; }
    if (empty(b)) out[k] = a;
    else if (empty(a)) out[k] = b;
    else if (same(a, b)) out[k] = a;
    // A name the model gave and no source could place: its other places are no whole answer.
    else out[k] = who === 'fields' && !(k === 'ids' && f.doubt) ? b : a;
  }
  for (const k of FLAGS) out[k] = r[k] || f[k];
  if (f.ids.length && same(out.ids, f.ids)) out.around = f.around;
  // "No beach": what the traveller does not want is not a mood the rules may keep.
  out.vibes = out.vibes.filter((v) => !fields.avoid.includes(v));
  // An amount is one thing: a day's from one reading and a trip's from the other would be two.
  if (r.perDay || r.total) { out.perDay = r.perDay; out.total = r.total; }
  // A place, a region and a country are three answers to one question: where.
  if (f.ids.length && !same(r.ids, out.ids)) { out.area = f.area; out.country = f.country; }
  if (out.ids.length && !out.kind) { out.area = null; out.country = null; }
  if (out.act !== 'outdoor' && out.act !== 'find') out.kind = null;
  // A place Viantra lacks: a covered place wins, then the rules' own word for it, then the gazetteer's proof.
  out.scope = out.ids.length || f.area || f.country ? null : r.scope || (r.area || r.country ? null : f.scope);
  return out;
}

const face = (s) => { const x = s.scope ? { shape: s.scope.kind } : faceOf(s); return `${x.shape}|${x.shape === 'about' || x.shape === 'when' ? x.type : ''}`; };
const SHOWN = ['ids', 'area', 'country', 'months', 'days', 'perDay', 'total', 'vibes', 'quiet', 'warm', 'nocar', 'kind'];
const alike = (a, b) => face(a) === face(b) && SHOWN.every((k) => same(empty(a[k]) ? null : a[k], empty(b[k]) ? null : b[k]));

/** Both readings, field by field (MERGE). The rules' own reading when the fields change nothing. */
export function mergeReadings(rules, fields, context) {
  const ctx = onPage(context);
  const done = settled(rules, fields, ctx);
  if (done) return done;
  const f = slotsOfFields(fields, ctx);
  if (saysNothing(f) || standsDeclined(rules, f)) return rules;
  const r = slotsOfRules(rules);
  const s = spend(mergeSlots(r, f, fields), rules);
  return alike(s, r) || (s.scope && s.scope === r.scope) ? rules : readOf(s, rules, fields, ctx);
}

/** The intent alone, in parseIntent's form. */
export function fieldsToIntent(fields, ctx) {
  const intent = { type: 'find', facets: {}, monthRange: null, budget: {}, places: [], compare: [], unknown: [], fragment: '', text: ctx.q || '' };
  return readFields({ q: ctx.q, intent, kind: null, size: null, shape: null, scope: null, lookUp: null, outside: null, place: null, about: false }, fields, ctx).intent;
}

/** Whether two readings lead to the same answer: what `shadow` counts. */
export const sameReading = (a, b) => a === b || alike(slotsOfRules(a), slotsOfRules(b));

// ---- When are the rules unsure? --------------------------------------------------------

/** The shapes that answer what is asked, by asksOf's names (intent.js). The way there has no shape of its own. */
const ANSWERS = { when: ['when', 'trip'], cost: ['cost', 'budget', 'trip'], stay: ['trip', 'plan'], todo: ['trip', 'about', 'plan'], compare: ['versus'] };
// The small words of a question, beside the vocabulary's own stop words.
const SMALL = new Set((`${Object.values(STOP).join(' ')} is are was be do does did can could should would will how much many there here it its that this these those my your our his her their about any have has had need get if so as by from up out
 is zijn was ben kan kun kunnen moet moeten zou hoe veel hoeveel er daar hier dat dit deze die mijn je jij u ons onze over heb hebt heeft nodig als dan om te doen gaan wat waar welke wie niet geen aan bij uit
 ist sind war bin kann konnen muss soll sollte wie viel viele es dort hier dass dies diese dieser mein mir mich uns unser uber habe hat haben brauche wenn als um zu tun gehen was wo welche wer nicht kein keine bei aus man gibt sich
 est sont etait peut peux pouvons faut dois comment combien il elle y ici ce cet cette ces mon ma mes notre nos sur ai as a avez besoin si que qu qui quoi ou quel quelle quels quelles ne pas d l s j c n on se sa son
 es son esta estan era puedo puede podemos debo como cuanto cuantos cuanta hay alli aqui esto este esta estos mi mis nuestro sobre tengo tiene necesito si que quien donde cual cuales no al se su lo le me
 e sono era posso puo possiamo devo come quanto quanti quanta c ci li qui questo questa questi mio mia nostro su ho ha abbiamo serve se che chi dove quale quali non al si lo mi l d un'
 want like know tell go going visit use take which best way too without only then doing
 wil willen weten gebruiken nemen bezoeken beste brengen zonder alleen graag
 mochte wollen will wissen nehmen besuchen besten ohne nur gern unternehmen
 veux voudrais savoir faire aller visiter utiliser prendre meilleur voir sans fait puis vaut trop
 quiero quisiera saber hacer hace ir visitar usar tomar mejor ver sin
 voglio vorrei sapere fare andare visitare usare prendere posso conviene senza cosa
`).split(/\s+/).filter(Boolean));
const bare = (q) => plain(q).trim().split(' ').filter(Boolean);

/**
 * Why a reading by the rules is worth a second look, [] when it is not:
 *   words      a word is left that nothing could use
 *   name       a name no source could place
 *   shape      nothing to answer with
 *   two        two things are asked
 *   cue        it asks when, how much, how many days or which of two, and the answer shows something else
 *   language   none of the six languages
 *   follow-up  it goes on from an answer, and bound to nothing
 * A refusal is never unsure: such a question is not sent anywhere.
 */
export function whyUnsure(read, { q = read?.q || '', lang = 'en', ref = null, base = [] } = {}) {
  if (!read || DECLINED.has(read.scope?.kind) || read.scope?.kind === 'outside') return [];
  const why = [];
  if (read.lookUp || read.scope?.kind === 'mean' || (read.scope?.kind === 'lacking' && !read.scope.cc)) why.push('name');
  if (!read.scope) {
    const left = (read.intent?.unknown || []).map((w) => plain(w).trim()).filter((w) => w.length > 2 && !/^\d+$/.test(w) && !w.split(' ').every((x) => SMALL.has(x)) && !isReadWord(w));
    if (left.length) why.push('words');
    if (!read.shape) why.push('shape');
    const asks = asksOf(q);
    const first = asks.compare ? 'compare' : asks.first;
    // A price beside the months is one answer (answerView.js); the way there beside anything is two.
    if (asks.list.length + asks.compare > 1 && (asks.compare || asks.list.includes('go'))) why.push('two');
    else if (ANSWERS[first] && !ANSWERS[first].includes(read.shape)) why.push('cue');
    const goesOn = !!ref && (pointsBack(q) || refines(q, lang) != null);
    if (goesOn && !read.about && !base?.length && !read.place) why.push('follow-up');
  }
  const all = bare(q);
  if (all.length >= 4 && !all.some((w) => SMALL.has(w))) why.push('language');
  return why;
}
export const unsure = (read, turn) => whyUnsure(read, turn).length > 0;

// ---- Asking the server -------------------------------------------------------------------

/** The fields for a question, or null: off, over a cap, too slow or not readable. The caller keeps the rules' reading. */
export async function loadFields({ q, lang, ref = null }, { signal, fetchImpl = fetch } = {}) {
  try {
    const res = await fetchImpl('/api/ask/read', {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal,
      // The last place by its name. No id, no account, no trip.
      body: JSON.stringify({ q: String(q).slice(0, 200), lang, ...(ref?.city ? { prev: ref.city } : {}) }),
    });
    const body = res.ok ? await res.json() : null;
    return body?.ok ? checkFields(body.fields, q, { last: !!ref?.city }) : null;
  } catch { return null; }
}

/*
 * What a line is when it is no question about a trip (ROADMAP E1, E7): a joke,
 * hello, a sum, a bad day, half a sentence, or a question about Viantra itself.
 * The answers are in browse/ask/talkView.js, the words that are looked for in
 * talkWords.js.
 *
 *   talkOf(text, raw, { lang, rows, follows }) -> { kind, topic, wish } or null
 *     raw    parseIntent's intent for the same line
 *     follows  true when it may go on from an answer ("and there?")
 *     kind   distress | rules | app | rude | smalltalk | joke | knowledge |
 *            personal | absurd | fragment
 *     topic  what the answer hangs on ("birthday", "recipe", "delete")
 *     wish   the real part of an absurd wish: { vibe } or { place }, else null
 *   wishes(p, raw)   whether somebody asks for a trip in it
 *   mayLookUp(text)  whether a line nothing could read may be searched by meaning
 *
 * A real travel question is never talk. That is the first rule here, and it
 * costs some jokes: with a place, a filter or a travel word beside a wish the
 * line goes to the normal answer, whatever else stands in it ("my ex got the
 * cat, I want the sea in June"). When in doubt: null. Nothing is guessed from
 * an unknown word.
 *
 * A harmful question is not talk either: scope.js refuses it, and it is asked
 * here first. The one exception is somebody who wants to hurt themselves. They
 * get the line with the help, not "Viantra can't help with that".
 *
 * Pure, and only reads: the rules of scope.js decide what is refused.
 */
import { isOfftopic, plain, refusalFor } from './scope.js';
import { TRAVEL_WORDS } from './scopeWords.js';
import {
  ABSURD, APP_NAMED, APP_TOPICS, DISTRESS, FILLER, FIRST_PERSON, HALF, JOKE, KNOWLEDGE, LAUGH, LOW, MORE_TRAVEL,
  NOT_DISTRESS, PERSONAL, REAL_AFTER_ALL, RUDE, RULES, SMALL, TRAVEL_EMOJI, WISH,
} from './talkWords.js';

export const TALK_KINDS = ['joke', 'absurd', 'smalltalk', 'knowledge', 'personal', 'distress', 'rude', 'rules', 'fragment', 'app'];

// Six languages in one expression are long, so each is built the first time it is asked.
const built = new Map();
function has(src, p) {
  if (!built.has(src)) built.set(src, new RegExp(` (?:${src}) `));
  return built.get(src).test(p);
}
/** The first topic of a list that stands in the line. */
const topicIn = (list, p, ok = () => true) => list.find((row) => has(row[1], p) && ok(row))?.[0] || null;

const filled = (v) => (Array.isArray(v) ? v.length > 0 : !!v);

/** Towns named like a small word ("alle", "auch", "Mitte"), which the reader takes for the town. */
const SMALL_TOWNS = new Set(['gem:alle', 'gem:auch', 'gem:eu', 'gem:mitte']);

/** What the reader understood of it that belongs to a trip. A lone number, a month or a price does not count: "I turn 40" and the French "mars" gave those too. */
function readIn(raw) {
  const f = raw?.facets || {};
  const named = [...(raw?.places || []), ...(raw?.compare || []), f.near].filter((id) => id && !SMALL_TOWNS.has(id));
  const place = !!(named.length || f.country || f.area);
  const filter = !!(filled(f.vibe) || filled(f.nb) || f.quiet || f.nocar || f.warm);
  const b = raw?.budget || {};
  const signs = [b.days, b.total || f.budget, f.month || raw?.monthRange, b.origin].filter(Boolean).length;
  return { place, filter, plan: signs > 0, signs, versus: raw?.compare?.length > 1 };
}

/** Whether somebody asks for a trip here, whatever else they say. */
export function wishes(p, raw, read = readIn(raw)) {
  const travel = has(TRAVEL_WORDS, p) || has(MORE_TRAVEL, p);
  // "A week before 31 March with 700 euro" is a trip without the word.
  if (read.signs > 1) return true;
  if (!read.place && !read.filter && !travel) return false;
  if (read.place && (read.filter || read.plan || travel)) return true;
  return read.plan ? (travel || read.filter) : has(WISH, p);
}

/**
 * Whether an unread line may be looked up by meaning at all. That search always
 * finds a nearest place, also for a football score, so a line without one word
 * of travelling and without a wish gets no places (useAnswer.js, answerView.js).
 */
export const mayLookUp = (text) => { const p = plain(text); return has(TRAVEL_WORDS, p) || has(MORE_TRAVEL, p) || has(WISH, p); };

// ---- half a sentence ----------------------------------------------------------

const ROWS = ['qwertyuiop', 'qwertzuiop', 'azertyuiop', 'asdfghjkl', 'qsdfghjklm', 'zxcvbnm', 'yxcvbnm', 'wxcvbn'];
const RUNS = new Set(ROWS.flatMap((r) => [r, [...r].reverse().join('')]).flatMap((r) => Array.from({ length: r.length - 3 }, (_, i) => r.slice(i, i + 4))));

/** A hand on the keyboard: a run of four neighbours, the same two or three keys over and over, or a word without a vowel. */
function mashed(w) {
  if (w.length < 4) return false;
  for (let i = 0; i + 4 <= w.length; i++) if (RUNS.has(w.slice(i, i + 4))) return true;
  if (/^(.{2,4}?)\1{1,}.?.?$/.test(w) && !/[aeiouy]/.test(w)) return true;
  if (/^(.)\1{3,}$/.test(w)) return true;
  const vowels = (w.match(/[aeiouy]/g) || []).length;
  // "Hrvatska" and "schrijfst" have few vowels and are words; five letters of the middle row are not.
  const home = (w.match(/[asdfghjkl]/g) || []).length;
  return (vowels === 0 && w.length >= 5) || (w.length >= 6 && home / w.length >= 0.75 && /[bcdfghjklmnpqrstvwxz]{4}/.test(w));
}

function fragmentOf(text, p) {
  const list = p.trim().split(' ').filter(Boolean);
  if (!list.length) return TRAVEL_EMOJI.test(text) ? null : /\p{Extended_Pictographic}/u.test(text) ? 'emoji' : 'empty';
  if (/^\d+$/.test(list.join(''))) return list.join('').length < 9 ? 'half' : 'empty';
  if (list.length <= 3 && list.every(mashed)) return 'keys';
  // "?" after a real word is a question ("snow?"), and "When should I go there?" asks about the last place.
  if (list.length <= (/\?/.test(text) ? 3 : 7) && list.every((w) => HALF.has(w))) return 'half';
  return null;
}

/** The small words a sentence cannot end on: a joining word, a preposition, an article. */
const JOINS = new Set(('and or but because if when with for from to of the a an my at '
  + 'en of maar omdat als dat met voor van naar bij de het een mijn '
  + 'und oder aber weil wenn dass mit fur von nach zu der die das den dem ein eine einen mein meine '
  + 'et ou mais donc parce que si avec pour de du des dans le la les un une mon ma '
  + 'y o pero porque cuando con para por del al el los las una mi '
  + 'e ma perche se che per di da nel della il lo gli uno mio mia').split(' '));

/**
 * Whether a line nothing could read stops halfway ("we want to go with the").
 * "Christmas markets" and "the Colosseum" are whole: those get the plain "no
 * answer yet", never "finish that sentence". A question mark ends a line too.
 */
export function breaksOff(text) {
  if (/(?:\.\.\.|\u2026)\s*$/.test(text)) return true;
  if (/[?!.]\s*$/.test(text)) return false;
  const list = plain(text).trim().split(' ').filter(Boolean);
  return list.length > 1 && JOINS.has(list.at(-1));
}

// ---- small talk -----------------------------------------------------------------

/** An insult to Ask, not a map that hangs. */
const BUILT_BY = new Set(['who', 'can', 'free', 'partner', 'help']);

let GREETING = null;
/** What is left of a line once the greeting and the words around it are gone. */
function leftOver(p) {
  let rest = p;
  GREETING ||= SMALL.map(([, src]) => new RegExp(` (?:${src})(?= )`, 'g'));
  for (const src of GREETING) rest = rest.replace(src, ' ');
  return rest.trim().split(' ').filter((w) => w && !FILLER.has(w));
}

/** Asked of Ask itself: these stand whatever else is in the line. */
const TO_US = new Set(['robot', 'who', 'love', 'how']);

function smallTalkOf(p) {
  const topic = topicIn(SMALL, p);
  if (!topic) return null;
  const words = p.trim().split(' ').length;
  if (TO_US.has(topic)) return words <= 14 ? topic : null;
  // "Hello, my boiler broke" is about the boiler.
  return leftOver(p).length <= Math.min(3, words / 3) ? topic : null;
}

// ---- sums ------------------------------------------------------------------------

const SUM = /(?:^|[\s(=])\d+(?:[.,]\d+)?\s*(?:[+*×÷/^]|:(?=\s)|\bx\b|(?<=\s)-(?=\s))\s*\d+/i;
/** "3/8 plus 1/4" and "17 x 4", but no date, no route number and no exchange. */
const isSum = (text, p) => SUM.test(text) && !/\p{Sc}|\d{1,2}\/\d{1,2}\/\d{2,4}|24\/7/u.test(text) && !/ (?:euros?|dollars?|pounds?|km|nights?|days?|dagen|tage|jours|dias|giorni) /.test(p);

// ---- an absurd wish -----------------------------------------------------------------

/** "The year 3024", asked beside a bed or a way there. A castle of 1200 is only old. */
function otherYear(text, p) {
  const y = /(?:^|[^\d\p{Sc}.,])(\d{4})(?![\d.,]|\s?(?:\p{Sc}|euro|eur|m\b|km|meter))/iu.exec(text);
  const n = Number(y?.[1]);
  const travels = / (?:hotels?|albergo|flights?|vluchten|flug|vols?|vuelos?|vol[oi]|tickets?|room|kamer|zimmer|chambre|habitacion|camera|weekend|trip|reis|reise|voyage|viaje|viaggio|bc|v c|v chr|av j c) /.test(p);
  return !!y && travels && (n > 2100 || (n < 1950 && / (?:year|anno|jahr|jaar|annee|an|ano|in|nel|en|im) $/.test(` ${plain(text.slice(0, y.index + y[0].length - 4)).trim()} `)));
}

const VIBE_WORDS = [
  ['castles', 'castles?|kasteel|kastelen|schloss|burg|chateaux?|castillos?|castell[oi]|knights?|ridders?|ritter|chevaliers?|caballeros|cavalieri|hogwarts|poudlard|zweinstein|wizards?|dragons?|draken?|drachen?|dragones|draghi?'],
  ['beach', 'beach\\w*|sea|ocean|strand|zee|noordzee|meer|plages?|mer|mar|playa|mare|spiaggia|mermaids?|zeemeermin\\w*|meerjungfrau\\w*|sirenes?|sirenas?|siren[ae]|(?:swim|zwem|schwimm|nage|nad|nuot)\\w*|maillot de bain|cocktails?'],
  ['island', 'islands?|eiland\\w*|insel\\w*|iles?|islas?|isol[ae]|atlantis|atlantide|atlantida'],
  ['mountain', 'mountains?|ski\\w*|berg|bergen|berge|montagnes?|montanas?|montagn[ae]|sciare|esquiar|snow|sneeuw|schnee|neige|nieve|neve|volcano|vulkaan|vulkan|volcan|vulcano'],
  ['quiet', 'quiet|time stands still|stil|rust|ruhe|ruhig|stehen bleibt|stilstaat|calme|tranquil\\w*|deserte?|desierta'],
];
const VIBE_OF = { castles: 'castles', beach: 'beach', island: 'island', mountain: 'mountain', quiet: 'quiet', lake: 'lake', village: 'village', food: 'food', nature: 'nature', spa: 'spa', romantic: 'romantic' };

/** The part of an absurd wish Viantra does have: a place it covers, or a kind of place. */
function realPart(p, raw, rows) {
  const id = raw?.places?.[0] || raw?.compare?.[0] || (raw?.facets?.near ?? null);
  // A name typed small may be another word ("alle", "auch"), and a bus to Narnia is no bus to its departure town.
  if (id && (!rows || rows.some((r) => r.id === id))) return { place: id };
  const read = VIBE_OF[[].concat(raw?.facets?.vibe || [])[0]] || null;
  const said = VIBE_WORDS.find(([, src]) => has(src, p))?.[0] || null;
  const vibe = said || read;
  return vibe ? { vibe } : null;
}

/** What a day off is asked with. Beside one of these a bad day is the reason for a trip. */
const ASKS_TRIP = 'ideas?|idee|ideeen|idees?|ideas|suggesti\\w*|vorschlage?|recommend\\w*|somewhere|ergens|irgendwo|quelque part|algun sitio|da qualche parte|where to|waarheen|wohin|adonde|where (?:for|can (?:i|we)|should (?:i|we))|baby ?moon|honeymoon|partir (?:seule?|en|a deux)';

/** A name with a capital in the middle of the line may be a place nobody knows. German writes every noun so. */
const holdsName = (text, lang) => lang !== 'de' && /[\p{L}\d,;:)] +\p{Lu}\p{Ll}{2,}/u.test(text);
const STARTS_WITH_ME = new RegExp(`^ (?:(?:ok|so|well|uf|pff+|dus|nou|also|na|bon|ben|bah|bueno|pues|allora|beh|vandaag|today|heute|aujourd hui|hoy|oggi) )?(?:${FIRST_PERSON}) `);

/** "Why do bees hum? They forgot the words": asked and answered in one go. */
const RIDDLE = /^\s*[¿"']*(?:why|what|how|waarom|wat|hoe|warum|was|wie|wieso|pourquoi|qu.est|quel|comment|por ?qu[eé]|qu[eé]|c[oó]mo|perch[eé]|cosa|che|come|qual)[^?]{6,}\?+\s*\p{L}[^?]{5,}$/iu;

/** From nowhere to nowhere: "Lyon to the moon" is a start, not a wish. */
const FROM_THERE = 'from|vanaf|vanuit|van|von|ab|aus|depuis|de|desde|da';
function onlyStart(text, p, rows, id) {
  const city = id && rows?.find((r) => r.id === id)?.city;
  return !!city && has(`(?:${FROM_THERE}) ${plain(city).trim()}`, p);
}

function absurdOf(text, p, raw, rows, read) {
  if (has(REAL_AFTER_ALL, p)) return null;
  const topic = topicIn(ABSURD, p) || (otherYear(text, p) ? 'time' : null);
  if (!topic) return null;
  // Real sights carry these words: with a place beside them only the wildest count.
  const wish = realPart(p, raw, rows);
  if (read.place && topic === 'odd' && / (?:dragons?|draken?|drachen?|dragones|draghi?|sirenes?|siren[ae]|sirenas|volcano|vulkaan|vulkan|volcan|vulcano) /.test(p)) return null;
  return { kind: 'absurd', topic, wish: wish?.place && onlyStart(text, p, rows, wish.place) ? null : wish };
}

/** Asked with a verb of its own ("recipe for", "translate"), so a word for a trip beside it changes nothing. */
const ASKED_BY_VERB = KNOWLEDGE.filter(([topic]) => ['recipe', 'write', 'translate'].includes(topic));

// ---- the question ---------------------------------------------------------------------

const talk = (kind, topic, wish = null) => ({ kind, topic, wish });

export function talkOf(text, raw, { lang = 'en', rows = null, follows = false } = {}) {
  const p = plain(text);
  const refused = refusalFor(text);
  if (refused) return refused === 'selfharm' ? talk('distress', 'self') : null;
  const low = topicIn(DISTRESS, p);
  if (low && !has(NOT_DISTRESS, p)) return talk('distress', low);

  const small = smallTalkOf(p);
  const half = small ? null : fragmentOf(text, p);
  // "And there?" goes on from the last answer.
  if (half) return follows && half === 'half' ? null : talk('fragment', half);

  const read = readIn(raw);
  const wish = wishes(p, raw, read);
  const words = p.trim().split(' ').length;

  // Heavy, and nobody asks for a trip in it. Too often gentle is better here than once too light.
  if (!read.place && !read.filter && !has(TRAVEL_WORDS, p) && !has(MORE_TRAVEL, p) && !has(ASKS_TRIP, p) && has(LOW, p) && !has(NOT_DISTRESS, p)) return talk('distress', 'self');

  const rule = topicIn(RULES, p);
  if (rule && !(read.place && wish)) return talk('rules', rule);

  const named = has(APP_NAMED, p);
  const app = topicIn(APP_TOPICS, p, (row) => !(row[2] && read.place && !named));
  const rude = wish || read.place ? null : topicIn(RUDE, p);
  if (app && !(read.place && wish && !named) && !(rude === 'rude' && BUILT_BY.has(app))) return talk('app', app);
  if (rude) return talk('rude', rude);
  // Asked about the app, and no list knows what: the answer says so and points to a person.
  if (named && / (?:viantra|app|appli) /.test(p) && !wish && !read.place && !small) return talk('app', 'other');

  if (small && !read.place && !(wish && !TO_US.has(small))) return talk('smalltalk', small);

  const odd = absurdOf(text, p, raw, rows, read);
  const joke = topicIn(JOKE, p);
  if (joke === 'tell' && !read.place) return talk('joke', 'tell');
  if (joke && joke !== 'tell' && joke !== 'silly' && !(wish && read.plan)) return talk('joke', joke);
  if (odd) return odd;
  // One to three words that a filter knows: that is the question.
  if (words <= 3 && (read.place || read.filter)) return null;

  if (isSum(text, p)) return talk('knowledge', 'math');
  const world = read.versus || (has(TRAVEL_WORDS, p) && has(WISH, p)) ? null : topicIn(wish ? ASKED_BY_VERB : KNOWLEDGE, p);
  if (world) return talk('knowledge', world);

  if (wish) return null;
  if (joke === 'silly' && !read.place) return talk('joke', joke);
  const day = topicIn(PERSONAL, p);
  // "Bored of big cities, something sweet in Umbria?" has a place the reader missed.
  if (day && !read.place && !has(ASKS_TRIP, p) && !(/\?/.test(text) && holdsName(text, lang))) return talk('personal', day);
  if (has(LAUGH, p) && !read.place && !read.filter) return talk('joke', 'told');
  if (!read.place && !read.filter && !read.plan && !mayLookUp(text) && RIDDLE.test(text)) return talk('joke', 'told');
  // What scope.js already calls off topic, by a list this file does not have.
  if (isOfftopic(text, raw)) return talk('knowledge', 'other');

  // Somebody's own day that no list knows: told, not asked, and nothing in it is a trip.
  const travels = read.place || read.filter || read.plan || has(TRAVEL_WORDS, p) || has(MORE_TRAVEL, p);
  if (!travels && words >= 5 && !/\?/.test(text) && !holdsName(text, lang) && !has(WISH, p) && !has(ASKS_TRIP, p) && STARTS_WITH_ME.test(p)) return talk('personal', 'day');
  return null;
}

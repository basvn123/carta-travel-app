/*
 * A misspelt place in a question (ROADMAP E1, E7): "wat te doen in Salzbrug"
 * is about Salzburg. Asked by read.js only when nothing else placed the word:
 * not the vocabulary, not names.js, not the gazetteer. The chat says how it
 * read the word, so a traveller who meant another place sees it at once.
 *
 *   nearNames(text, unknown, { guess, lang }) -> the words that may be a misspelt name, best first:
 *                          [{ name, sure }]. `guess` is a name scope.js read and nobody could place;
 *                          `sure` is false for a word in lower case, which may be no name at all
 *   nearPlace(name, { vocab, rows, sure }) -> { entry, id, city, certain } or null: the vocabulary's entry of a
 *                          place, a country or an area; `id` only for a place. `certain` when it is one slip
 *                          away, no other place is, and a short word means a well known place: only then is it the answer, else the chat asks ("Did
 *                          you mean Altamura?") and shows no place
 *
 * A wrong place is worse than none. So: five letters or more, one slip (a
 * letter too many, too few, wrong, or two swapped), two slips only in a name of
 * eight or more, and the first letter right. Of two places as near, only one
 * that is far better known is offered. A word the traveller did not write as a name
 * must stand where a place stands, and means a well known place. An ordinary
 * word is never a slip ("la campagne" is not Champagne): NO_SLIPS holds those
 * that lie so near a name, made by scripts/build_ask_names.py.
 *
 * The box of Explore has its own reader for this, behind the owner's switch
 * (lib/linking, ROADMAP F4). It ranks a list to choose from; here one place is
 * answered without a choice, which asks for the stricter rule.
 *
 * Pure: no React, no fetch.
 */
import { words } from '../guidedSearch.js';
import { editDistance } from '../linking/edit.js';
import { NO_SLIPS } from '../../data/ask-names.js';

const MIN = 5;
/** "Itly": a country may be a letter shorter, there are few of them. */
const MIN_COUNTRY = 4;
const TWO_SLIPS = 8;
/** How much better known a place must be than the next one that is as near (0 to 1). */
const AHEAD = 0.12;
/** What a word in lower case may stand for: Bruges and up, not a village. */
const WELL_KNOWN = 0.6;

const set = (s) => new Set(s.split(' '));
// Right before a place, six languages.
const LEAD = set('in into around near via visit visiting naar bij rond rondom vanuit nach richtung vers desde hacia versus vs bezoeken besuchen visiter visitar visitare');
// These stand before a place too, and before everything else: the word after them must be long to be a slip and no word of its own.
const LOOSE = set('on op auf sur su sull sulla dell to from aus um bei au depuis en a da di per tra fra or of oder ou o than dan als que and y e et und');
// Of these an "and" or an "or" has a place behind it only when one stands before it: "we willen weg en dachten".
const JOINS = set('or oder ou o than dan als que and y e et und');
const joins = (w, lang) => JOINS.has(w) || (lang === 'nl' && (w === 'en' || w === 'of'));
// Behind one of these a name is a place, whatever follows it: "from Barclona Sants".
const TO_PLACE = set('to from aus bei au depuis en a da per');
const LONG = 7;
const ARTICLE = set('the de het la le el il');

const fold = (s) => words(s).join(' ');
const ORDINARY = new Set(NO_SLIPS.split(','));
const capital = (w) => /^\p{Lu}\p{Ll}/u.test(w);

export function nearNames(text, unknown, { guess = null, lang = 'en', isPlace = () => false } = {}) {
  const out = [];
  const add = (name, sure) => { if (fold(name).length >= MIN_COUNTRY && !out.some((x) => fold(x.name) === fold(name))) out.push({ name, sure }); };
  const left = new Set((unknown || []).map(fold));
  const list = String(text || '').slice(0, 200).match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu) || [];
  // "Alessandra Amoroso" is somebody: a first name before a surname nothing knows is no misspelt Alessandria.
  const firstName = (i) => {
    const [before, w, next] = [list[i - 1] ? fold(list[i - 1]) : '', list[i], list[i + 1]];
    return !!next && capital(w) && capital(next) && left.has(fold(next)) && !LEAD.has(before) && !TO_PLACE.has(before);
  };
  if (guess && !list.some((w, i) => fold(w) === fold(guess) && firstName(i))) add(guess, true);
  // Who writes names with a capital writes a misspelt one so too: "dachten aan Stockholm" holds no Drachten.
  const cased = lang !== 'de' && list.some((w, i) => i > 0 && capital(w));
  list.forEach((w, i) => {
    if (!left.has(fold(w)) || /\d/.test(w) || firstName(i)) return;
    const back = i > 1 && ARTICLE.has(fold(list[i - 1])) ? 2 : 1;
    const before = i > 0 ? fold(list[i - back]) : '';
    const up = capital(w) && i > 0;
    // Typed first: "Barclona in May", "Lissabonn or Porto".
    const opens = i === 0 && capital(w) && fold(w).length >= LONG;
    // German writes every noun so ("Was kostet Salzbrug"): there only a long one may be a name.
    const named = up && (lang !== 'de' || fold(w).length >= LONG);
    if (LEAD.has(before) || opens || named || list.length <= 2 || (LOOSE.has(before) && (up || (!cased && fold(w).length >= LONG && (!joins(before, lang) || isPlace(fold(list[i - back - 1]))))))) add(w, up && (LEAD.has(before) || LOOSE.has(before)));
  });
  return out;
}

const known = new WeakMap();
/** 0 to 1: how well known a place is, by its people and the size the catalogue gives it. */
function weightOf(p) {
  if (!p) return 0;
  if (!known.has(p)) {
    const people = Number(p.geonames?.population) || 0;
    const base = Number.isFinite(p.place?.base) ? p.place.base : p.tier === 'airport' ? 0.6 : 0.3;
    known.set(p, (base + (people > 0 ? Math.min(1, Math.log10(people) / 7) : 0)) / 2);
  }
  return known.get(p);
}

const lists = new WeakMap();
/** Every name of a place, a country or an area in the vocabulary, by its first letter. */
function namesOf(vocab, rows) {
  if (!lists.has(vocab.byKey)) {
    const byId = new Map((rows || []).map((p) => [p.id, p]));
    const by = new Map();
    for (const [key, entries] of vocab.byKey) {
      if (key.length < MIN - 1) continue;
      for (const e of entries) {
        const p = e.kind === 'place' ? byId.get(e.value) : null;
        if (!p && e.kind !== 'country' && e.kind !== 'area') continue;
        if (!by.has(key[0])) by.set(key[0], []);
        by.get(key[0]).push(p ? { key, entry: e, id: p.id, city: p.city, weight: weightOf(p) } : { key, entry: e, id: null, city: e.label, weight: 1 });
      }
    }
    lists.set(vocab.byKey, by);
  }
  return lists.get(vocab.byKey);
}

export function nearPlace(name, { vocab, rows, sure = true }) {
  const key = fold(name);
  if (key.length < MIN_COUNTRY || /\d/.test(key) || ORDINARY.has(key) || !vocab?.byKey || vocab.byKey.has(key)) return null;
  const most = sure && key.length >= TWO_SLIPS ? 2 : 1;
  const best = new Map();
  for (const x of namesOf(vocab, rows).get(key[0]) || []) {
    if ((x.id && key.length < MIN) || Math.abs(x.key.length - key.length) > most) continue;
    const slips = editDistance(key, x.key, most);
    // The airports of one city are one place to a traveller.
    const had = best.get(x.city);
    if (slips <= most && (!had || slips < had.slips || (slips === had.slips && x.weight > had.weight))) best.set(x.city, { ...x, slips });
  }
  // "Biena" is one slip from Bienne, and in Spanish from Viena: a slip in the first letter is not offered, and makes the chat ask.
  const doubt = [...namesOf(vocab, rows)].some(([c, l]) => c !== key[0] && l.some((x) => x.weight >= WELL_KNOWN && x.key.slice(1) === key.slice(1)));
  const near = [...best.values()].sort((a, b) => a.slips - b.slips || b.weight - a.weight);
  const [first] = near;
  // Two places of one name (Frankfurt) are no doubt about the slip.
  const next = near.find((x) => x.key !== first.key);
  if (!first || (!sure && first.weight < WELL_KNOWN)) return null;
  if (next && next.slips === first.slips && first.weight - next.weight < AHEAD) return null;
  return { entry: first.entry, id: first.id, city: first.city, certain: !doubt && first.slips === 1 && next?.slips !== 1 && (key.length >= LONG || first.weight >= WELL_KNOWN) };
}

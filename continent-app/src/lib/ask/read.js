/*
 * One question of the chat, read (K1, Explore's final round, lane C): which
 * place, which kind, which shape of answer. The parser is intent.js's; this
 * joins what the chat knows besides the words: the question it goes on from
 * ("Also without a car"), the place the last answer was about, and the page
 * the traveller stands on.
 *
 *   readQuestion({ q, at, base, on, ref }, { vocab, lang }) -> {
 *     q         the question as it was read
 *     intent    the parsed question, with its place filled in
 *     kind      { kind, state, near } for an outdoor question, else null
 *     size      'village' | 'city' | null
 *     shape     view.js shapeOf, or 'kind' | 'outside' | null
 *     outside   the place outside Europe it names
 *     place     the one place it is about, an id
 *     about     true when the page or the last answer gave the place
 *   }
 *   goesOn(q, lang, last)   whether a question goes on from the last one
 *
 * Pure: no React, no fetch.
 */
import { parseIntent } from './intent.js';
import { bindFollowUp, pointsBack } from './followup.js';
import { outsidePlace } from './outside.js';
import { isReadWord, readKind, saysClimb, sizeWord } from './kinds.js';
import { askable, joinIntents, placeOf, refines, shapeOf } from './view.js';

/** The answers a short "Also without a car" can narrow. */
const NARROWS = new Set(['find', 'budget', 'kind']);
export const goesOn = (q, lang, last) => !!last && NARROWS.has(last.v) && refines(q, lang) != null;

const FIXED = new Set(['versus', 'when', 'cost', 'trip', 'style', 'plan', 'budget']);
const OWN = ['vibe', 'area', 'country', 'near', 'nb', 'nocar', 'quiet', 'warm', 'budget'];
const has = (v) => (Array.isArray(v) ? v.length > 0 : !!v);

/** "In which lakes" opens like "in Bangkok", and names no place. */
const ASKING = new Set('welke welk wat which what welche welchen welchem welcher was quel quels quelle quelles que cual cuales cuáles qué quale quali che cosa'.split(' '));

/** Two things put right in what the parser gives: a euro sign on its own is
 *  no word the search missed, and "under 30" is 30, not the next step of the
 *  old budget scale. */
function exactly(it) {
  const day = it.budget?.perDay;
  return {
    ...it,
    unknown: (it.unknown || []).filter((w) => /[\p{L}\d]/u.test(w)),
    facets: day && it.facets?.budget ? { ...it.facets, budget: day } : it.facets,
  };
}

/** The page's own ground under a question that names none. */
function scoped(intent, on, { vocab, lang, now }) {
  const f = intent.facets || {};
  if (!on || f.near || f.country || f.area || intent.places?.length || intent.compare?.length) return intent;
  if (on.kind === 'place') return OWN.some((k) => has(f[k])) ? { ...intent, facets: { ...f, near: on.id } } : intent;
  if (on.kind === 'country') return { ...intent, facets: { ...f, country: String(on.id).toUpperCase() } };
  if (on.kind === 'region') {
    const r = parseIntent(askable(on.name), { vocab, lang, now }).facets || {};
    const own = r.area ? { area: r.area } : r.country ? { country: r.country } : on.cc ? { country: on.cc } : null;
    return own ? { ...intent, facets: { ...f, ...own } } : intent;
  }
  return intent;
}

export function readQuestion({ q, at, base = [], on = null, ref = null }, { vocab, lang }) {
  const now = new Date(at || Date.now());
  let intent = null;
  let kind = null;
  let size = null;
  let said = '';
  // The same words with "quanto costa" left in: a price, once the place is read.
  let heard = '';
  let alone = true;
  [...(base || []), q].forEach((one, i) => {
    const rest = i > 0 ? refines(one, lang) : null;
    heard = rest || one;
    said = askable(heard);
    const it = exactly(parseIntent(said, { vocab, lang, now }));
    alone = i === 0 || !rest || !!placeOf(it) || it.compare?.length > 1;
    const k = (keep) => readKind(said, { lang, facets: it.facets, monthRange: it.monthRange, today: now, keep });
    if (alone) {
      intent = it;
      kind = FIXED.has(shapeOf(heard, it)) ? null : k(null);
      size = sizeWord(said);
    } else if (kind) {
      kind = k(kind);
      intent = it;
    } else {
      intent = joinIntents(intent, it);
      size = sizeWord(said) || size;
    }
  });

  const back = pointsBack(q);
  const town = on?.kind === 'place' ? { id: on.id, city: on.name } : null;
  const prev = town || (on ? null : ref);
  // A peak the word list does not know is no place outside Europe.
  const named = alone && !(prev?.id && back) && !saysClimb(q) ? outsidePlace(q, intent) : null;
  const outside = named && !isReadWord(named) && !ASKING.has(named.toLowerCase().split(' ')[0]) ? named : null;
  if (outside) return { q: said, intent, kind: null, size, shape: 'outside', outside, place: null, about: false };

  if (kind && !(base || []).length && !kind.near && !kind.state.cc.length) {
    const cc = on?.kind === 'country' ? on.id : on?.kind === 'region' ? on.cc : '';
    if (town) kind = { ...kind, near: town.id };
    else if (cc) kind = { ...kind, state: { ...kind.state, cc: [String(cc).toUpperCase()] } };
  }
  let about = false;
  if (!kind && alone && shapeOf(heard, intent) !== 'style') {
    const bound = prev ? bindFollowUp(said, intent, prev) : intent;
    about = bound !== intent;
    intent = about ? bound : scoped(intent, on, { vocab, lang, now });
  }
  const place = placeOf(intent);
  return { q: said, intent, kind, size, shape: kind ? 'kind' : shapeOf(heard, intent), outside: null, place, about };
}

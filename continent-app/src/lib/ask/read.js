/*
 * One question of the chat, read (K1, Explore's final round, lane C): which
 * place, which kind, which shape of answer. The parser is intent.js's; this
 * joins what the chat knows besides the words: the question it goes on from
 * ("Also without a car"), the place the last answer was about, and the page
 * the traveller stands on.
 *
 *   readQuestion({ q, at, base, on, ref }, { vocab, lang, rows, gaz }) -> {
 *     q         the question as it was read
 *     heard     the same with its "quanto costa" in, for what it asks
 *     intent    the parsed question, with its place filled in
 *     kind      { kind, state, near } for an outdoor question, else null
 *     size      'village' | 'city' | null
 *     shape     view.js shapeOf, or 'kind' | null; a declined question has
 *               its scope's kind: 'outside' | 'lacking' | 'refuse' | 'offtopic'
 *     scope     why it is not answered (scope.js askScope), null when it is
 *     lookUp    a name only the gazetteer can place, while it is not asked yet
 *     outside   the place outside Europe it names
 *     place     the one place it is about, an id
 *     about     true when the page or the last answer gave the place
 *   }
 *   goesOn(q, lang, last)   whether a question goes on from the last one
 *
 * E7: whether a question is answered at all is scope.js's rule, asked here
 * with what this file knows of the words. Most questions hold no strange name
 * and are read in one go. One that does comes back with `lookUp`: the caller
 * loads that name's `gaz` { towns, areas } and reads again, with gaz null when
 * the gazetteer cannot say. rows are the catalogue's, for the nearest places.
 *
 * Pure: no React, no fetch.
 */
import { parseIntent } from './intent.js';
import { afterNod, bindFollowUp, staysNear } from './followup.js';
import { placeCandidate } from './outside.js';
import { askScope, needsGazetteer, plain } from './scope.js';
import { inEnglish, plus, withNames } from './names.js';
import { asksClimb, isReadWord, readKind, saysClimb, sizeWord } from './kinds.js';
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

/** How many names of one question are looked at in turn. */
const NAMES = 3;

export function readQuestion(turn, ctx) {
  const vocab = withNames(ctx.vocab, ctx.rows);
  const q = inEnglish(turn.q, vocab);
  return readWith(q === turn.q ? turn : { ...turn, q }, { ...ctx, vocab }, NAMES);
}

function readWith(turn, ctx, more) {
  const { q, at, base = [], on = null, ref = null } = turn;
  const { vocab, lang, rows = null, gaz } = ctx;
  const now = new Date(at || Date.now());
  let intent = null;
  let own = null;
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
    own = it;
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

  const town = on?.kind === 'place' ? { id: on.id, city: on.name } : null;
  const prev = town || (on ? null : ref);
  // What is no place Viantra lacks: a peak to climb, a word the filters read,
  // the page's own beach or walk, and in "And in September" anything but a name.
  const climbs = saysClimb(q);
  const notPlace = ({ name, weak, typed }) => climbs || (weak && asksClimb(q)) || isReadWord(name) || ASKING.has(name.toLowerCase().split(' ')[0])
    || (!!on?.name && plain(on.name).includes(plain(name))) || (!alone && (weak || !typed));
  const words = { ref: prev?.id ? prev : null, lang, rows, notPlace };
  const lookUp = gaz === undefined ? needsGazetteer(q, own, words.ref, words) : null;
  const scope = lookUp ? null : askScope(q, own, { ...words, towns: gaz?.towns || null, areas: gaz?.areas || null });
  // On a place's page, or about a walk or a lake, no word makes it off topic ("Where can I watch football?").
  if (scope && scope.kind !== 'answer' && !(scope.kind === 'offtopic' && (kind || on || !alone))) {
    return { q: said, heard, intent, kind: null, size, shape: scope.kind, scope, lookUp: null, outside: scope.kind === 'outside' ? scope.place : null, place: null, about: false };
  }

  // A name that was found ("Digione", "Mecklenburg") is read again as a word that was always known, so
  // that two places stay side by side and "ten days in" stays a trip.
  const name = scope?.name || (scope?.is && !scope.region && placeCandidate(q, own, { bare: lang !== 'de' })?.name);
  if (name && more) {
    const e = scope.is ? vocab.places?.find((x) => x.value === scope.is.id)
      : { kind: 'country', slot: 'where', value: scope.ground.home, label: name, ground: scope.ground, keys: [] };
    if (e) return readWith(turn, { ...ctx, vocab: plus(vocab, name, e) }, more - 1);
  }

  // "Sächsische Schweiz" is in Germany: the Switzerland read from its name goes.
  if (scope?.region) {
    const { country: _wrong, ...facets } = intent.facets || {};
    intent = { ...intent, facets };
    if (kind) kind = { ...kind, near: kind.near || scope.is?.id || null, state: { ...kind.state, cc: [scope.region] } };
  }

  if (kind && !(base || []).length && !kind.near && !kind.state.cc.length) {
    const cc = on?.kind === 'country' ? on.id : on?.kind === 'region' ? on.cc : '';
    if (town) kind = { ...kind, near: town.id };
    else if (cc) kind = { ...kind, state: { ...kind.state, cc: [String(cc).toUpperCase()] } };
  }
  // After an answer about a place, a beach or a village without a place is looked for around it.
  const opens = afterNod(q);
  const stays = !on && alone && !(base || []).length && !!ref?.id && !kind?.state.cc.length
    && staysNear(opens, intent, ref, { lang, more: refines(opens, lang) != null, outdoor: !!kind });
  if (stays && kind) kind = { ...kind, near: ref.id };
  let about = false;
  if (stays && !kind) {
    intent = { ...intent, type: 'near', facets: { ...intent.facets, near: ref.id }, around: true, followOf: ref.id };
  } else if (!kind && alone && shapeOf(heard, intent) !== 'style') {
    // "Tallin" is Tallinn: a covered place under a name only the gazetteer has.
    const to = scope?.is || prev;
    const bound = to ? bindFollowUp(said, intent, to, { lang, more: !!scope?.is || refines(q, lang) != null }) : intent;
    about = bound !== intent;
    intent = about ? bound : scoped(intent, on, { vocab, lang, now });
    // "Villages in the Sächsische Schweiz" are looked for around the place that stands for it.
    if (!about && scope?.region && scope.is && !intent.facets.near) intent = { ...intent, type: 'near', facets: { ...intent.facets, near: scope.is.id }, around: true };
  }
  const place = placeOf(intent);
  return { q: said, heard, intent, kind, size, shape: kind ? 'kind' : shapeOf(heard, intent), scope: null, lookUp, outside: null, place, about };
}

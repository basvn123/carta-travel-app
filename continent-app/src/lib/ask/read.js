/*
 * One question of the chat, read (K1, Explore's final round, lane C): which
 * place, which kind, which shape of answer. The parser is intent.js's; this
 * joins what the chat knows besides the words: the question it goes on from
 * ("Also without a car"), the place the last answer was about, and the page
 * the traveller stands on.
 *
 *   readQuestion({ q, at, base, on, ref }, { vocab, lang, rows, gaz }) -> {
 *     q         the question as it was read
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
import { bindFollowUp } from './followup.js';
import { kindOf, leansToNeed, needOf, perhapsNeed } from './need.js';
import { asksTrip, whereNow } from './needTalk.js';
import { askScope, needsGazetteer, plain } from './scope.js';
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

const onlyHelp = (q, need, cc, back = false) => ({ q, intent: { type: 'find', facets: {}, budget: {}, places: [], compare: [], unknown: [], text: '' }, kind: null, size: null, shape: 'need', scope: { kind: 'need', need, cc, back }, lookUp: null, outside: null, place: null, about: false });

/**
 * Somebody in need is seen before anything else (need.js). A sure line gets the
 * help alone. After one the help stays the answer, unless the line is plainly
 * about a trip (needTalk.js): then the answer, with the help beside it. Not
 * sure: the answer, with the help beside it. `cc`: the country they say they are in.
 * `back`: the help stays because of an earlier line, so one line under it asks
 * for the answer after all; that tap makes the turn `trip`, and the help stays on top.
 */
export function readQuestion(turn, ctx) {
  const need = needOf(turn.q);
  const before = turn.after && turn.after.kind !== 'perhaps' ? turn.after : null;
  const cc = need || before ? whereNow([...(before?.said || []), turn.q], ctx) : null;
  // Clear words say the kind where the lines before only leaned; two kinds in clear words put the number first.
  const told = need?.sure && need.told ? need.kind : null;
  const kind = !before ? need?.kind : before.guess ? told || kindOf([...before.said, turn.q]) : told && told !== before.kind ? 'both' : before.kind;
  if (turn.trip && kind) return { ...readTravel(turn, ctx), help: kind, cc, onTop: true };
  if (need?.sure) return onlyHelp(turn.q, kind, cc, !!before && !need.told);
  const r = readTravel(turn, ctx);
  if (before) {
    const trip = asksTrip(turn.q, { vocab: ctx.vocab, lang: ctx.lang, kind: before.kind, read: r, goesOn: !!turn.base?.length, said: before.said, leans: leansToNeed(turn.q) });
    return trip ? { ...r, help: before.kind, cc, saidBefore: true } : onlyHelp(turn.q, kind, cc, true);
  }
  // "Call now" beside an answer only where the words themselves say so.
  if (need) return { ...r, help: need.kind === 'danger' && !need.told ? 'both' : need.kind, cc };
  return turn.after || perhapsNeed(turn.q) ? { ...r, perhaps: true } : r;
}

function readTravel({ q, at, base = [], on = null, ref = null }, { vocab, lang, rows = null, gaz }) {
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
    return { q: said, intent, kind: null, size, shape: scope.kind, scope, lookUp: null, outside: scope.kind === 'outside' ? scope.place : null, place: null, about: false };
  }

  if (kind && !(base || []).length && !kind.near && !kind.state.cc.length) {
    const cc = on?.kind === 'country' ? on.id : on?.kind === 'region' ? on.cc : '';
    if (town) kind = { ...kind, near: town.id };
    else if (cc) kind = { ...kind, state: { ...kind.state, cc: [String(cc).toUpperCase()] } };
  }
  let about = false;
  if (!kind && alone && shapeOf(heard, intent) !== 'style') {
    // "Tallin" is Tallinn: a covered place under a name only the gazetteer has.
    const to = scope?.is || prev;
    const bound = to ? bindFollowUp(said, intent, to, { more: !!scope?.is || refines(q, lang) != null }) : intent;
    about = bound !== intent;
    intent = about ? bound : scoped(intent, on, { vocab, lang, now });
  }
  const place = placeOf(intent);
  return { q: said, intent, kind, size, shape: kind ? 'kind' : shapeOf(heard, intent), scope: null, lookUp, outside: null, place, about };
}

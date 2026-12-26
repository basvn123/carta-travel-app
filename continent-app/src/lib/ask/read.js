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
 *               its scope's kind: 'outside' | 'lacking' | 'refuse' | 'offtopic' | 'talk'
 *     scope     why it is not answered (scope.js askScope), null when it is
 *     lookUp    a name only the gazetteer can place, while it is not asked yet
 *     outside   the place outside Europe it names
 *     place     the one place it is about, an id
 *     about     true when the page or the last answer gave the place
 *     readAs    [{ said, id, city }] (id null for a country) names that were misspelt and how they were read, else absent;
 *               `land` is true for a name places in two countries have: the chat adds the country
 *     sights    [{ said, id }] sights the question names and the covered place each lies at, when that is what placed it
 *     unread    [name] names in the question nothing could read: the chat says so, else absent
 *     lost      true when nothing is left to answer without them: no place is shown
 *     ask       { said, id } the place that is only a word of a strange name ("Irving Berlin"): offered as the way on, never answered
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
import { afterNod, asksOn, bindFollowUp, staysNear } from './followup.js';
import { placeCandidate } from './outside.js';
import { askScope, mentionedBy, needsGazetteer, plain, isGrave, refusalFor } from './scope.js';
import { inEnglish, isShared, plus, spelt, withNames } from './names.js';
import { nearNames, nearPlace } from './nearName.js';
import { breaksOff, mayLookUp, talkOf } from './talk.js';
import { isOn } from '../flags.js';
import { cityLabel } from '../placeName.js';
import { isSight, sightsIn } from './sights.js';
import { ASKED, bareName, doubted, inLonger, nearWhat, orWhat, pairIn, unreadNames, wholeName } from './unread.js';
import { asksClimb, isReadWord, readKind, saysClimb, sizeWord } from './kinds.js';
import { askable, joinIntents, placeOf, refines, shapeOf } from './view.js';

/** The answers a short "Also without a car" can narrow. */
const NARROWS = new Set(['find', 'budget', 'kind']);
export const goesOn = (q, lang, last) => !!last && NARROWS.has(last.v) && refines(q, lang) != null;

const FIXED = new Set(['versus', 'when', 'cost', 'trip', 'style', 'plan', 'budget']);
const OWN = ['vibe', 'area', 'country', 'near', 'nb', 'nocar', 'quiet', 'warm', 'budget'];
const has = (v) => (Array.isArray(v) ? v.length > 0 : !!v);

/** "In which lakes" opens like "in Bangkok", and names no place. */
const ASKING = new Set('welke welk wat which what welche welchen welchem welcher was quel quels quelle quelles que cual cuales cuáles qué quale quali che cosa come'.split(' '));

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
  const all = withNames(ctx.vocab, ctx.rows, ctx.lang);
  const vocab = spelt(all, turn.q);
  const q = doubted(inEnglish(turn.q, vocab));
  const asked = q === turn.q ? turn : { ...turn, q };
  const r = readWith(asked, { ...ctx, vocab }, NAMES);
  const out = withUnread(asked, { ...ctx, vocab }, bySight(asked, { ...ctx, vocab }, r) || r);
  // "3 days in Faro": two countries have one, the better known is read, and the chat says which.
  const both = out.readAs || out.scope || vocab !== all ? null : (out.intent?.named || []).find((k) => isShared(all, k));
  const id = both && vocab.byKey.get(both).find((e) => e.kind === 'place')?.value;
  const p = id && idsOf(out).includes(id) && out.shape !== 'about' ? ctx.rows?.find((x) => x.id === id) : null;
  return p ? { ...out, readAs: [{ said: [...turn.q.matchAll(/[\p{L}\p{M}'’-]+/gu)].find((m) => plain(m[0]).trim() === both)?.[0] || cityLabel(p.city), id, city: p.city, land: true }] } : out;
}

/** What a question still asks for: a place, or something to look for. */
const placed = (r) => !!(r.place || r.kind?.near || r.kind?.state.cc.length || r.intent?.places?.length || r.intent?.compare?.length || r.intent?.ground || ['near', 'area', 'country'].some((k) => has(r.intent?.facets?.[k])));
const idsOf = (r) => [r.place, r.intent?.facets?.near, ...(r.intent?.places || []), ...(r.intent?.compare || [])].filter(Boolean);
const asksFor = (r) => placed(r) || !!r.kind || Object.values(r.intent?.facets || {}).some(has) || !!r.intent?.budget?.total;

/**
 * "Cycling near Gilgamesh", "Rome or Gilgamesh?", "Carnegie Hall": a name
 * nothing knows is said, never passed over. The rest of the question is read
 * without it, so that a word inside the name ("Castle") is no wish. When the
 * name is what the question hangs on, nothing is shown as its answer.
 */
function withUnread(turn, ctx, r) {
  // "Viantra does not have Rosa yet" is no answer to Monte Rosa, nor are the places near a Rosa.
  const whole = r.scope?.kind === 'lacking' ? wholeName(turn.q, r.scope.place, { lang: ctx.lang, unknown: r.intent?.unknown }) : null;
  if (whole) return { ...r, scope: { ...r.scope, place: whole, nearest: [] } };
  // "Brmeen or Hanover?": Viantra has neither, and says both.
  const pair = r.scope?.kind === 'lacking' ? pairIn(turn.q, { lang: ctx.lang }) : null;
  if (pair && pair.sides.every((s) => !ctx.vocab.byKey?.has(plain(s).trim()))) return { ...r, scope: { ...r.scope, place: pair.said, nearest: [] } };
  if (r.scope || r.lookUp || r.shape === 'style') return r;
  const { vocab, lang, rows } = ctx;
  // The feast in "marché de Noël" is no name; "Oktoberfest Dokkum" holds one.
  const unknown = r.intent?.unknown?.filter((w) => w !== r.intent.lacks || (!r.intent.market && /^\p{Lu}/u.test(w)));
  // One or two towns tell of it ("Francis Xavier" is a church in one): they may stand, and the chat says it is no place it knows.
  const { ground } = r.intent || {};
  if (ground?.told) return { ...r, unread: [wholeName(turn.q, ground.name, { lang }) || ground.name] };
  const isPlace = (w) => !!vocab.byKey?.get(w)?.some((e) => e.kind === 'place');
  const names = unreadNames(turn.q, unknown, { lang, isPlace }).filter((x) => !(r.sights || []).some((s) => x.said.includes(s.said) || s.said.includes(x.said)));
  if (!names.length) {
    // "Cycling near the persistence of memory": Europe's best rides are not near it.
    // "Tarte tatin or Valencia": the half that was not read is said, also in lower case.
    const spot = turn.on ? null : placed(r) ? orWhat(turn.q, unknown, { lang }) : nearWhat(turn.q, unknown);
    return longerThan(turn, ctx, r) || onlyOne(turn, ctx, r) || (spot ? { ...r, unread: [spot] } : r);
  }
  const { ref: _ref, ...bare } = turn;
  const rest = names.reduceRight((q, x) => `${q.slice(0, x.at)} ${q.slice(x.end)}`, turn.q);
  const without = readWith({ ...bare, q: rest }, ctx, NAMES);
  const said = names.map((x) => x.said);
  // "Elfstedentocht Dokkum route": the first word of a sentence has its capital anyway, so the place beside it may well be meant. The chat asks.
  const meant = (p, x) => ({ ...r, ...mean(turn.q, x.said, p) });
  const lost = (p = null, key = '') => ({
    ...r, ...(p ? { ask: { said: names.find((x) => x.said.includes(key))?.said || key, id: p.id } } : {}), kind: null, shape: null, place: null, about: false, unread: said, lost: true,
    intent: { type: 'find', facets: {}, monthRange: null, budget: {}, places: [], compare: [], unknown: said, fragment: '', text: r.intent.text },
  });
  const ids = idsOf(without);
  if (placed(r) && (!placed(without) || idsOf(r).some((id) => !ids.includes(id)))) {
    // The place was read inside the name. Beside a strange word a small one is a guess.
    const gone = r.place || r.intent.facets.near || idsOf(r).find((id) => !ids.includes(id));
    const p = (rows || []).find((x) => x.id === gone);
    if (!p) return { ...r, unread: said };
    const key = names.flatMap((x) => partsOf(x.said)).find((k) => vocab.byKey?.get(plain(k).trim())?.some((e) => e.value === p.id));
    const x = key ? names.find((n) => n.said !== key && n.said.includes(key)) : null;
    // "Irving Berlin", "Oxford Street", "Battle of the Bulge": the place is only a word of the name. It is no answer; the chat
    // offers to read it so. German writes "Unterkunft Berlin" the same way: there it counts inside the sentence or in a choice.
    // So does Dutch with a word made of two ("Elfstedentocht Dokkum"), which is longer than a name.
    const oneWord = lang === 'de' || (lang === 'nl' && /^\p{L}{10,}\s/u.test(turn.q));
    const inside = !!x && (x.said.startsWith(`${key} `) || inLonger(turn.q, key, unknown, { lang, tied: x.tied })) && (!oneWord || x.at > 0 || x.tied);
    if (inside && turn.on) return { ...r, unread: said };
    if (inside) return placed(without) && !without.scope && !without.lookUp ? { ...without, q: r.q, heard: r.heard, unread: said, intent: { ...without.intent, text: r.intent.text } } : x.at === 0 && !x.said.startsWith(`${key} `) ? meant(p, x) : lost(p, key);
    // "Kings of Leon", "Tower of Gilgamesh": what is of a place mostly lies there, so it may stand, with the note.
    return x && !['de', 'nl'].includes(lang) ? { ...r, unread: said } : r;
  }
  const sure = names.filter((x) => x.sure);
  // "Neapel als Frau": one German noun beside a place that was read is no name that was missed.
  if (!sure.length && placed(r)) return longerThan(turn, ctx, r) || r;
  if (!sure.length || turn.on || (turn.base || []).length) return { ...r, unread: said };
  // A town's own text may tell of it: those places may stand, with the note.
  const told = sure.some((x) => mentionedBy(rows, x.said, { count: 1 }).length);
  if (!placed(without) && !told && (!asksFor(without) || sure.some((x) => x.tied))) return lost();
  if (without.scope || without.lookUp || (!asksFor(without) && !without.shape)) return { ...r, unread: said };
  return { ...without, q: r.q, heard: r.heard, unread: said, intent: { ...without.intent, text: r.intent.text, unknown: [...said, ...(without.intent.unknown || [])] } };
}

/** "Zahara de los Atunes" is not Zahara de la Sierra: a short name for a place goes on with a word nothing knows. */
const GOES_ON = /^\s+(?:de|del|di|della|d['’]|sur|an der|am|aan|upon)\s+(?:(?:los|las|la|le|el|den|de)\s+)?([\p{L}\p{M}'’-]{4,})/iu;
/** "Battle of Hastings", "Battle of the Bulge", "Manchester by the Sea": no town goes on so in English, in whatever language the rest is. */
const OF_A_NAME = /^\s+(?:of\s+(?:the\s+)?|by\s+the\s+)\p{Lu}[\p{L}\p{M}'’-]+/u;
function longerThan(turn, { vocab, rows, lang }, r) {
  if (turn.on) return null;
  const list = [...turn.q.matchAll(/[\p{L}\p{M}'’-]{4,}/gu)];
  const lost = (said) => ({ ...r, kind: null, shape: null, place: null, about: false, unread: [said], lost: true, intent: { type: 'find', facets: {}, monthRange: null, budget: {}, places: [], compare: [], unknown: [said], fragment: '', text: r.intent.text } });
  const towns = lang !== 'nl' || / by the /.test(turn.q) ? idsOf(r).map((id) => (rows || []).find((x) => x.id === id)?.city).filter(Boolean).map(plain) : [];
  const own = list.map((m) => ({ said: m[0], of: towns.includes(plain(m[0])) ? OF_A_NAME.exec(turn.q.slice(m.index + m[0].length)) : null })).find((x) => x.of);
  if (own) return lost(`${own.said}${own.of[0]}`);
  const p = r.place ? (rows || []).find((x) => x.id === r.place) : null;
  if (!p) return null;
  const at = list.find((m) => plain(m[0]) !== plain(p.city) && vocab.byKey?.get(plain(m[0]).trim())?.some((e) => e.value === p.id));
  const on = at ? GOES_ON.exec(turn.q.slice(at.index + at[0].length)) : null;
  const next = on ? plain(on[1].replace(/ß/g, 'ss')).trim() : '';
  if (!on || ASKED.has(next) || !(r.intent?.unknown || []).some((w) => plain(w).trim() === next) || plain(p.city).includes(` ${next} `)) return null;
  return lost(`${at[0]}${on[0]}`);
}

/** "Copenhagen or Kungsleden?": only a town can be set beside a town. The one that was left out is said, as the pair it was asked as. */
function onlyOne(turn, ctx, r) {
  const { vocab, lang } = ctx;
  if (!placed(r) || r.sights || (r.intent.compare || []).length > 1 || (r.intent.places || []).length > 1 || r.shape === 'versus') return null;
  const pair = pairIn(turn.q, { lang });
  if (!pair) return null;
  const spots = pair.sides.map((s) => (vocab.byKey?.get(plain(s).trim()) || []).filter((e) => ['place', 'country', 'area'].includes(e.kind)));
  const town = spots.map((l) => l.some((e) => e.kind === 'place'));
  // "Lisbon or Picos de Europa": the peaks are a word of the name, and both are places.
  const ids = spots.map((l) => l.find((e) => e.kind === 'place')?.value);
  if (r.kind && town[0] && town[1] && ids[0] !== ids[1]) {
    return { ...r, kind: null, shape: 'versus', place: null, intent: { ...r.intent, type: 'compare', facets: {}, places: [], compare: ids } };
  }
  if (town[0] === town[1]) return null;
  // Read with the town alone, so that no word of the other name is a wish ("Lisbon or Picos de Europa" is about no peaks).
  const { ref: _ref, ...bare } = turn;
  const one = readWith({ ...bare, q: turn.q.replace(pair.said, () => pair.sides[town[0] ? 0 : 1]) }, ctx, NAMES);
  return { ...(one.scope || one.lookUp ? r : { ...one, q: r.q, heard: r.heard, intent: { ...one.intent, text: r.intent.text } }), unread: [pair.said] };
}

/** The question back: "Did you mean Reading?". `ask` is the question with the place in it. */
const mean = (q, said, p) => ({ kind: null, shape: 'mean', place: null, about: false, lookUp: null, outside: null, scope: { kind: 'mean', said, id: p.id, place: cityLabel(p.city), ask: q.replace(said, () => cityLabel(p.city)) } });

/** Every run of words in a name, the longest first. */
function partsOf(name) {
  const w = name.split(/[\s-]+/);
  return w.flatMap((_, i) => w.slice(i).map((__, k) => w.slice(i, i + k + 1).join(' '))).sort((a, b) => b.length - a.length);
}

/** "What is there to see around Rome" is no question about a lake, which is what "See" is in German. */
const TO_SEE = /\b(to|can|could|should|must|i|we|you|and|or) see\b/gi;

const PLACED = new Set(['refuse', 'outside']);
/** What a longer name goes on with behind a sight's. */
const MORE_OF = /^\s+(?:of|de|du|di|del|della|van|von)\s+(?:(?:the|la|le|les|los|las|el|de|der|den|dem)\s+)?(\p{Lu}[\p{L}\p{M}'’-]+)/u;
/** A joke stays a joke; half a sentence may only miss the sight. */
const settled = (scope) => PLACED.has(scope?.kind) || (scope?.kind === 'talk' && scope.talk?.kind !== 'fragment');
/**
 * "Visit the Alhambra" is about Granada: read again with each sight's name as
 * the place it lies at. Only for a question that names no place of its own,
 * whose sight is no beach, walk or peak to climb, and never against a country
 * it does name. A place read inside the sight's own name is none ("the Trevi
 * Fountain" is not in Trevi). Null when the names change nothing.
 */
function bySight(turn, ctx, r) {
  const sure = !r.readAs && !r.lookUp && r.scope?.kind !== 'mean' && (r.place || r.intent?.compare?.length || r.intent?.places?.length || r.intent?.facets?.near || r.intent?.facets?.area || r.intent?.ground);
  if (settled(r.scope) || r.kind || (turn.base || []).length || asksClimb(turn.q)) return null;
  const byId = new Map((ctx.rows || []).map((p) => [p.id, p]));
  const cc = r.intent?.facets?.country;
  const { vocab } = ctx;
  // Paris has three airports in the catalogue: the one its own name stands for.
  const entry = (id) => {
    const p = byId.get(id);
    const own = vocab.byKey.get(plain(p.city.replace(/\s*\(.*$/, '')).trim())?.find((e) => e.kind === 'place');
    return own && byId.get(own.value)?.city_lat === p.city_lat ? own : vocab.places?.find((e) => e.value === id);
  };
  // "Royal Palace" in "Gondor Royal Palace" is another palace.
  // "Notre-Dame de la Garde" is another Notre-Dame, "Alhambra de Granada" is not.
  const more = (s) => { const m = MORE_OF.exec(turn.q.slice(turn.q.indexOf(s.said) + s.said.length)); return !!m && !vocab.byKey.has(plain(m[1]).trim()); };
  const part = (s) => more(s) || (s.plain || (ctx.lang !== 'de' && !/\s/.test(s.said))) && inLonger(turn.q, s.said, r.intent?.unknown, { lang: ctx.lang });
  const found = sightsIn(turn.q).filter((s) => byId.has(s.id) && (!cc || byId.get(s.id).iso2 === cc) && !part(s))
    .map((s) => ({ ...s, entry: entry(s.id) })).filter((s) => s.entry).map((s) => ({ ...s, id: s.entry.value }));
  const it = r.intent || {};
  const inside = (s) => [r.place, it.facets?.near, ...(it.places || []), ...(it.compare || [])]
    .some((id) => id && id !== s.id && byId.has(id) && (plain(s.said).includes(plain(byId.get(id).city))
      // Greenwich is a part of Bromley to the catalogue; Greenwich Park is a sight of London.
      || partsOf(s.said).some((k) => k !== s.said && vocab.byKey.get(plain(k).trim())?.some((e) => e.value === id))));
  if (!found.length || (sure && !found.some(inside))) return null;
  const named = found.reduce((v, s) => plus(v, s.said, s.entry), vocab);
  let again = readWith(turn, { ...ctx, vocab: named }, NAMES);
  // "Rome Trevi Fountain" says one place twice: read without the sight.
  if (!again.shape && again.intent?.compare?.length === 1) {
    again = { ...readWith({ ...turn, q: found.reduce((x, s) => x.replace(s.said, ' '), turn.q) }, ctx, NAMES), q: again.q, heard: again.heard };
  }
  const at = new Set([again.place, ...(again.intent?.compare || []), ...(again.intent?.places || []), again.intent?.facets?.near]);
  const used = again.scope ? [] : found.filter((s) => at.has(s.id));
  if (!used.length) return null;
  const sights = used.map(({ said, id }) => ({ said, id }));
  // "What is there around the Colosseum" asks for Rome itself, not for the towns near Rome.
  const { near, ...wish } = again.intent?.facets || {};
  if (!again.kind && again.shape !== 'versus' && used.some((s) => s.id === near) && !Object.values(wish).some(has) && !again.intent.budget?.total) {
    return { ...again, shape: 'about', place: near, sights, intent: { ...again.intent, type: 'about', facets: {}, places: [near], around: false } };
  }
  return { ...again, sights };
}

/**
 * The first word that may be a misspelt place, or null: `certain` when only one
 * place can be meant (nearName.js), else the chat asks. A name the catalogue's
 * own text holds (Mürren) is a village and a known sight is a sight, not a slip.
 */
function misspelt(q, own, scope, { vocab, rows, lang }) {
  const lost = scope?.kind === 'lacking' && !scope.cc && !scope.nearest.length;
  if (scope && scope.kind !== 'answer' && !lost) return null;
  const isPlace = (w) => !!vocab.byKey?.get(w)?.some((e) => e.kind === 'place');
  for (const { name: word, sure } of nearNames(q, own?.unknown, { guess: lost ? scope.place : null, lang, isPlace })) {
    // "Gran Cannaria" is one name; "Palio" of "Palio di Siena" is none.
    const whole = wholeName(q, word, { lang, isPlace });
    const name = whole || word;
    const hit = nearPlace(name, { vocab, rows, sure: sure || !!whole });
    if (hit && !isSight(name) && !mentionedBy(rows, name, { count: 1 }).length) return { said: name, ...hit, certain: hit.certain || (!!whole && hit.entry.keys.some((k) => bareName(k) === bareName(name))) };
  }
  return null;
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
    said = askable(lang === 'en' ? heard.replace(TO_SEE, '$1 visit') : heard);
    const it = exactly(parseIntent(said, { vocab, lang, now }));
    own = it;
    alone = i === 0 || !rest || !!placeOf(it) || it.compare?.length > 1;
    // "Lagos con niños" is about the town, and about no lake: a name of one word that was read as the place is no wish as well.
    const names = new Set((it.named || []).filter((x) => !x.includes(' ')));
    const wish = names.size ? said.replace(/[\p{L}\p{M}]+/gu, (x) => (names.has(plain(x).trim()) ? ' ' : x)) : said;
    const k = (keep) => readKind(wish, { lang, facets: it.facets, monthRange: it.monthRange, today: now, keep });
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
  const declined = (scope) => ({ q: said, heard, intent, kind: null, size, shape: scope.kind, scope, lookUp: null, outside: scope.kind === 'outside' ? scope.place : null, place: null, about: false });
  // A joke, hello, a sum: no question about a trip, and it gets a line of its own (talk.js; flag ask-talk).
  const chat = { lang, rows, follows: !!prev || !alone || !!on };
  const talks = isOn('ask-talk');
  const talk = talks ? talkOf(q, own, chat) : null;
  if (talk) return declined({ kind: 'talk', talk });
  // Somebody hurt, a child, people sold, a weapon: "no answer to that yet", and no place beside it.
  if (!refusalFor(q) && isGrave(q)) {
    return { q: said, heard, kind: null, size: null, shape: null, scope: null, lookUp: null, outside: null, place: null, about: false, lost: true,
      intent: { type: 'find', facets: {}, monthRange: null, budget: {}, places: [], compare: [], unknown: [], fragment: '', text: own.text } };
  }
  const lookUp = gaz === undefined ? needsGazetteer(q, own, words.ref, words) : null;
  const scope = lookUp ? null : askScope(q, own, { ...words, towns: gaz?.towns || null, areas: gaz?.areas || null });
  // Never "Viantra does not have Golem" of a town it has: read as a word, and meant as the place.
  const ours = scope?.kind === 'lacking' ? rows?.find((p) => p.id === vocab.byKey?.get(plain(scope.place).trim())?.find((e) => e.kind === 'place')?.value) : null;
  if (ours) return declined(mean(q, scope.place, ours).scope);
  // "Salzbrug": nothing knows it, and it is one slip from a place. Read as that place, and the chat says so.
  const slip = more && !lookUp ? misspelt(q, own, scope, { vocab, rows, lang }) : null;
  // "Trentino" for Trentino-Alto Adige is no slip: the answer shows the whole name itself.
  const part = slip && plain(slip.city).includes(plain(slip.said).trim());
  // Not sure which place, or that it is one (Cabourg is a town of its own, and the gazetteer did not load):
  // the chat asks, and shows no place as the answer.
  if (slip && !(slip.certain && gaz !== null) && !part) {
    return declined({ kind: 'mean', said: slip.said, id: slip.id, place: slip.city, ask: turn.q.replace(slip.said, () => slip.city) });
  }
  if (slip) {
    const r = readWith(turn, { ...ctx, vocab: plus(vocab, slip.said, slip.entry) }, more - 1);
    return part ? r : { ...r, readAs: [{ said: slip.said, id: slip.id, city: slip.city }, ...(r.readAs || [])] };
  }
  // On a place's page, or about a walk or a lake, no word makes it off topic ("Where can I watch football?").
  if (scope && scope.kind !== 'answer' && !(scope.kind === 'offtopic' && (kind || on || !alone))) {
    return declined(scope);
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
  const goes = asksOn(q) || refines(opens, lang) != null;
  const stays = !on && alone && !(base || []).length && !!ref?.id && !kind?.state.cc.length
    && staysNear(opens, intent, ref, { lang, more: goes, outdoor: !!kind });
  if (stays && kind) kind = { ...kind, near: ref.id };
  // A question about the place a train leaves from, unless the chat was about another place.
  if (alone && !prev && !on && intent.onlyFrom) intent = { ...intent, type: 'about', places: [intent.budget.origin] };
  let about = false;
  if (stays && !kind) {
    intent = { ...intent, type: 'near', facets: { ...intent.facets, near: ref.id }, around: true, followOf: ref.id };
  } else if (!kind && alone && shapeOf(heard, intent) !== 'style') {
    // "Tallin" is Tallinn: a covered place under a name only the gazetteer has.
    const to = scope?.is || prev;
    const bound = to ? bindFollowUp(said, intent, to, { lang, more: !!scope?.is || goes }) : intent;
    about = bound !== intent;
    intent = about ? bound : scoped(intent, on, { vocab, lang, now });
    // "Villages in the Sächsische Schweiz" are looked for around the place that stands for it.
    if (!about && scope?.region && scope.is && !intent.facets.near) intent = { ...intent, type: 'near', facets: { ...intent.facets, near: scope.is.id }, around: true };
  }
  // "Ferrara in bicicletta": the rides around Ferrara, not Europe's best.
  if (kind && !kind.near && placeOf(intent)) kind = { ...kind, near: placeOf(intent) };
  const place = placeOf(intent);
  const shape = kind ? 'kind' : shapeOf(heard, intent);
  // "motel one reading parkplatz": nothing was read, and one word of it is a word elsewhere and a place. The chat asks whether that was meant.
  const also = !shape && !lookUp && !chat.follows && own?.word ? rows?.find((p) => p.id === vocab.byKey?.get(own.word)?.find((e) => e.kind === 'place')?.value) : null;
  const typed = also && [...q.matchAll(/[\p{L}\p{M}]+/gu)].find((m) => plain(m[0]).trim() === own.word)?.[0];
  if (typed) return { ...declined({ kind: 'mean' }), ...mean(q, typed, also) };
  // Nothing was read, and nothing in the line is about travelling. With ask-talk a line that stops halfway
  // is asked for the rest; without it a joke or a sum is off topic. Any other line gets "no answer to that yet".
  if (!shape && !lookUp && !chat.follows && !mayLookUp(q)) {
    if (talks && breaksOff(q)) return declined({ kind: 'talk', talk: { kind: 'fragment', topic: 'half', wish: null } });
    if (!talks && ['joke', 'absurd', 'knowledge'].includes(talkOf(q, own, chat)?.kind)) return declined({ kind: 'offtopic' });
  }
  return { q: said, heard, intent, kind, size, shape, scope: null, lookUp, outside: null, place, about };
}

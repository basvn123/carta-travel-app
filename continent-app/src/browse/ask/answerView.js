/*
 * What one answer shows (K1, Explore's final round, lane C): the line above
 * it, its cards, its figures, where "Show all" goes and what to ask next, in
 * plain data for AskTurn.jsx to draw. Every figure is read from the app: a
 * price through priceFigure, a count from the filter engine Explore's list
 * uses, a month from the place's own record. What is missing is missing.
 *
 *   townPlan(read, w)   the town question as rank.js and the filter pane read
 *       it: { intent, rows, state, n, without, sure }. `sure` when the rules
 *       read all of it, so the answer waits for no search.
 *   answerView(made, ctx) -> {
 *     type     find | budget | plan | kind | versus | when | cost | trip |
 *              about | item | style | outside | none
 *     say      the line; `price` holds the figure to colour in it
 *     cards    [{ vm, foot }]            foot: words where a price would stand
 *     list     { kind, state, n, facets }  what "Show all" and "On the map" open
 *     follow   questions to go on with
 *     subject  { id, city } for "there" in the next question
 *     writes   the model writes a few sentences under it
 *     ...      what the type draws (sides, months, trip, parts)
 *   }
 */
import { applyFilters, counts, definition, drop, dropOne, emptyState, tags } from '../filters/kindFilters.js';
import { asksOf } from '../../lib/ask/intent.js';
import { figureWords, outdoorVm, placeVm } from '../explore/front/viewModels.js';
import { kmBetween, matchGuided } from '../../lib/guidedSearch.js';
import { monthRow } from '../../lib/ask/rank.js';
import { kindTails, nearKm, placeState, tailsOf } from '../../lib/ask/kinds.js';
import { missedNote, planLead, scopeLine, unknownNote, unreadNote } from '../../lib/ask/compose.js';
import { plain } from '../../lib/ask/scope.js';
import { missedWords } from '../../lib/ask/unread.js';
import { mayLookUp } from '../../lib/ask/talk.js';
import { talkView } from './talkView.js';
import {
  asksCar, countLine, followUps, landOf, nounOf, tripLine, versusLine, whenLine,
} from '../../lib/ask/view.js';
import { priceFigure } from '../../lib/settings/prices.js';
import { formatMoney } from '../../lib/money.js';
import { monthName } from '../../lib/dates.js';
import { countryName } from '../../lib/countryName.js';
import { localTownName } from '../../lib/townNames.js';
import { natureRating } from '../../lib/rating.js';

const SHOWN = 7;
/** A walk or a beach this near a covered place of a region is in that region. */
const GROUND_KM = 25;
const money = (v) => formatMoney(v, { precision: 'whole' });
const nameOf = (p, lang) => localTownName(p.id, p.city, lang);
const score = (row) => natureRating(row)?.score ?? -1;
const scoreOf = (p) => (p?.rating?.unscored ? null : p?.rating?.score ?? null);

/** The words a line is made with. */
function wordsOf({ t, lang, byId, labels }) {
  return {
    t, lang, money,
    number: (n) => n.toLocaleString(lang),
    monthName: (m) => monthName(m, lang),
    countryName: (cc) => countryName(cc, cc, lang),
    areaName: (a) => labels.area(a),
    placeName: (id) => { const p = byId.get(id); return p ? nameOf(p, lang) : id; },
  };
}

/** A named shape asks about one place, whatever type the parser gave it. */
const ONE_PLACE = new Set(['cost', 'trip', 'about']);
/** The answers about one place: they also say the first thing in the question that nothing here searches for. */
const ONE_TOWN = new Set(['trip', 'about', 'when', 'mean', 'near']);

/** "Umbria" and not Italy: the rows of the part of a country that was named (names.js, scope.js). */
const onGround = (rows, ground) => { const ids = new Set(ground.ids); return rows.filter((p) => ids.has(p.id)); };

export function townPlan(read, { rows: all, guided, today, t, lang }) {
  const { intent, shape, place } = read;
  const rows = intent?.ground ? onGround(all, intent.ground) : all;
  const flat = { intent, rows, state: null, n: null, without: null, sure: false };
  if (shape === 'versus' || shape === 'when') return { ...flat, sure: true };
  if (ONE_PLACE.has(shape) && place) return { ...flat, intent: { ...intent, type: 'about', places: [place] }, sure: true };
  // A whole country's day price or car: read from its places, nothing to search.
  if (ONE_PLACE.has(shape)) return { ...flat, intent: { ...intent, type: 'find' }, sure: true };
  if (shape !== 'find') return flat;
  // rank.js knows no "village": the pane's own rule decides who may stand in the list.
  if (read.size) flat.rows = applyFilters(rows, 'places', { ...emptyState('places'), on: [read.size] }, { guided });
  const { state, exact } = placeState(intent, { today, size: read.size });
  // A short word left over ("por", "al") changes nothing about the question.
  if (!exact || intent.unknown?.some((x) => x.length > 3)) return { ...flat, state: exact ? state : null };
  const fc = { guided };
  const hit = applyFilters(rows, 'places', state, fc);
  // The list's own order and rules decide who is in; the facts say why.
  if (hit.length) return { ...flat, rows: hit, state, n: hit.length, sure: true };
  const c = counts(rows, 'places', state, fc);
  const out = dropOne(rows, 'places', state, fc, c);
  if (!out) return flat;
  // The figure the traveller typed: the pane's own scale starts at a round one.
  const label = out.id === 'r:e' && state.r.e?.[1] ? t('askv.t.under', { price: money(state.r.e[1]) })
    : tags('places', state, { t, lang }).find((x) => x.id === out.id)?.label || '';
  const less = drop('places', state, out.id);
  const left = applyFilters(rows, 'places', less, fc);
  return {
    ...flat, rows: left, state: less, n: left.length, without: label, sure: true,
    kept: keptOf(intent, out.id, read.size, today),
    intent: { ...intent, type: 'find', facets: {}, monthRange: null, budget: { ...intent.budget } },
  };
}

/** What still holds once one filter of the pane is let go: { noun, tails }. */
const GONE = { 'r:e': 'budget', 'r:t': 'warm', 'o:nocar': 'nocar', 'o:quiet': 'quiet' };
function keptOf(intent, id, size, today) {
  const sized = id === `o:${size}`;
  const facet = GONE[id] || (id.startsWith('c:') ? 'country' : sized && intent.facets.vibe !== size ? '' : 'vibe');
  return tailsOf(intent, { today, size: sized ? null : size, skip: [facet] });
}

const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** One place's figure in the reader's own view, with the words under it. */
function priceOf(place, ctx, over = null) {
  const f = priceFigure({ cost: place.cost }, over ? { ...(ctx.model || {}), ...over } : ctx.model || {});
  return { eur: f.eur, span: f.span, basis: ctx.t(...f.basis) };
}

/** The area an outdoor question names ("stranden in Normandië"), as the places in it: the pane cannot set one. */
const areaIds = (area, { rows, guided }) => (rows || []).filter((p) => matchGuided(p, { area }, { guided, nearRow: null }));
/** More countries than this and the area is read from Europe's best (the Alps). */
const FILES = 2;
/** The countries whose own lists an outdoor answer is read from; none is Europe's best. */
export function kindLands(read, { byId, rows, guided }) {
  const { state, near } = read.kind;
  if (state.cc[0]) return [state.cc[0]];
  if (near) return byId.get(near) ? [byId.get(near).iso2] : [];
  const { ground, facets } = read.intent || {};
  const spots = ground ? ground.ids.map((id) => byId.get(id)).filter(Boolean) : facets?.area ? areaIds(facets.area, { rows, guided }) : [];
  const cc = [...new Set(spots.map((p) => p.iso2))];
  return cc.length > FILES ? [] : cc.sort();
}

function kindView({ read, kindRows }, ctx, w) {
  const { t, lang, byId } = ctx;
  const { kind, state: asked, near } = read.kind;
  const at = near ? byId.get(near) : null;
  let rows = kindRows || [];
  if (at) {
    rows = rows.map((r) => ({ r, vm: outdoorVm(kind, r, { t, lang }) }))
      .filter(({ vm }) => vm.lat != null && kmBetween(at, vm) <= nearKm).map(({ r }) => r);
  }
  // A part of a country has no filter of its own: what lies around its places, else the whole country, said as such.
  let { ground } = read.intent || {};
  // The same for an area ("playas en Cerdeña"): the pane cannot set it, and Europe's best beaches are no answer.
  const area = !ground && !at ? read.intent?.facets?.area : null;
  if (area) ground = { cc: null, name: w.areaName(area), ids: areaIds(area, ctx).map((p) => p.id) };
  if (ground && !at) {
    const spots = ground.ids.map((id) => byId.get(id)).filter(Boolean);
    const mine = rows.filter((r) => { const vm = outdoorVm(kind, r, { t, lang }); return vm.lat != null && spots.some((p) => kmBetween(p, vm) <= GROUND_KM); });
    // An area with none has none; Europe's best would be another answer.
    if (mine.length || !asked.cc.length) rows = mine; else ground = null;
  } else ground = null;
  const fc = {};
  let state = asked;
  let hit = applyFilters(rows, kind, state, fc);
  let without = null;
  if (!hit.length && rows.length) {
    const out = dropOne(rows, kind, state, fc);
    if (out) {
      without = tags(kind, state, { t, lang }).find((x) => x.id === out.id)?.label || null;
      state = drop(kind, state, out.id);
      hit = applyFilters(rows, kind, state, fc);
    }
  }
  const tails = kindTails({ state }).map(([k, p]) => (ground?.cc && p.country === ground.cc ? [k, { ...p, name: ground.name }] : [k, p]));
  if (ground && !ground.cc) tails.push(['askv.t.in', { name: ground.name }]);
  if (at) tails.push(['askv.t.near', { place: near }]);
  if (!hit.length) return { type: 'none', say: countLine({ n: 0, noun: kind, tails }, w), follow: followUps('none', {}, w) };
  const plain = !tails.length;
  const say = plain ? t('askv.h.best', { what: nounOf(kind, 2, t) })
    : countLine({ n: hit.length, noun: kind, tails: without ? [] : tails, without: without && lower(without) }, w);
  const top = [...hit].sort((a, b) => score(b) - score(a)).slice(0, SHOWN);
  return {
    type: 'kind', say,
    cards: top.map((r) => {
      const vm = outdoorVm(kind, r, { t, lang, month: state.m });
      return { vm, foot: figureWords(vm.figure, { t, lang }) };
    }),
    // Around one town there is no filter for it: the list could not show the same.
    list: at || ground ? null : { kind, state, n: hit.length },
    follow: followUps('kind', { kind, state: at ? { ...state, cc: [at.iso2] } : state }, w),
  };
}

function itemView({ kind, row }, ctx, w) {
  const { t, lang } = ctx;
  const vm = outdoorVm(kind, row, { t, lang });
  const is = (id) => !!definition(kind).options.get(id)?.test?.(row, {});
  const line = kind !== 'mountains' ? null
    : is('climb') ? 'askv.h.peakClimb' : is('up') ? 'askv.h.peakUp' : is('walk') ? 'askv.h.peakWalk' : null;
  return {
    type: 'item', say: line ? t(line, { place: vm.name }) : `${vm.name}, ${vm.country}.`,
    cards: [{ vm, foot: figureWords(vm.figure, { t, lang }) }],
    follow: followUps('none', {}, w).slice(2),
  };
}

/** The page's own beach or summit, asked about without a name. */
function pageItem(on, ctx, w) {
  const { lang } = ctx;
  const KIND = { trail: 'trails', beach: 'beaches', lake: 'lakes', mountain: 'mountains', cycle: 'cycling' };
  const kind = KIND[on.kind];
  if (!kind) return null;
  const country = on.cc ? countryName(on.cc, '', lang) : '';
  const vm = { kind, id: on.id, name: on.name, cc: on.cc || '', country, rating: null, img: on.photo || '', photo: null, place: null, figure: null };
  return { type: 'item', say: `${[on.name, country].filter(Boolean).join(', ')}.`, cards: [{ vm, foot: null }], follow: followUps('none', {}, w).slice(2) };
}

/** The town card, with the name the traveller knows it by. */
const townCard = (p, ctx, foot = null) => ({ vm: placeVm(p, { lang: ctx.lang }), foot });

function findView({ read, plan, facts, answer, today }, ctx, w) {
  const { t, lang } = ctx;
  const { f, semantic } = facts;
  let picks = f.picks.map((p) => p.dest);
  if (plan.state && plan.n && picks.length < Math.min(3, plan.n)) {
    // The two readings of a rule differ on a row or two: the list's own
    // rows fill the answer, best first.
    const have = new Set(picks.map((p) => p.id));
    const more = plan.rows.filter((p) => !have.has(p.id)).sort((a, b) => (scoreOf(b) ?? -1) - (scoreOf(a) ?? -1));
    picks = [...picks, ...more].slice(0, SHOWN);
  }
  if (!picks.length) return { type: 'none', say: t('askv.h.none'), follow: followUps('none', {}, w) };
  const n = plan.n ?? f.count;
  let say;
  if (plan.without) {
    say = countLine({ n, ...plan.kept, without: lower(plan.without) }, w);
  } else if (semantic || !Object.keys(plan.intent.facets || {}).length) {
    // Found by what the words mean, not by a rule: no count to stand on.
    const names = picks.slice(0, 3).map((p) => nameOf(p, lang));
    let places = names.join(', ');
    try { places = new Intl.ListFormat(lang, { type: 'conjunction' }).format(names); } catch { /* the plain list */ }
    say = names.length === 1 ? t('askChat.short.one', { place: names[0] }) : t('askChat.short.many', { places });
  } else {
    const { noun, tails } = tailsOf(plan.intent, { today, skip: f.relaxed || [], size: read.size });
    const gone = (f.relaxed || []).length ? tailsOf({ facets: Object.fromEntries(f.relaxed.map((k) => [k, plan.intent.facets[k]])) }, { today }).tails : [];
    say = gone.length
      ? countLine({ n, noun, tails, without: gone.map((x) => countLine({ n: 2, noun: 'place', tails: [x] }, w).replace(/^\S+ \S+ /, '').replace(/\.$/, '')).join(', ') }, w)
      : countLine({ n, noun, tails }, w);
  }
  return {
    type: 'find', say,
    cards: picks.map((p) => townCard(p, ctx)),
    // Explore has no filter for a part of a country, so its list could not show the same.
    list: read.intent.ground ? null : { kind: 'places', state: plan.state, n: plan.state ? n : null, facets: plan.state ? null : plan.intent.facets },
    follow: followUps('find', { facets: read.intent.facets }, w),
    subject: picks[0], writes: true, notes: answer.notes,
  };
}

function versusView({ read, today }, ctx, w) {
  const { t, lang, byId, trip } = ctx;
  const places = read.intent.compare.map((id) => byId.get(id)).filter(Boolean);
  if (places.length < 2) return null;
  const from = trip?.depart ? new Date(`${trip.depart}T00:00:00`).getMonth() + 1 : null;
  const m = read.intent.facets.month || from || ((today.getMonth() + 1) % 12) + 1;
  const sides = places.slice(0, 4).map((p) => {
    const price = priceOf(p, ctx);
    const month = monthRow(p, m);
    return { place: p, name: nameOf(p, lang), eur: price.eur, basis: price.basis, span: price.span, score: scoreOf(p), deg: month ? Math.round(month.high) : null, vm: placeVm(p, { lang }) };
  });
  const most = (list, get, best) => {
    const v = list.map(get);
    if (v.some((x) => x == null)) return new Set();
    const top = best(...v);
    return v.every((x) => x === top) ? new Set() : new Set(list.filter((x) => get(x) === top));
  };
  const cheap = most(sides, (s) => (s.eur == null ? null : Math.round(s.eur)), Math.min);
  const warm = most(sides, (s) => s.deg, Math.max);
  const say = (sides.length === 2 && versusLine(sides, { t, money, span: sides[0].span }))
    || t('ask.lead.compare', { places: sides.map((s) => s.name).join(', ') });
  return {
    type: 'versus', say, month: m,
    sides: sides.map((s) => ({ ...s, cheap: cheap.has(s), warm: warm.has(s) })),
    // What the comparison holds besides, closed until asked for.
    rows: [
      [t('dest.keyBest'), (p) => (p.climate?.best || []).map((x) => monthName(x, lang)).join(', ')],
      [t('dest.keyCrowds'), (p) => (p.crowding?.tier ? t(`ask.crowd.${p.crowding.tier}`) : '')],
      [t('dest.keyCar'), (p) => (p.local_transport?.car_needed == null ? '' : t(p.local_transport.car_needed ? 'dest.keyCarYes' : 'dest.keyCarNo'))],
    ].map(([label, get]) => ({ label, cells: sides.map((s) => ({ id: s.place.id, name: s.name, said: get(s.place) })).filter((c) => c.said) }))
      .filter((r) => r.cells.length),
    follow: followUps('versus', { places: sides.map((s) => s.name) }, w),
    subject: places[0], writes: true,
  };
}

function monthsOf(p) {
  const out = [];
  for (let m = 1; m <= 12; m += 1) { const r = monthRow(p, m); if (r) out.push(r); }
  return out.length === 12 ? out : [];
}

const median = (xs) => {
  const s = xs.filter((x) => x != null).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

/**
 * What a whole country or area costs, when to go and whether it takes a car:
 * the country page's own rules (CountryPage.jsx) over the same places. The
 * places stand under the line, so the answer always leads on.
 */
function landView({ read, facts, plan }, ctx, w) {
  const { t, lang, model } = ctx;
  const land = landOf(read.heard || read.q, read.intent);
  if (!land) return null;
  const mine = (plan?.rows || ctx.rows || []).filter(landRows(land, ctx.guided));
  if (!mine.length) return null;
  const { ground } = read.intent;
  const name = ground ? ground.name : land.area ? w.areaName(land.area) : w.countryName(land.country);
  const cards = (facts?.f.picks || []).map((p) => townCard(p.dest, ctx));
  const back = { cards, list: ground ? null : { kind: 'places', state: null, n: null, facets: read.intent.facets }, follow: followUps('find', { facets: read.intent.facets }, w), subject: null, writes: true };
  if (land.ask === 'when') {
    const votes = Array.from({ length: 12 }, (_, i) => mine.filter((p) => (p.climate?.best || []).includes(i + 1)).length);
    const peak = Math.max(...votes);
    const best = peak ? votes.map((v, i) => (v >= peak * 0.6 ? i + 1 : 0)).filter(Boolean) : [];
    const months = votes.map((_, i) => ({ m: i + 1, high: median(mine.map((p) => monthRow(p, i + 1)?.high)) })).filter((m) => m.high != null);
    const asked = read.intent.facets.month || null;
    if (months.length < 12 || (!best.length && !asked)) return null;
    // A month that is named shows its degrees; the sentence for that says "in {town}", so the months carry it.
    const say = asked ? t('askv.h.whenOne', { a: Math.round(months[asked - 1].high) }) : whenLine({ months, best }, w);
    return { ...back, type: 'when', say: asked ? `${name}, ${monthName(asked, lang)}. ${say}` : `${name}. ${say}`, place: name, months, on: asked ? [asked] : best, notes: [], cards: [] };
  }
  const price = priceOf({ cost: medianCost(mine) }, { ...ctx, model }, { priceSpan: 'day' });
  const car = mine.filter((p) => p.local_transport?.car_needed).length / mine.length;
  const said = land.ask === 'car' ? `${t(car > 0.6 ? 'cpage.carMost' : car > 0.3 ? 'cpage.carSome' : 'cpage.carFew')}.`
    : price.eur == null ? null : `${money(price.eur)} ${price.basis}.`;
  if (!said) return null;
  return { ...back, type: 'about', say: `${name}: ${said}`, price: land.ask === 'cost' ? money(price.eur) : null };
}
/** The cost record in the middle of a country's places, by the price of a day. */
function medianCost(rows) {
  const list = rows.map((p) => p.cost).filter((c) => c?.dayEur != null).sort((a, b) => a.dayEur - b.dayEur);
  return list[Math.floor(list.length / 2)] || null;
}
const landRows = (land, guided) => (p) => (land.area ? matchGuided(p, { area: land.area }, { guided, nearRow: null }) : p.iso2 === land.country);

/** The second of two asks ("when and how much"), as a line under the first. */
function alsoCost(read, p, ctx) {
  if (!asksOf(read.heard || read.q).list.includes('cost')) return [];
  const { t, lang } = ctx;
  const days = read.intent.budget?.days || 0;
  const price = priceOf(p, ctx, stayOf(days, ctx));
  return price.eur == null ? [] : [t('askv.h.cost', { place: nameOf(p, lang), price: money(price.eur), basis: price.basis })];
}
/** The view a price for a stay of some days is read in: the way there is said apart. */
const stayOf = (days, { model }) => (days > 1 ? { priceSpan: 'trip', nights: days, excluded: [...new Set([...(model?.excluded || []), 'flight'])] } : null);

function whenView(made, ctx, w) {
  const { read, facts } = made;
  const { t, lang, byId } = ctx;
  const p = byId.get(read.place);
  if (!p) return landView(made, ctx, w);
  const place = nameOf(p, lang);
  // "Paris in winter": the season's months, said with the one in the middle.
  const season = !read.intent.facets.month && read.intent.type !== 'when' ? read.intent.monthRange : null;
  const asked = read.intent.facets.month || season?.[1] || null;
  const months = monthsOf(p);
  const best = p.climate?.best || [];
  const one = asked && months.length ? months[asked - 1] : null;
  const say = one ? t('askv.h.month', { month: monthName(asked, lang), place, deg: Math.round(one.high) })
    : (months.length && best.length && whenLine({ months, best }, w)) || t('ask.lead.whenNone', { place });
  const cheap = one ? [] : facts?.f?.when?.cheapest || [];
  return {
    type: 'when', say, place, months, on: one ? season || [asked] : best,
    notes: [...alsoCost(read, p, ctx), ...(cheap.length ? [t('ask.cheapestMonths', { months: cheap.map((m) => monthName(m, lang)).join(', ') })] : [])],
    follow: followUps('when', { place }, w), subject: p, writes: true,
  };
}

/** "How much, and when": the months as a line under the price. */
function alsoWhen(read, p, w) {
  if (!asksOf(read.heard || read.q).list.includes('when')) return [];
  const line = whenLine({ months: monthsOf(p), best: p.climate?.best || [] }, w);
  return line ? [line] : [];
}

function costView(made, ctx, w) {
  const { read } = made;
  const { t, lang, byId } = ctx;
  const p = byId.get(read.place);
  if (!p) return landView(made, ctx, w);
  const place = nameOf(p, lang);
  // "What does a weekend in Rome cost" is the stay's price, not a day's.
  const price = priceOf(p, ctx, stayOf(read.intent.budget?.days || 0, ctx));
  return {
    type: 'cost', dest: p, notes: alsoWhen(read, p, w),
    say: price.eur == null ? t('askv.h.costNone', { place }) : t('askv.h.cost', { place, price: money(price.eur), basis: price.basis }),
    price: price.eur == null ? null : money(price.eur),
    follow: followUps('cost', { place }, w), subject: p, writes: true,
  };
}

function tripView({ read }, ctx, w) {
  const { t, lang, byId, model } = ctx;
  const p = byId.get(read.place);
  if (!p) return null;
  const place = nameOf(p, lang);
  const days = Math.max(1, Math.min(30, read.intent.budget?.days || 3));
  // The stay alone: the way there is said apart, under the card.
  const price = priceOf(p, ctx, { priceSpan: 'trip', nights: days, excluded: [...new Set([...(model?.excluded || []), 'flight'])] });
  return {
    type: 'trip', say: tripLine(place, days, w), dest: p, vm: placeVm(p, { lang }), days,
    sub: days === 1 ? t('askv.dayOne') : t('askv.days', { n: days }),
    price, month: read.intent.facets.month || null,
    route: { stops: [{ dest: p.id, nights: days }] },
    notes: [...alsoWhen(read, p, w), ...(alsoCost(read, p, ctx).length && price.eur != null ? [t('askv.h.cost', { place, price: money(price.eur), basis: price.basis })] : [])],
    follow: followUps('trip', { place }, w), subject: p, writes: true,
  };
}

function aboutView(made, ctx, w) {
  const { read } = made;
  const { t, lang, byId } = ctx;
  const p = byId.get(read.place);
  if (!p) return landView(made, ctx, w);
  // "Porto in October" is a question about that month.
  if ((read.intent.facets.month || read.intent.monthRange) && monthsOf(p).length) return whenView(made, ctx, w);
  const place = nameOf(p, lang);
  const car = p.local_transport?.car_needed;
  const say = asksCar(read.q) && car != null ? t(car ? 'askv.h.car' : 'askv.h.nocar', { place })
    : `${place}, ${countryName(p.iso2, p.country || '', lang)}.`;
  return { type: 'about', say, cards: [townCard(p, ctx)], follow: followUps('about', { place }, w), subject: p, writes: true };
}

function planView(made, ctx, w) {
  const { facts, answer, read } = made;
  const { t, lang } = ctx;
  const route = facts.f.plan;
  const picks = facts.f.picks;
  if (!route || !picks.length) return findView(made, ctx, w);
  const nights = (id) => route.nights?.[id] || 0;
  return {
    type: 'plan',
    say: planLead(route, picks.map((p) => nameOf(p.dest, lang)), t),
    cards: picks.map((p) => {
      const n = nights(p.id);
      const words = n === 1 ? t('askv.nightOne') : t('askv.nights', { n });
      return townCard(p.dest, ctx, n ? { shown: words, spoken: words, word: true } : null);
    }),
    route: { stops: route.order.map((id) => ({ dest: id, nights: nights(id) })).filter((x) => x.nights > 0) },
    month: read.intent.facets.month || null,
    follow: followUps('plan', { place: nameOf(picks[0].dest, lang) }, w),
    subject: picks[0].dest, writes: true, notes: answer.notes,
  };
}

function budgetView({ facts, answer, read }, ctx, w) {
  const { f } = facts;
  if (!f.picks.length) {
    return { type: 'none', say: answer.lead, notes: answer.notes, follow: followUps('none', {}, w) };
  }
  const total = new Map(answer.picks.filter((p) => p.price).map((p) => [p.id, p.price]));
  return {
    type: 'budget', say: answer.lead,
    cards: f.picks.map((p) => {
      const sum = total.get(p.id)?.total;
      return townCard(p.dest, ctx, sum ? { shown: sum, spoken: ctx.t('askChat.groupTotal', { total: sum }) } : null);
    }),
    // What each total holds, closed until asked for.
    parts: f.picks.map((p) => ({ id: p.id, name: nameOf(p.dest, ctx.lang), ...(total.get(p.id) || { lines: [], unpriced: [] }) })).filter((x) => x.lines.length),
    list: { kind: 'places', state: null, n: null, facets: read.intent.facets },
    follow: followUps('budget', { facets: read.intent.facets }, w),
    subject: f.picks[0].dest, writes: true, notes: answer.notes,
  };
}

/**
 * A question that is not answered (E7, lib/ask/scope.js): one line, and
 * always a way on. A place Viantra lacks shows the nearest it has; one
 * outside Europe its flights, and three days in a covered neighbour.
 */
function scopeView(scope, ctx, w) {
  const { t, lang, byId, trip } = ctx;
  const near = (scope.nearest || []).map((x) => byId.get(x.id)).filter(Boolean);
  const say = scopeLine({ ...scope, nearest: near }, t);
  const others = followUps('none', {}, w);
  // One word may be a misspelt place: asked, with the question as it would then read, and no place shown.
  if (scope.kind === 'mean') {
    const p = byId.get(scope.id);
    const place = p ? nameOf(p, lang) : scope.place;
    return { type: 'none', say: t('askv.mean', { place }), follow: [scope.ask.replace(scope.place, () => place), ...others.slice(0, 1)] };
  }
  if (scope.kind === 'outside') {
    return {
      type: 'outside', say, notes: [t('askChat.outside.note')], place: scope.place, flights: !!trip?.origin,
      follow: near.length ? near.slice(0, 2).map((p) => t('askv.f.days', { place: nameOf(p, lang) })) : others.slice(0, 2),
    };
  }
  return { type: 'none', say, cards: near.map((p) => townCard(p, ctx)), follow: near.length ? [] : others };
}

/** The answer, opened by how a misspelt name was read, or by the place to go to for a sight. */
export function answerView(made, ctx) {
  const view = viewOf(made, ctx);
  const { t, lang, byId } = ctx;
  const slips = (made.read.readAs || []).map((x) => t('askv.readAs', { said: x.said, place: `${byId.get(x.id) ? nameOf(byId.get(x.id), lang) : x.city}${x.land ? `, ${countryName(byId.get(x.id)?.iso2, '', lang)}` : ''}` }));
  // Not when the name says it itself ("Colosseum of Rome").
  const sights = (made.read.sights || []).filter((x) => byId.get(x.id)).map((x) => ({ sight: x.said, place: nameOf(byId.get(x.id), lang) }))
    .filter((x) => !plain(x.sight).includes(plain(x.place).trim())).map((x) => t('askv.sightAt', x));
  // A name nothing could read is said under every answer, in place of the other words that were missed.
  const cant = made.item ? null : unreadNote(made.read, t, lang);
  const rest = (view.notes || []).filter((n) => !cant || n !== unknownNote(made.read.intent, t, lang));
  // A town's own answer says nothing of the ice rink that was asked for, unless this does. "The opera of Paris" is a sight, and answered.
  const lacks = made.read.scope || (made.read.unread || []).some((x) => x.includes(made.read.intent?.lacks)) || sights.some((x) => x.includes(made.read.intent?.lacks)) ? null : made.read.intent?.lacks;
  const it = made.read.intent;
  const asks = asksOf(it?.text || '');
  // Asked when, how long, what it costs or how to get there: that is what the answer gives.
  const said = lacks || made.read.scope || cant || made.item || asks.first || asks.practical || it?.budget?.days ? [] : missedWords(it?.text, it?.unknown, true, lang);
  const missing = lacks ? unknownNote({ unknown: [lacks] }, t) : ONE_TOWN.has(made.read.shape) && said.length ? missedNote(said, t, { text: it?.text, lang }) : null;
  const first = [...slips, ...sights, ...(cant ? [cant] : []), ...(missing && !(lacks ? rest.some((n) => n.includes(lacks)) : rest.includes(unknownNote(made.read.intent, t, lang)) || rest.includes(missing)) ? [missing] : [])];
  const notes = [...first, ...rest];
  // Beside a word that is named, "a part was not used" says nothing more.
  const part = t('gs.cantPart');
  const one = notes.includes(part) && notes.some((n) => n !== part && [cant, missing, unknownNote(it || {}, t, lang)].includes(n)) ? notes.filter((n) => n !== part) : [...new Set(notes)];
  return first.length || one.length !== (view.notes || []).length ? { ...view, notes: one } : view;
}

function viewOf(made, ctx) {
  const { read, item, facts, turn } = made;
  const { t } = ctx;
  const w = wordsOf(ctx);
  const none = (notes = []) => ({ type: 'none', say: t('askv.h.none'), notes, follow: followUps('none', {}, w) });
  if (read.scope?.talk) return talkView(read.scope.talk, { q: turn.q || read.q, at: turn.at, before: turn.before }, ctx);
  if (read.scope) return scopeView(read.scope, ctx, w);
  if (item) return itemView(item, ctx, w);
  if (read.lost) {
    // "Irving Berlin": the question read with Berlin is one tap away.
    const p = read.ask && ctx.byId.get(read.ask.id);
    const v = none();
    return p ? { ...v, follow: [String(turn.q || read.q).replace(read.ask.said, () => nameOf(p, ctx.lang)), ...v.follow.slice(0, 1)] } : v;
  }
  if (read.kind) return kindView(made, ctx, w);
  if (read.shape === 'style') return { type: 'style', say: t('askv.h.style'), follow: [] };
  const on = turn.on;
  if (on && !read.shape && !read.place) { const x = pageItem(on, ctx, w); if (x) return x; }
  const make = { versus: versusView, when: whenView, cost: costView, trip: tripView, about: aboutView, plan: planView, budget: budgetView, find: findView }[read.shape];
  if (make) return make(made, ctx, w) || none();
  // Nothing the rules read. The search by meaning may still know; words that
  // only look alike do not count as an answer.
  if (facts?.semantic || (facts?.dense && facts.f.picks.length && mayLookUp(read.q))) return findView(made, ctx, w);
  // "Can't search for 'how are you'" helps nobody: which word was missed is said of a travel question only.
  return none(mayLookUp(read.q) ? made.answer?.notes?.slice(0, 1) : []);
}

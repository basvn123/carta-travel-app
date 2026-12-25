/*
 * Ask Viantra, stage 3: an Intent and the retrieved passages become the facts
 * of an answer (T555). Pure, no React and no i18n: every number here comes
 * from code that already prices and filters Explore (guidedSearch.js
 * predicates, budgetSearch.js on tripTotal.js quoteTrip, cartaRoute.js),
 * so an answer can never disagree with the list it opens. compose.js turns
 * these facts into words; the model in stage 5 only rewords them.
 *
 *   answerFacts(intent, ctx) -> {
 *     type, facets, picks: [Pick], count, relaxed: [facet], notes: [key],
 *     budget?   the budget search ({query, fits, tight, over, priced})
 *     when?     {id, months: [MonthRow], best: [m], cheapest: [m]}
 *     compare?  [Pick]
 *     plan?     {order: [id], nights: {id: n}, days, km}
 *   }
 *   Pick = { id, dest, score, why: [Reason], month?: MonthRow, price?, km? , passages: [pid] }
 *   Reason = { k: 'vibe'|'month'|'warm'|'cost'|'quiet'|'nocar'|'near'|'nb'|'rating'|'fits', ... }
 *
 *   ctx: { rows, byId, guided, retrieved?: Map(destId -> {rank, pids}),
 *          price?: {lifestyle, stayTier, flights, bagKey}, today: Date,
 *          who?: {avoid: [], children, babies} }   who travels, as Explore's month filter reads it (E5)
 */
import {
  matchGuided, noCarOk, underOk, quietOk, monthOk, vibeScore, kmBetween, nbKm, NB_KM,
} from '../guidedSearch.js';
import { bandOf } from '../rating.js';
import { fit, qualityOf } from '../match.js';
import { shownAvoidHeat } from '../heatRisk.js';
import { budgetSearch, normalizeQuery, priceForBudget } from '../budgetSearch.js';
import { planRoute } from '../cartaRoute.js';
import { cheapestStayMonths } from '../costIndex.js';
import { SCALE, monthScore } from '../monthScore.js';
import { isOn } from '../flags.js';

/** Warm means a day high of at least this many degrees in the month. */
export const WARM_C = SCALE.warm_c;
/** How many picks an answer leads with, and how many it hands the model. */
export const PICKS = 6;
/** The weights of a find answer (shared out over what a question reads).
 *  Relevance is light on purpose: on the guided GOLDEN set recall@10 is 48
 *  of 86 with the rules alone, 50 with relevance at 0.1 and 47 at 0.35
 *  (T554 sweep), since the vibe scores already carry facet questions; the
 *  dense half earns its place on free text and in the written answer. */
export const W = { rel: 0.1, vibe: 0.25, month: 0.1, rating: 0.15, fit: 0.15 };
/** How a find answer uses the retrieved order (T1141, ROADMAP E2).
 *  mode 'rrf': the rules order (rankScore without relevance) and the
 *  retrieved order are fused by reciprocal rank, 1/(k+rules rank) +
 *  w/(k+retrieved rank), the retrieved rank counted among the places that
 *  pass the question's filters (a place 40th in Europe can be the best
 *  lake in Italy). Chosen on the E1 set (k 5 to 20 and w 0.3 to 0.7 all
 *  beat the rules; k 10, w 0.5 in the middle): bm25 recall@10 0.569 to
 *  0.576, MRR 0.802 to 0.838, nDCG@10 0.596 to 0.611, both halves of the
 *  set up. mode 'score' is the T554 way, W.rel times 1 / (1 + rank / scale),
 *  which with the English BM25 query fell under the rules at every weight. */
export const REL = { scale: 10, local: true, mode: 'rrf', k: 10, w: 0.5 };

/** The rank of each retrieved place among the candidates, best first. */
export function localRanks(cands, retrieved) {
  const seen = cands.filter((p) => retrieved.has(p.id)).sort((a, b) => retrieved.get(a.id).rank - retrieved.get(b.id).rank);
  return new Map(seen.map((p, i) => [p.id, i]));
}
// T766: fame left the ranking (rating v5 folds recognition into the score);
// its weight is the traveller's fit (lib/match.js), which counts only when
// the traveller has a taste, so Ask and Explore order places alike.
const fitOf = (p, ctx, month) => (ctx.taste ? fit(ctx.taste, p.taste, month, { avoidHeat: shownAvoidHeat(ctx.who), place: p }) : null);

/** Who travels, for the month: the children a question names count before the ones in the settings. */
const whoOf = (intent, ctx) => ({ ...ctx.who, children: intent.budget?.children || ctx.who?.children || 0 });

/** One month of a place, from climate.m: [day high, night low, rain mm, score]. */
export function monthRow(dest, m) {
  const r = dest?.climate?.m?.[m - 1];
  if (!r) return null;
  return { m, high: r[0], low: r[1], rain: r[2], score: r[3], best: (dest.climate.best || []).includes(m) };
}

const warmOk = (m) => (p) => {
  const r = monthRow(p, m);
  return r != null && r.high >= WARM_C;
};

/** The months a question is about: one month, a season, or none. */
export function monthsOf(intent) {
  if (intent.facets.month) return [intent.facets.month];
  if (intent.monthRange) return intent.monthRange;
  return [];
}

/**
 * The predicate of an Intent's facets, the same filters Explore applies,
 * plus `warm` and a season. `skip` names facets left out when the strict
 * answer is too thin (see relaxOrder).
 */
export function predicateOf(intent, ctx, skip = new Set()) {
  const f = intent.facets;
  const months = monthsOf(intent);
  const who = whoOf(intent, ctx);
  const nearRow = f.near ? ctx.byId.get(f.near) : null;
  const gctx = { guided: ctx.guided, nearRow };
  const g = {
    vibe: skip.has('vibe') ? null : f.vibe,
    area: f.area, near: f.near, nb: skip.has('nb') ? null : f.nb,
  };
  return (p) => {
    if (f.country && p.iso2 !== f.country) return false;
    if (!skip.has('month') && months.length && !months.some((m) => monthOk(m, who)(p))) return false;
    if (!skip.has('warm') && f.warm) {
      const ms = months.length ? months : [((ctx.today || new Date()).getMonth() + 1) % 12 + 1];
      if (!ms.some((m) => warmOk(m)(p))) return false;
    }
    if (!skip.has('budget') && f.budget && !underOk(f.budget)(p)) return false;
    if (!skip.has('nocar') && f.nocar && !noCarOk(p)) return false;
    if (!skip.has('quiet') && f.quiet && !quietOk(p)) return false;
    return matchGuided(p, g, gctx);
  };
}

// When the strict answer holds fewer than three places, loosen in this
// order and say so: the crowd flag, the day budget, warm, the month (its
// weather still shows on each place), then the close-by extras ("seaside"
// is the heart of a question more often than its month), then the vibe.
const RELAX = ['quiet', 'budget', 'warm', 'month', 'nb', 'nocar', 'vibe'];
// A question that asks for warm puts the warmth first (T571): "warm in
// November" keeps the places over WARM_C that month and lets go of the
// month's best list instead, which in November held almost none of them.
const RELAX_WARM = ['quiet', 'budget', 'month', 'warm', 'nb', 'nocar', 'vibe'];

function rankScore(p, intent, ctx, months) {
  const f = intent.facets;
  const hit = ctx.retrieved?.get(p.id);
  const r = hit ? (REL.local && ctx.localRank ? ctx.localRank.get(p.id) : hit.rank) : null;
  const rel = r != null ? 1 / (1 + r / REL.scale) : 0;
  const vibe = f.vibe ? vibeScore(ctx.guided, p.id, f.vibe) / 100 : 0;
  // E5: the month's score for the place; the old comfort figure puts every ski town last in January.
  const ms = months.map((m) => (isOn('E5') ? monthScore(p, m, whoOf(intent, ctx)) : (monthRow(p, m)?.score ?? 0) / 100) ?? 0);
  const month = ms.length ? Math.max(...ms) : 0;
  const rating = (qualityOf(p) ?? 0) / 10;
  const fv = fitOf(p, ctx, months[0] || null);
  // A weight with nothing to read is shared out over the others.
  const parts = [[W.rel, rel, !!ctx.retrieved], [W.vibe, vibe, !!f.vibe], [W.month, month, ms.length > 0],
    [W.rating, rating, true], [W.fit, fv?.F ?? 0, !!fv]];
  const on = parts.filter(([, , live]) => live);
  const sum = on.reduce((s, [w]) => s + w, 0) || 1;
  let s = on.reduce((acc, [w, v]) => acc + (w / sum) * v, 0);
  if (f.sort === 'cost' && p.cost?.dayEur != null) s = 1 / (1 + p.cost.dayEur / 50);
  if (f.near) {
    const near = ctx.byId.get(f.near);
    if (near) s = s * 0.5 + 0.5 / (1 + kmBetween(p, near) / 15);
  }
  const start = overlandStart(intent, ctx);
  if (start) s = s * 0.5 + 0.5 / (1 + kmBetween(p, start) / OVERLAND_HALF);
  return s;
}

/** The month a pick speaks about: the first asked month that is good there, else the first asked. */
function monthFor(p, intent, ctx) {
  const months = monthsOf(intent);
  const who = whoOf(intent, ctx);
  return months.find((x) => monthOk(x, who)(p)) || months[0];
}

/** The facts a pick shows: each a thing the question asked for, read from the data. */
export function reasonsFor(p, intent, ctx) {
  const f = intent.facets;
  const out = [];
  if (f.near) {
    const near = ctx.byId.get(f.near);
    if (near) out.push({ k: 'near', km: Math.round(kmBetween(p, near) * 10) / 10, place: near.city });
  }
  if (f.vibe) out.push({ k: 'vibe', vibe: f.vibe, score: vibeScore(ctx.guided, p.id, f.vibe) });
  for (const kind of f.nb || []) {
    const d = nbKm(ctx.guided, p.id, kind);
    if (d != null && d <= NB_KM[kind]) out.push({ k: 'nb', kind, km: d });
  }
  const m = monthFor(p, intent, ctx);
  const row = m ? monthRow(p, m) : null;
  if (row) out.push({ k: f.warm ? 'warm' : 'month', ...row });
  if (p.cost?.dayEur != null) out.push({ k: 'cost', dayEur: Math.round(p.cost.dayEur), est: p.cost.stayLevel !== 'measured' });
  if (f.quiet && quietOk(p)) out.push({ k: 'quiet' });
  if (f.nocar && noCarOk(p)) out.push({ k: 'nocar', transit: p.local_transport?.transit_quality });
  if (p.rating?.score != null) out.push({ k: 'rating', score: p.rating.score, band: bandOf(p.rating) });
  return out;
}

function pickOf(p, intent, ctx, score) {
  const m = monthFor(p, intent, ctx);
  return {
    id: p.id,
    dest: p,
    score,
    why: reasonsFor(p, intent, ctx),
    month: m ? monthRow(p, m) : null,
    passages: ctx.retrieved?.get(p.id)?.pids || [],
  };
}

/** The full catalogue record of a row when the caller holds one (price.dests). */
const fullOf = (ctx) => (p) => ctx.price?.dests?.[p.id] || p;

/** Two rows that read as one place: two airports of one city, or within 3 km. */
export function samePlace(a, b) {
  const city = (p) => String(p.city || '').replace(/\s*\(.*\)$/, '');
  return (a.iso2 === b.iso2 && city(a) === city(b)) || kmBetween(a, b) < 3;
}

/** As far as a day over land goes, and how fast a place further on counts less. */
const OVERLAND_KM = 500;
const OVERLAND_HALF = 150;
/** Where a train or a car starts, when nothing says where to. */
function overlandStart(intent, ctx) {
  const { facets: f, budget = {} } = intent;
  if (!['public', 'car'].includes(budget?.mode) || !budget.origin || f.near || f.area || f.country) return null;
  return ctx.byId.get(budget.origin) || null;
}

/** A find or near answer: filter, loosen if thin, rank, keep places apart. */
export function findFacts(intent, ctx, n = PICKS) {
  const months = monthsOf(intent);
  const skip = new Set();
  let pred = predicateOf(intent, ctx, skip);
  let hits = ctx.rows.filter(pred);
  const relaxed = [];
  for (const k of intent.facets.warm ? RELAX_WARM : RELAX) {
    if (hits.length >= 3) break;
    const f = intent.facets;
    const present = k === 'month' ? months.length > 0 : k === 'nb' ? !!f.nb?.length : !!f[k];
    if (!present) continue;
    skip.add(k);
    relaxed.push(k);
    pred = predicateOf(intent, ctx, skip);
    hits = ctx.rows.filter(pred);
  }
  // "By train from Utrecht to the sea": the coasts a train reaches, the closest first, before Corfu.
  const start = overlandStart(intent, ctx);
  const reach = start ? hits.filter((p) => p.id !== start.id && kmBetween(p, start) <= OVERLAND_KM) : [];
  if (reach.length >= 3) hits = reach;
  let scored;
  if (ctx.retrieved && REL.mode === 'rrf') {
    // The rules order and the retrieved order, fused by reciprocal rank.
    const rules = hits.map((p) => [p, rankScore(p, intent, { ...ctx, retrieved: null }, months)]).sort((a, b) => b[1] - a[1]);
    const local = localRanks(hits, ctx.retrieved);
    scored = rules.map(([p], i) => [p, 1 / (REL.k + i + 1) + (local.has(p.id) ? REL.w / (REL.k + local.get(p.id) + 1) : 0)])
      .sort((a, b) => b[1] - a[1]);
  } else {
    const rctx = ctx.retrieved ? { ...ctx, localRank: localRanks(hits, ctx.retrieved) } : ctx;
    scored = hits.map((p) => [p, rankScore(p, intent, rctx, months)]).sort((a, b) => b[1] - a[1]);
  }
  const picks = [];
  for (const [p, s] of scored) {
    if (picks.length >= n) break;
    if (picks.some((q) => samePlace(q.dest, p))) continue;
    picks.push(pickOf(p, intent, ctx, s));
  }
  return { picks, count: hits.length, relaxed };
}

/** The total-budget answer: budgetSearch over the places the facets allow. */
export function budgetFacts(intent, ctx) {
  const b = intent.budget;
  const month = intent.facets.month || (intent.monthRange ? intent.monthRange[0] : null);
  const q = normalizeQuery({ budget: b.total, adults: b.adults, children: b.children, days: b.days, month, mode: b.mode }, ctx.today);
  // Only the facets narrow the places here; the money is the search's own.
  const narrowed = { ...intent, facets: { ...intent.facets, budget: undefined, month: undefined }, monthRange: null };
  const pred = predicateOf(narrowed, ctx);
  // Explore's rows are the list's slim records; the price engine reads the
  // full ones (beds, food basket), as the budget card did (T506).
  const dests = ctx.rows.filter(pred).map(fullOf(ctx));
  const result = budgetSearch(dests, q, ctx.price || {}, ctx.today);
  for (const r of [...result.fits, ...result.tight]) r.dest = ctx.byId.get(r.id) || r.dest;
  // In season first, then the vibe asked for ("beach and food" leads with
  // food), then the Score; from a home town by train, bus or car, every
  // 300 km away costs a point, since getting there is not priced yet.
  // The home town the question names, else the traveller's own origin.
  const originId = b.origin || ctx.price?.origin || null;
  const origin = originId && q.mode !== 'fly' ? ctx.byId.get(originId) : null;
  const key = (r) => (intent.facets.vibe ? vibeScore(ctx.guided, r.id, intent.facets.vibe) / 10 : 0)
    + (r.score ?? 0) + (fitOf(r.dest, ctx, q.month)?.F ?? 0) * 2 - (origin ? kmBetween(origin, r.dest) / 300 : 0);
  // A total over the budget never stands under "fits": the places that only
  // fit by spending the buffer show when nothing fits with it.
  const ranked = [...(result.fits.length ? result.fits : result.tight)]
    .filter((r) => !origin || r.id !== origin.id)
    .sort((a, b) => (Number(b.inSeason) - Number(a.inSeason)) || (key(b) - key(a)));
  const kept = [];
  const keep = (list) => {
    for (const r of list) {
      if (kept.length >= (ctx.limit || PICKS)) break;
      if (!kept.some((k) => samePlace(k.dest, r.dest))) kept.push(r);
    }
  };
  keep(ranked);
  // Nothing fits: the places that come nearest, cheapest first, each with its
  // own total. The lead still says that none fits.
  if (!kept.length && b.total) {
    keep(dests.map((d) => { const p = priceForBudget(d, q, ctx.price || {}); return p && p.complete !== false ? { ...p, id: d.id, left: b.total - p.total, score: d.rating?.score ?? null, dest: ctx.byId.get(d.id) || d } : null; })
      .filter((r) => r && r.total > 0 && r.id !== origin?.id).sort((a, c) => a.total - c.total));
  }
  const picks = kept.map((r) => ({
    ...pickOf(r.dest, { ...intent, facets: { ...intent.facets, month: q.month } }, ctx, r.score ?? 0),
    price: r,
  }));
  return { picks, count: result.fits.length, budget: result, query: q, relaxed: [] };
}

/** A when answer: the twelve months of one place, its best and cheapest. */
export function whenFacts(intent, ctx) {
  const p = ctx.byId.get(intent.places[0]);
  if (!p) return { picks: [], count: 0, relaxed: [], notes: ['noPlace'] };
  const months = [];
  for (let m = 1; m <= 12; m++) { const r = monthRow(p, m); if (r) months.push(r); }
  let cheapest = null;
  try { cheapest = cheapestStayMonths(p) || null; } catch { cheapest = null; }
  const notes = [];
  if (intent.facets.quiet) notes.push(p.crowding?.tier ? 'crowdYearly' : 'noCrowd');
  return {
    picks: [pickOf(p, intent, ctx, 1)],
    count: 1,
    relaxed: [],
    when: { id: p.id, months, best: p.climate?.best || [], cheapest },
    notes,
  };
}

/** An about answer: one place, in the month asked about when there is one. */
export function aboutFacts(intent, ctx) {
  const p = ctx.byId.get(intent.places[0]);
  if (!p) return { picks: [], count: 0, relaxed: [], notes: ['noPlace'] };
  const pick = pickOf(p, intent, ctx, 1);
  pick.facts = {
    nocar: !p.local_transport?.car_needed,
    transit: p.local_transport?.transit_quality || null,
    crowd: p.crowding?.tier || null,
    best: p.climate?.best || [],
    blurb: p.blurb || null,
  };
  return { picks: [pick], count: 1, relaxed: [] };
}

/** A compare answer: the same facts for each place, side by side. */
export function compareFacts(intent, ctx) {
  const picks = intent.compare.map((id) => ctx.byId.get(id)).filter(Boolean)
    .map((p) => {
      const pick = pickOf(p, intent, ctx, 0);
      if (intent.budget.days) {
        const q = normalizeQuery({ budget: 1, adults: intent.budget.adults, days: intent.budget.days, month: intent.facets.month }, ctx.today);
        pick.price = priceForBudget(fullOf(ctx)(p), q, ctx.price || {});
      }
      return pick;
    });
  return { picks, count: picks.length, relaxed: [], compare: picks };
}

/** How far from a named place the other stops of its trip may lie. */
const NEAR_STOP_KM = 200;
/** A plan answer: the places named, or the best for the question, routed with nights. */
export function planFacts(intent, ctx) {
  const days = intent.budget.days || 7;
  const stops = days <= 3 ? 1 : days <= 5 ? 2 : days <= 8 ? 3 : days <= 12 ? 4 : 5;
  const named = [...new Set(intent.places || [])].map((id) => ctx.byId.get(id)).filter(Boolean);
  // The place that is named leads; its other stops are near it, not the best of Europe.
  const around = named.length === 1 ? { ...ctx, rows: ctx.rows.filter((p) => kmBetween(p, named[0]) <= NEAR_STOP_KM) } : ctx;
  const base = named.length > 1 ? { picks: [], count: named.length, relaxed: [] }
    : findFacts({ ...intent, type: 'find' }, around, stops * 3);
  // Stops at least 20 km apart, so a plan is a route, not one town twice.
  const chosen = [];
  for (const pick of base.picks) {
    if (chosen.length >= stops) break;
    if (chosen.some((c) => kmBetween(c.dest, pick.dest) < 20)) continue;
    chosen.push(pick);
  }
  if (named.length > 1) chosen.push(...named.map((p) => pickOf(p, intent, ctx, 1)));
  else if (named.length) {
    const rest = chosen.filter((c) => c.id !== named[0].id && kmBetween(c.dest, named[0]) >= 20);
    chosen.splice(0, chosen.length, pickOf(named[0], intent, ctx, 1), ...rest);
    chosen.length = Math.min(chosen.length, stops);
  }
  const ids = chosen.map((c) => c.id);
  const destinations = Object.fromEntries(chosen.map((c) => [c.id, c.dest]));
  let plan = null;
  if (ids.length) {
    const r = planRoute({ ids, destinations, totalNights: Math.max(1, days - 1) });
    plan = { order: r.order, nights: r.nights, days, km: Math.round(r.km || 0) };
  }
  // Two towns in two days are one night: the one without a night was named all the same.
  const order = plan ? [...plan.order, ...(named.length > 1 ? ids.filter((id) => !plan.order.includes(id)) : [])] : ids;
  return {
    picks: order.map((id) => chosen.find((c) => c.id === id)).filter(Boolean),
    count: base.count,
    relaxed: base.relaxed,
    plan,
  };
}

/** The facts of one answer, by the question's type. */
export function answerFacts(intent, ctx) {
  const run = {
    find: findFacts, near: findFacts, budget: budgetFacts, when: whenFacts,
    about: aboutFacts, compare: compareFacts, plan: planFacts,
  }[intent.type] || findFacts;
  const out = intent.type === 'find' || intent.type === 'near' ? findFacts(intent, ctx, ctx.limit || PICKS) : run(intent, ctx);
  const notes = [...(out.notes || [])];
  if (intent.unknown?.length) notes.push('unknown');
  if (intent.type === 'budget' && intent.budget.mode !== 'fly') notes.push('thereUnpriced');
  return { type: intent.type, facets: intent.facets, ...out, notes };
}

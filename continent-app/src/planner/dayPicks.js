/**
 * Viantra's own days (E8, rows I-1, I-2, I-10, I-12): the best places that make
 * a day somebody can really have.
 *
 * The old draft (dayDraft.js draftDays) seeded each day on the place furthest
 * from the days before it, so day 2 of Barcelona was a stadium, and it never
 * looked at the clock. Here a day is built from what is worth seeing near the
 * door, and every place is tried on the day before it is kept: dayCheck.js has
 * to find it open, reachable and in time. Better a short day than a wrong one.
 *
 *   pickDays         one list of places a day, from the straight lines (no network)
 *   settleDays       the same lists after the real footpaths: what no longer fits is taken off
 *
 * Both speak in ORIGINAL INDICES into the town's list, like draftDays.
 * Deterministic: the same input gives the same days.
 */
import { DAY, DAY_END_MIN, DAY_START_MIN, paceOf } from './daySchedule.js';
import { dayLegs, returnLegFor, startsWithRide, stayLegFor, clockDay } from './dayClock.js';
import { dayCheck, hasDoor, notAPlace, stopKey } from '../lib/dayCheck.js';
import { dateParts, hoursOn, openFor } from '../lib/openHours.js';
import { kmBetween, walkOrder } from '../lib/daySpread.js';
import {
  draftScore, isCommercialNoisePoi, isTownNamed, isTransportInfraPoi, itemDwell, kindMatchesInterests,
} from './dayDraft.js';

// What a kilometre from the door costs a place, on the scale of draftScore (0 to 6):
// ten minutes' walk is free, a place 10 km out has to be a real must-see.
const NEAR_KM = 1;
const KM_COST = 0.25;
// The same between a place and the rest of its day, so a day stays in one area.
const SPREAD_COST = 0.6;
// The guess is a straight line; the real streets often add a few minutes.
const PLAN_SLACK_MIN = 20;
// Under this a place carries no evidence at all (an unliked pool, an unrated pin).
const MIN_SCORE = 0.9;
// The kinds the traveller asked for come first; the town's best of the rest fills up.
const LIKED_FIRST = 2;
const FLOOR_WORTH = 0.1;
// Tried a day, best first. Past this a small town has nothing left that fits.
const TRIES = 40;

// A summit or a dive is a day of its own with its own kit, and nothing here knows the climb:
// four 3,600 m tops once made one "day" at Trift. Walks and peaks have their own pages.
const OWN_DAY = new Set(['Peak', 'Glacier', 'Climbing', 'Diving', 'Rafting', 'Skiing', 'Golf', 'Trail', 'Hiking']);
// Days are tried from a few starting places, and the one with the most to see is kept.
const SEEDS = 4;

// Closer than this two entries stand on one spot.
const ONE_SPOT_KM = 0.06;

const placed = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon);

const LIKE_A_MUSEUM = /\b(museums?|museo|museu|mus[eé]e|muzeum|muzeul|muzej|galler(?:y|ia)|galerie|pinacoteca)\b/i;
// When a door of this kind is usually open: the share of places open at all on a weekday,
// a Monday and a Sunday, and of those the share that takes an hour's visit starting at each
// HOUR_MARK. Counted 2026-12-24 over the opening hours in OpenStreetMap, four seasons:
// 26,275 museums and galleries, 4,807 places of worship, 2,870 castles and ruins, 2,576 zoos
// and theme parks, 6,675 other sights.
const HOUR_MARKS = [570, 600, 630, 660, 750, 840, 930, 990, 1050];
const USUAL_HOURS = {
  museum: { day: 0.82, mon: 0.38, sun: 0.69, hour: [0.28, 0.68, 0.7, 0.82, 0.77, 0.88, 0.81, 0.54, 0.24] },
  church: { day: 0.79, mon: 0.71, sun: 0.82, hour: [0.71, 0.85, 0.86, 0.89, 0.79, 0.8, 0.75, 0.64, 0.51] },
  castle: { day: 0.91, mon: 0.78, sun: 0.89, hour: [0.81, 0.94, 0.95, 0.97, 0.93, 0.95, 0.91, 0.83, 0.71] },
  zoo: { day: 0.88, mon: 0.76, sun: 0.89, hour: [0.46, 0.84, 0.85, 0.9, 0.91, 0.96, 0.9, 0.75, 0.53] },
  other: { day: 0.9, mon: 0.81, sun: 0.86, hour: [0.71, 0.89, 0.9, 0.94, 0.92, 0.94, 0.9, 0.79, 0.65] },
};
const HOURS_LIKE = {
  Museum: 'museum', Church: 'church', Cathedral: 'church', Chapel: 'church', Monastery: 'church', Abbey: 'church', Synagogue: 'church', Mosque: 'church',
  Castle: 'castle', Palace: 'castle', Fort: 'castle', Fortress: 'castle', Tower: 'castle', Ruins: 'castle', Zoo: 'zoo', Aquarium: 'zoo', 'Theme park': 'zoo',
};
const usualHours = (item) => USUAL_HOURS[LIKE_A_MUSEUM.test(item?.name || '') ? 'museum' : HOURS_LIKE[item?.kind] || 'other'];

/** The day end the draft aims at: home before dinner, earlier with a small child. */
export const homeTarget = (party) => (party?.smallChild ? DAY_END_MIN - 60 : DAY_END_MIN);

/**
 * How likely the door is open for this visit. Hours we have settle it: 1 or 0.
 * Without them the kind's usual hours are the best guess, and most museums are
 * still shut at half past nine and stay shut on Monday. It only moves a place in
 * the ranking and in the day; it is never shown and never called open or closed.
 * Without a time it is the chance the door opens at all that day.
 */
export function openChance(item, iso, fromMin = null, toMin = fromMin + 60) {
  if (item?.hours) {
    const state = fromMin == null ? hoursOn(item.hours, iso).state : openFor(item.hours, iso, fromMin, toMin);
    if (state !== 'unknown') return state === 'open' ? 1 : 0;
  }
  if (!hasDoor(item)) return 1;
  const odds = usualHours(item);
  const date = dateParts(iso);
  const day = !date ? odds.day : date.weekday === 0 ? odds.mon : date.weekday === 6 ? odds.sun : odds.day;
  const at = (min) => {
    const k = HOUR_MARKS.findIndex((m) => min <= m);
    if (k <= 0) return odds.hour[k < 0 ? HOUR_MARKS.length - 1 : 0];
    const part = (min - HOUR_MARKS[k - 1]) / (HOUR_MARKS[k] - HOUR_MARKS[k - 1]);
    return odds.hour[k - 1] + (odds.hour[k] - odds.hour[k - 1]) * part;
  };
  return fromMin == null ? day : day * at(fromMin);
}

/** One day from its places: legs, times, verdict. `route` is routeDay()'s answer or null. */
export function planOf(list, { stay = null, party = {}, startMin = DAY_START_MIN, dwell = itemDwell, date = null, town = null, route = null, road = null }) {
  const legs = dayLegs(list, route, party);
  const first = list[0];
  const last = list[list.length - 1];
  const stayLeg = stayLegFor({ stay, first, route, road, party });
  const returnLeg = returnLegFor({ stay, last, stayLeg, party });
  const clock = clockDay({
    items: list, legMin: (i) => legs[i]?.min ?? null, dwellMin: dwell,
    stayLegMin: stayLeg?.min || 0, returnLegMin: returnLeg?.min || 0, startMin,
  });
  const check = dayCheck({
    date, startMin, stay,
    stops: list.map((it, i) => ({
      name: it.name, kind: it.kind, lat: it.lat, lon: it.lon, heritage: it.heritage, desc: it.desc, hours: it.hours,
      arriveMin: clock.rows[i].arriveMin, departMin: clock.rows[i].departMin,
    })),
    legs: legs.slice(0, -1), stayLeg, returnLeg,
  }, { party: { size: party.groupSize, stepFree: party.stepFree, kidAges: party.smallChild ? [4] : [] }, town, endBy: homeTarget(party) });
  return { legs, stayLeg, returnLeg, clock, check };
}

const HARD_WARN = new Set(['leg_too_far', 'walk_total', 'lunch_late']);
const troubles = (check) => check.issues.filter((x) => x.level === 'fail' || HARD_WARN.has(x.code));

// A kilometre more on foot against one door that is likely shut.
const DOOR_KM = 4;
const orderCost = (order, plan, items, ctx) => troubles(plan.check).length * 100
  + plan.legs.reduce((sum, l) => sum + (l && !l.mode ? l.km : 0), 0) + (plan.stayLeg?.ride ? 0 : plan.stayLeg?.km || 0)
  + DOOR_KM * order.reduce((sum, id, i) => sum + 1 - openChance(items[id], ctx.date, plan.clock.rows[i].arriveMin, plan.clock.rows[i].departMin), 0);

/**
 * The order to visit in: the shortest walk from the door, unless another order
 * reaches more doors while they are open. `thorough` weighs the doors even when
 * the shortest walk has no trouble; the draft does that once a day is full.
 */
function bestOrder(ids, items, ctx, thorough = false) {
  const pts = ids.map((i) => items[i]);
  const path = walkOrder(pts, ctx.stay).map((k) => ids[k]);
  const look = (order) => planOf(order.map((i) => items[i]), ctx);
  const plan = look(path);
  if (ids.length < 2 || (!thorough && !troubles(plan.check).length)) return { order: path, plan };
  const tries = [[...path].reverse()];
  // One stop moved to another place in the day is enough to reach most doors in time.
  path.forEach((id, from) => path.forEach((_, to) => {
    if (from === to) return;
    const next = path.filter((x) => x !== id);
    next.splice(to, 0, id);
    tries.push(next);
  }));
  let best = { order: path, plan, cost: orderCost(path, plan, items, ctx) };
  for (const order of tries) {
    const p = look(order);
    const cost = orderCost(order, p, items, ctx);
    if (cost < best.cost - 1e-9) best = { order, plan: p, cost };
  }
  return best;
}

/**
 * items        the town's list
 * numDays      how many days to fill
 * interests    Set of interest keys
 * eligibleIdx  indices that may be used, or null
 * stopsMax     the most stops a day
 * factor       the visit pace (itemDwell)
 * stay         where the day starts and ends ({ lat, lon }); the town centre when unknown
 * dates        ISO dates of the days, or [] when unknown
 * party        { groupSize, smallChild, stepFree }
 *
 * Returns `numDays` lists of indices, in visiting order. A day nothing fits on is [].
 */
export function pickDays({
  items, numDays = 1, interests = new Set(), eligibleIdx = null, stopsMax = 6, factor = 1,
  stay = null, dates = [], startMin = DAY_START_MIN, party = {}, town = null, avoid = null,
}) {
  const most = Math.max(2, party.smallChild ? Math.min(stopsMax, 4) : stopsMax);
  const dwell = (it) => itemDwell(it, factor);
  const month = dateParts(dates[0])?.month ?? null;
  const pool = (items || []).map((item, idx) => ({ item, idx }))
    .filter(({ item, idx }) => placed(item) && (!eligibleIdx || eligibleIdx.has(idx)) && !avoid?.has(idx)
      && !isTransportInfraPoi(item) && !isCommercialNoisePoi(item) && !isTownNamed(item, town)
      && !item.dup && !item.noise && !OWN_DAY.has(item.kind) && !notAPlace(item, { town, month }));
  const ranked = pool.map((c) => ({ ...c, liked: kindMatchesInterests(c.item.kind, interests), score: draftScore(c.item, interests) }))
    // Distance ranks, it does not rule out: a village's only castle may be 8 km away.
    .map((c) => ({ ...c, worth: Math.max(FLOOR_WORTH, c.score - Math.max(0, (stay ? kmBetween(stay, c.item) : 0) - NEAR_KM) * KM_COST) }));
  const worth = ranked.filter((c) => c.score > MIN_SCORE);

  const used = new Set();
  const days = [];
  const ctxOf = (d) => ({ stay, party, startMin, dwell, town, date: dates[d] || null });
  const draft = (from, ctx) => {
    const free = from.filter((c) => !used.has(c.idx))
      .map((c) => ({ ...c, value: c.worth * openChance(c.item, ctx.date) }))
      .sort((a, b) => (b.liked - a.liked) || (b.value - a.value) || (a.idx - b.idx));
    let day = { order: [], sum: 0 };
    let tried = 0;
    for (const seed of free) {
      if (tried >= SEEDS) break;
      const built = growDay(seed, free, { items, most, ctx, party });
      if (!built) continue;
      tried += 1;
      if (built.sum > day.sum) day = built;
      if (tried === 1 && built.order.length >= most) break;
    }
    return day.order.length ? bestOrder(day.order, items, ctx, true).order : [];
  };
  for (let d = 0; d < numDays; d += 1) {
    const ctx = ctxOf(d);
    let order = draft(worth, ctx);
    // The beach of a beach village has no rating at all; it still beats an empty day.
    if (!order.length) order = draft(ranked, ctx);
    order.forEach((i) => ranked.forEach((c) => { if (sameSight(items[i], c.item, town)) used.add(c.idx); }));
    days.push(order);
  }
  return shareOut(days, items, ctxOf);
}

/** Three days where there is one day to see: a full day gives its second half to an empty one. */
function shareOut(days, items, ctxOf) {
  const out = [...days];
  for (let d = 0; d < out.length; d += 1) {
    if (out[d].length) continue;
    const from = out.reduce((a, day, i) => (day.length > out[a].length ? i : a), 0);
    if (out[from].length < 2) break;
    const cut = Math.ceil(out[from].length / 2);
    const halves = [out[from].slice(0, cut), out[from].slice(cut)].map((ids, k) => bestOrder(ids, items, ctxOf(k ? d : from), true));
    if (halves.some((h) => troubles(h.plan.check).length)) break;
    out[from] = halves[0].order;
    out[d] = halves[1].order;
  }
  return out;
}

const wordsOf = (name, town) => new Set(String(name || '').toLowerCase().split(/[^\p{L}\p{N}]+/u)
  .filter((w) => w.length > 2 && !String(town || '').toLowerCase().includes(w)));

/** One sight under two entries: the same article, the same name close by, or on one spot with most words shared. */
function sameSight(a, b, town = null) {
  if (a === b || (a.wiki && a.wiki === b.wiki)) return true;
  // One name twice in a plan reads as a repeat, even when they are two chapels of one saint.
  if (stopKey({ name: a.name }) === stopKey({ name: b.name })) return true;
  if (!(kmBetween(a, b) < ONE_SPOT_KM)) return false;
  const [x, y] = [wordsOf(a.name, town), wordsOf(b.name, town)];
  const both = [...x].filter((w) => y.has(w)).length;
  return both > 0 && both >= Math.min(x.size, y.size) / 2;
}

/** One day around a starting place: the next best near it, as long as the whole day still works. */
function growDay(seed, free, { items, most, ctx, party }) {
  const reachKm = DAY.maxWalkKm[paceOf(party)] * 0.85;
  const works = (next) => next && !troubles(next.plan.check).length
    && next.plan.clock.homeMin <= homeTarget(party) - PLAN_SLACK_MIN;
  let now = bestOrder([seed.idx], items, ctx);
  if (!works(now)) return null;
  let sum = seed.value;
  const failed = new Set([seed.idx]);
  for (let n = 0; n < TRIES && now.order.length < most; n += 1) {
    let best = null;
    for (const c of free) {
      if (failed.has(c.idx) || now.order.some((i) => sameSight(items[i], c.item, ctx.town))) continue;
      const nearKm = Math.min(...now.order.map((i) => kmBetween(items[i], c.item)));
      // Too far to walk from every stop so far; it may still be the start of another day.
      if (nearKm * DAY.streetFactor > reachKm) continue;
      const value = c.value + (c.liked ? LIKED_FIRST : 0) - nearKm * SPREAD_COST;
      if (!best || value > best.value) best = { c, value };
    }
    if (!best) break;
    failed.add(best.c.idx);
    const next = bestOrder([...now.order, best.c.idx], items, ctx);
    if (works(next)) { now = next; sum += best.c.value; }
  }
  return { order: now.order, sum };
}

// Between two stops of a drafted day the footpath has to be there: a bus nobody has
// looked up is an answer for a day the traveller made, not for one we propose. From the
// door a ride is fine, as long as the place can be reached at all.
const NO_WALK = new Set(['unrouted', 'unreachable', 'detour', 'far']);
const NO_WAY = new Set(['unrouted', 'unreachable']);

/** The stop to take off for one trouble: the one it names, else the weakest link of the day. */
function culprit(issue, order, items, ctx, interests) {
  if (issue.stop != null && issue.code !== 'ends_late') return issue.stop;
  const weight = order.map((idx) => draftScore(items[idx], interests));
  let among = order.map((_, i) => i);
  if (issue.leg != null) among = [issue.leg, issue.leg + 1];
  else if (['leg_too_far', 'leg_unreachable', 'leg_too_short'].includes(issue.code)) among = [0, order.length - 1];
  // Of two equals the last of the day goes: without the middle one the same gap stays.
  return among.reduce((a, b) => (weight[b] < weight[a] || (weight[b] === weight[a] && b === order.length - 1) ? b : a));
}

/**
 * The drafted days on the real footpaths. Every day is routed (the screen asks
 * for the same route a moment later, so this costs no extra request), checked,
 * and a stop that turns out shut, unreachable or too much is taken off.
 *
 *   routeOf(points, { start, startsAtStart })  routeDay, injected so this runs offline
 *   roadOf(a, b)   a looked-up drive for a first hop past walking range, or null
 */
export async function settleDays(lists, options) {
  const { items } = options;
  const ctxOf = (d, route = null, road = null) => dayContext(options, d, route, road);
  const out = [];
  const gone = new Set(lists.flat());
  // Without their twins, the second draft would bring one sight back under its other entry.
  const twinsOf = (ids) => (items || []).forEach((it, k) => { if (ids.some((i) => sameSight(items[i], it, options.town))) gone.add(k); });
  for (let d = 0; d < lists.length; d += 1) {
    let order = await settleOne(lists[d], options, d);
    // Everything on it turned out shut or out of reach: once more with what is left.
    if (!order.length && lists[d].length) {
      twinsOf([...gone]);
      const [again] = pickDays({ ...options, numDays: 1, dates: [options.dates?.[d]].filter(Boolean), avoid: gone });
      twinsOf(again);
      order = await settleOne(again, options, d);
    }
    out.push(order);
  }
  return shareOut(out, items, (d) => ctxOf(d));
}

const dayContext = ({ stay = null, party = {}, startMin = DAY_START_MIN, factor = 1, town = null, dates = [] }, d, route, road) => ({
  stay, party, startMin, dwell: (it) => itemDwell(it, factor), town, date: dates[d] || null, route, road,
});

async function settleOne(list, options, d) {
  const { items, interests = new Set(), stay = null, routeOf, roadOf = async () => null } = options;
  let order = [...list];
  for (let round = 0; order.length && round < 5; round += 1) {
    const stops = order.map((i) => items[i]);
    const ride = startsWithRide(stay, stops[0]);
    // A day is routed again only after it lost a stop.
    const route = await routeOf(stops, { start: stay, startsAtStart: !ride });
    if (!route?.checked) return order; // offline: the straight-line plan stands, and the screen says so
    const road = ride ? await roadOf(stay, stops[0]) : null;
    const ctx = dayContext(options, d, route, road);
    const plan = planOf(stops, ctx);
    const trouble = [
      ...plan.legs.map((l, i) => (l && NO_WALK.has(l.status) ? { code: 'leg_unreachable', stop: null, leg: i } : null)).filter(Boolean),
      ...(NO_WAY.has(plan.stayLeg?.status) ? [{ code: 'leg_unreachable', stop: 0, leg: null }] : []),
      ...troubles(plan.check),
    ];
    if (!trouble.length) return order;
    const off = culprit(trouble[0], order, items, ctx, interests);
    order = order.filter((_, i) => i !== off);
  }
  // Five stops off and still in trouble: nothing here makes a day.
  return [];
}

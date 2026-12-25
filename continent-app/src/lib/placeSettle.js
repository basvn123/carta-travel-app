/**
 * Retired place ids inside stored things: trips, lists, day plans, chats
 * (ROADMAP D15; the map is lib/placeAlias.js).
 *
 * settlePlaces(value) gives a stored value back with every retired id
 * resolved. Nothing the traveller entered is dropped on the way:
 *   - two list rows or two keys that become one place are merged, notes joined
 *   - a trip that stays in both pages of one place, one after the other,
 *     becomes one stay: the nights add up, so no date moves; what hangs on
 *     the stays (legs, typed prices, bookings, day picks) moves along
 *   - a stay on the same place later in the trip stays a stay of its own
 *     (folding it would move the dates), on the same page
 * A value without a retired id comes back as the same object, so the common
 * case costs one text search. Running it twice changes nothing: the result
 * holds no retired id.
 *
 * Pure, no window; lib/placeBoot.js and lib/supabaseClient.js call it.
 */
import {
  isRetiredPlace, namesRetiredPlace, resolvePlaceId, resolvePlaceText, retiredPicks, retiredSights,
} from './placeAlias.js';
import { ownStayKeys } from './plan/ownStays.js';

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const union = (a, b) => [...a, ...b.filter((x) => !a.some((y) => same(x, y)))];

/* ---- two values for one place ---- */

// Typed per place and added up when two places become one.
const SUMS = new Set(['nights', 'ownStays']);
const NOTES = new Set(['note', 'notes', 'text']);

/** `a` is the kept page's value and wins; `b` fills what `a` lacks. */
function merge(a, b, key = '') {
  if (a == null || a === '') return b;
  if (b == null || b === '' || same(a, b)) return a;
  if (Array.isArray(a) && Array.isArray(b)) {
    const all = union(a, b);
    // Prices followed over time stay in the order they were measured.
    return key === 'pts' ? all.sort((x, y) => Date.parse(x?.at) - Date.parse(y?.at)) : all;
  }
  if (isObj(a) && isObj(b)) {
    const out = { ...a };
    for (const [k, v] of Object.entries(b)) out[k] = k in out ? merge(out[k], v, k) : v;
    // A save's record (lib/savedLists.js): the first save and its price count,
    // and a place saved on one of the two pages is saved.
    if ('eur' in out || 'gone' in out) {
      const first = (b.at ?? Infinity) < (a.at ?? Infinity) ? b : a;
      for (const k of ['at', 'eur', 'basis']) { if (first[k] === undefined) delete out[k]; else out[k] = first[k]; }
      if (!a.gone || !b.gone) delete out.gone;
    }
    return out;
  }
  if (typeof a === 'string' && typeof b === 'string' && NOTES.has(key)) return `${a}\n${b}`;
  return a;
}

/* ---- a trip's stays ---- */

const STOP_ID = ['destinationId', 'destination_id', 'cityId', 'd'];
const LENGTH = ['nights', 'days', 'n'];
const idKeyOf = (stop) => (isObj(stop) ? STOP_ID.find((k) => typeof stop[k] === 'string') : undefined);
const lengthOf = (stop) => {
  const k = LENGTH.find((x) => Number.isFinite(Number(stop?.[x])) && stop[x] !== null);
  if (k) return Number(stop[k]);
  if (Number.isFinite(Number(stop?.choices?.nights))) return Number(stop.choices.nights);
  const ms = Date.parse(stop?.depart_date || '') - Date.parse(stop?.arrive_date || '');
  return Number.isFinite(ms) ? Math.round(ms / 86400000) : 0;
};
const MAX_NIGHTS = 30; // a share link's limit for one stay (lib/shareLink.js)

/**
 * Where each stay of a stored trip goes, from its stays as stored:
 *   { moved, stays: [{ id, to, day, picks }], n }
 * `to` is the stay's new place in the list, `day` the days in front of it
 * inside that stay, `picks` the sight order. Null when no index moves.
 */
export function stayMoves(stops, { ownLegs } = {}) {
  if (!Array.isArray(stops) || !stops.some((s) => isRetiredPlace(s?.[idKeyOf(s)]))) return null;
  const tier = (s) => s.stayTier || s.choices?.stayTier || '';
  const stays = [];
  let to = -1;
  let day = 0;
  stops.forEach((s, i) => {
    const id = s?.[idKeyOf(s)] || '';
    const prev = stops[i - 1];
    const prevId = prev?.[idKeyOf(prev)] || '';
    // Two stays that slept in a different way, or with a typed price for the
    // hop between them, hold an answer one stay cannot: they stay two.
    const joins = i > 0 && id && id !== prevId && resolvePlaceId(id) === resolvePlaceId(prevId)
      && tier(s) === tier(prev) && !ownLegs?.[i - 1] && day + lengthOf(prev) + lengthOf(s) <= MAX_NIGHTS;
    if (joins) day += lengthOf(prev);
    else { to += 1; day = 0; }
    stays.push({ id: resolvePlaceId(id), to, day, picks: retiredPicks(id), nights: lengthOf(s) });
  });
  if (to === stops.length - 1 && !stays.some((x) => x.picks)) return null;
  return { stays, n: to + 1 };
}

const addDays = (a, b, k) => (Number(a?.[k]) || 0) + (Number(b?.[k]) || 0);

function joinStops(a, b, day) {
  const out = merge(a, b);
  for (const k of LENGTH) if (k in a || k in b) out[k] = addDays(a, b, k);
  // The stay ends where the second one did, and the way on is the second one's.
  for (const k of ['depart_date', 'transport_mode', 'transport_notes']) if (b[k]) out[k] = b[k];
  const trips = (b.dayTrips || []).map((x) => ({ ...x, day: (Number(x.day) || 1) + day }));
  if (trips.length) out.dayTrips = [...(a.dayTrips || []), ...trips];
  if (isObj(a.choices) || isObj(b.choices)) out.choices = joinStops({ ...a.choices }, { ...b.choices }, day);
  return out;
}

/** The stays themselves, folded; ids inside still as stored except the stay's own. */
function moveStops(stops, moves) {
  const out = [];
  stops.forEach((s, i) => {
    const m = moves?.stays[i];
    const k = idKeyOf(s);
    const stop = k ? { ...s, [k]: resolvePlaceId(s[k]) } : s;
    if (m && m.to < out.length) out[m.to] = joinStops(out[m.to], stop, m.day);
    else out.push(stop);
  });
  return out.map((s, i) => (isObj(s) && Number.isInteger(s.position) ? { ...s, position: stops[0]?.position + i } : s));
}

/** { [leg]: value }: leg i runs from stay i to the next. A leg inside one stay is gone. */
function moveLegs(legs, moves) {
  if (!isObj(legs) || !moves) return legs;
  const out = {};
  for (const [k, v] of Object.entries(legs)) {
    const here = moves.stays[k];
    const next = moves.stays[Number(k) + 1];
    if (!here) out[k] = v;
    else if (!next || next.to !== here.to) out[here.to] = v;
  }
  return out;
}

/* ---- what is stored beside a trip, by the place of the stay ---- */

const moveSight = (m, i, shift) => {
  if (!m) return i;
  if (m.picks && i < m.picks.length) return m.picks[i];
  // A place the traveller added sits after the town's own sights.
  return shift && i >= shift.from ? i + shift.by : i;
};

/** Day keys "stay:day" or "stay-day". */
function moveDayKeys(map, moves, sep, value = (v) => v) {
  if (!isObj(map)) return map;
  const out = {};
  for (const [k, v] of Object.entries(map)) {
    const [s, d] = k.split(sep).map(Number);
    const m = moves.stays[s];
    out[m ? `${m.to}${sep}${d + m.day}` : k] = value(v, s);
  }
  return out;
}

/** { [stay]: { [day]: value } } */
function moveDayTable(map, moves, value = (v) => v) {
  if (!isObj(map)) return map;
  const out = {};
  for (const [s, days] of Object.entries(map)) {
    const m = moves.stays[s];
    if (!m || !isObj(days)) { out[s] = days; continue; }
    out[m.to] = { ...out[m.to] };
    for (const [d, v] of Object.entries(days)) out[m.to][Number(d) + m.day] = value(v, Number(s));
  }
  return out;
}

/** The places a traveller added per town (prefs.customPois) sit behind the
 *  town's sights by number. Where both pages hold some, the retired page's go
 *  behind the kept page's, and the numbers that name them move by as much. */
function customShift(stops, prefs, i) {
  const id = stops[i]?.[idKeyOf(stops[i])];
  const own = prefs?.customPois?.[id];
  const kept = prefs?.customPois?.[resolvePlaceId(id)];
  if (!isRetiredPlace(id) || !own?.length || !kept?.length) return null;
  return { from: retiredSights(id), by: kept.length };
}

/**
 * The day picks, answers and extras stored beside a trip, moved with its
 * stays. `stops` are the stays as stored, `moves` from stayMoves.
 */
export function moveSidecars({ assignments, prefs, extras }, stops, moves) {
  if (!moves) return { assignments, prefs, extras };
  const sight = (s) => {
    const shift = customShift(stops, prefs, s);
    return (i) => (Number.isInteger(i) ? moveSight(moves.stays[s], i, shift) : i);
  };
  const p = isObj(prefs) ? { ...prefs } : prefs;
  if (isObj(p)) {
    if (p.aiPlans) {
      p.aiPlans = moveDayKeys(p.aiPlans, moves, ':', (v, s) => (Array.isArray(v?.stops)
        ? { ...v, stops: v.stops.map((x) => (x?.external || !Number.isInteger(Number(x?.id)) ? x : { ...x, id: typeof x.id === 'string' ? String(sight(s)(Number(x.id))) : sight(s)(x.id) })) } : v));
    }
    if (p.bandPins) {
      p.bandPins = moveDayKeys(p.bandPins, moves, ':', (v, s) => (isObj(v)
        ? Object.fromEntries(Object.entries(v).map(([i, band]) => [sight(s)(Number(i)), band])) : v));
    }
    if (p.dayPace) p.dayPace = moveDayKeys(p.dayPace, moves, '-');
    if (p.dayWalks) p.dayWalks = moveDayTable(p.dayWalks, moves);
    if (p.dayWalkLen) p.dayWalkLen = moveDayTable(p.dayWalkLen, moves);
    if (isObj(p.tripModes)) {
      const modes = {};
      for (const [s, v] of Object.entries(p.tripModes)) modes[moves.stays[s]?.to ?? s] ??= v;
      p.tripModes = modes;
    }
  }
  return {
    assignments: moveDayTable(assignments, moves, (list, s) => (Array.isArray(list) ? list.map(sight(s)) : list)),
    prefs: p,
    extras: isObj(extras?.bookings) ? { ...extras, bookings: moveBookings(extras.bookings, moves) } : extras,
  };
}

/** Bookings by row: stay-i, leg-i, and rows of the traveller's own (custom:).
 *  A second booking for one stay, or one for a hop that is gone, is kept as a
 *  row of its own. */
function moveBookings(bookings, moves) {
  const out = {};
  const spare = [];
  for (const [k, v] of Object.entries(bookings)) {
    const m = /^(stay|leg)-(\d+)$/.exec(k);
    const here = m && moves.stays[m[2]];
    if (!here) { out[k] = v; continue; }
    const gone = m[1] === 'leg' && moves.stays[Number(m[2]) + 1]?.to === here.to;
    const key = `${m[1]}-${here.to}`;
    if (gone || key in out) spare.push([k, v]);
    else out[key] = v;
  }
  for (const [k, v] of spare) out[`custom:${k}`] = { label: '', ...v };
  return out;
}

/** The typed bed prices of a trip, one per visit (lib/plan/ownStays.js). Each
 *  goes along with its stay: from the visit in `from` to where `moves` put it in
 *  `stops`, and two stays that became one add up. A price that hangs on no stay
 *  keeps its place's name. */
function sumStays(own, stops, from, moves) {
  if (!isObj(own)) return own;
  const keysOf = (list) => ownStayKeys(list.map((s) => s?.[idKeyOf(s)] ?? ''));
  const before = keysOf(from);
  const after = keysOf(stops);
  const out = Object.fromEntries(Object.entries(own).filter(([k]) => !before.includes(k)).map(([k, eur]) => [resolvePlaceText(k), eur]));
  before.forEach((k, i) => {
    if (own[k] == null) return;
    const to = after[moves?.stays[i].to ?? i];
    out[to] = to in out ? Math.round(((Number(out[to]) || 0) + (Number(own[k]) || 0)) * 100) / 100 : own[k];
  });
  return out;
}

/* ---- the walk ---- */

const DRAFT = 'carta.tripDraft.v1';
const SIDE = { assignments: 'carta.dayplan.', prefs: 'carta.dayprefs.', extras: 'carta.tripextras.' };
const parse = (raw) => { try { return JSON.parse(raw); } catch { return undefined; } };

/** A trip object: its stays and everything it keeps by their place. */
function settleTrip(trip) {
  const moves = stayMoves(trip.stops, { ownLegs: trip.ownLegs || trip.stops[0]?.choices?.ownLegs });
  const out = { ...trip, stops: moveStops(trip.stops, moves) };
  const own = out.stops[0]?.choices?.ownStays;
  if (own) out.stops[0] = { ...out.stops[0], choices: { ...out.stops[0].choices, ownStays: sumStays(own, out.stops, trip.stops, moves) } };
  if (out.ownStays) out.ownStays = sumStays(out.ownStays, out.stops, trip.stops, moves);
  if (moves) {
    for (const k of ['legModes', 'ownLegs']) if (k in out) out[k] = moveLegs(out[k], moves);
    if (Array.isArray(out.planBeds)) out.planBeds = out.planBeds.filter((_, i) => !moves.stays[i] || moves.stays[i].to !== moves.stays[i - 1]?.to);
    const first = out.stops[0]?.choices;
    if (first && (first.legModes || first.ownLegs)) {
      out.stops[0] = { ...out.stops[0], choices: { ...first, ...(first.legModes ? { legModes: moveLegs(first.legModes, moves) } : {}), ...(first.ownLegs ? { ownLegs: moveLegs(first.ownLegs, moves) } : {}) } };
    }
    // A day share (lib/shareLink.js) holds its picks in the same object.
    if (isObj(out.assign)) out.assign = moveSidecars({ assignments: out.assign }, trip.stops, moves).assignments;
  }
  return out;
}

const isTrip = (v) => Array.isArray(v.stops) && v.stops.some((s) => idKeyOf(s));

/** The keys of one trip in progress, raw strings as stored (planner/tripsStore.js TRIP_KEYS). */
export function settleTripKeys(keys, plan = 'tripdraft', stops = parse(keys[DRAFT])?.stops, ownLegs = parse(keys[DRAFT])?.ownLegs) {
  const moves = stayMoves(stops, { ownLegs });
  if (!moves) return keys;
  const names = Object.entries(SIDE).map(([part, prefix]) => [part, `${prefix}${plan}`]).filter(([, k]) => keys[k] != null);
  const moved = moveSidecars(Object.fromEntries(names.map(([part, k]) => [part, parse(keys[k])])), stops, moves);
  const out = { ...keys };
  for (const [part, k] of names) if (moved[part] !== undefined) out[k] = JSON.stringify(moved[part]);
  return out;
}

/** Lists that line up with each other: a trip's towns by name and by id. */
function settleTowns(v) {
  const moves = v.cities.length === v.destination_ids.length
    && stayMoves(v.destination_ids.map((d) => ({ d })));
  if (!moves) return v;
  const first = (_, i) => moves.stays[i].to !== moves.stays[i - 1]?.to;
  return { ...v, cities: v.cities.filter(first), destination_ids: v.destination_ids.filter(first) };
}

function walkObject(value, ctx) {
  let v = value;
  if (typeof v[DRAFT] === 'string') v = settleTripKeys(v);
  // A trip in the device's list: its card counts the stays (tripsStore.js summarize).
  if (isObj(v.keys) && typeof v.keys[DRAFT] === 'string' && Array.isArray(v.meta?.stops)) {
    const draft = parse(v.keys[DRAFT]);
    if (isObj(draft) && isTrip(draft)) v = { ...v, meta: { ...v.meta, stops: settleTrip(draft).stops.map((s) => String(s.destinationId)) } };
  }
  if (Array.isArray(v.cities) && Array.isArray(v.destination_ids)) v = settleTowns(v);
  // A day plan's row in the account: the plan and what belongs to it.
  if (isObj(v.plan) && isTrip(v.plan) && ('assignments' in v || 'prefs' in v)) {
    v = { ...v, ...moveSidecars(v, v.plan.stops, stayMoves(v.plan.stops)) };
  }
  if (isTrip(v)) v = settleTrip(v);
  const out = {};
  const late = [];
  for (const [k, x] of Object.entries(v)) {
    if (k === '__proto__') continue; // never a place; as a key it would set the prototype
    const nk = resolvePlaceText(k);
    const nx = walk(x, k, ctx);
    if (nk !== k && nk in v) late.push([nk, nx]);
    else out[nk] = nx;
  }
  return { out, late };
}

function walk(value, key = '', ctx = {}) {
  if (typeof value === 'string') {
    if (!namesRetiredPlace(value)) return value;
    const inner = /^\s*[[{]/.test(value) ? parse(value) : undefined;
    return inner && typeof inner === 'object' ? JSON.stringify(walk(inner, '', ctx)) : resolvePlaceText(value);
  }
  if (!value || typeof value !== 'object' || !namesRetiredPlace(JSON.stringify(value))) return value;
  if (Array.isArray(value)) return walkList(value, key, ctx);
  // The added places of both pages, with day picks beside them that this call
  // cannot see: they stay apart until the picks move with them (moveSidecars).
  const { out, late } = walkObject(value, ctx);
  if (key === 'customPois') {
    for (const [k, x] of late) {
      if (ctx.keepAdded) out[Object.keys(value).find((id) => id !== k && resolvePlaceId(id) === k)] = x;
      else out[k] = [...(out[k] || []), ...(x || [])];
    }
    return out;
  }
  for (const [k, x] of late) {
    out[k] = SUMS.has(key) && Number.isFinite(Number(out[k])) && Number.isFinite(Number(x))
      ? Math.round((Number(out[k]) + Number(x)) * 100) / 100 : merge(out[k], x);
  }
  return out;
}

// A list that holds each place once. A list of a trip's towns in order
// (destination_ids beside cities) is not one: its places line up with another list.
const ONCE = new Set(['order', 'ids', 'keys', 'fav', 'favorites', 'destIds']);
const nameOf = (x) => (isObj(x) ? ['key', 'id'].map((k) => x[k]).find((s) => typeof s === 'string') : undefined);

function walkList(list, key, ctx) {
  const out = [];
  const at = new Map();
  for (const x of list) {
    const nx = walk(x, key, ctx);
    const name = typeof nx === 'string' ? (ONCE.has(key) || nx.startsWith('dest:') ? nx : undefined) : nameOf(nx);
    const id = name === undefined ? undefined : `${isObj(nx) ? nx.kind || nx.type || '' : ''}|${name}`;
    // Only a pair this walk made is merged; a list's own repeats are not ours.
    const twin = id !== undefined && at.has(id) ? at.get(id) : -1;
    if (twin >= 0 && (nx !== x || out[twin].changed)) {
      const keptFirst = !out[twin].changed;
      out[twin] = { v: typeof nx === 'string' ? nx : keptFirst ? merge(out[twin].v, nx) : merge(nx, out[twin].v), changed: true };
      continue;
    }
    if (id !== undefined && twin < 0) at.set(id, out.length);
    out.push({ v: nx, changed: nx !== x });
  }
  return out.map((x) => x.v);
}

/**
 * The value with every retired place resolved; the same object when it names
 * none. `keepAdded` is for answers stored without their trip in sight.
 */
export const settlePlaces = (value, { key = '', keepAdded = false } = {}) => walk(value, key, { keepAdded });

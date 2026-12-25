/**
 * The device's own copy of old place ids (ROADMAP D15): trips, day plans,
 * lists, chats and searches kept in this browser before a page was retired.
 *
 * Runs once at the very start, before any store reads (main.jsx imports it
 * first), so the stores behind it never see a retired id. A device that names
 * none is left untouched: one text search per stored value. The account's
 * rows are never written from here, and no change time moves. The sync knows a
 * thing by a hash of its text, which does change: what it read before is kept
 * inside the sync's own record (`was`) until the next sync has carried its
 * marks over (auth/settledMarks.js), or this old copy would pass for a new edit.
 */
import { namesRetiredPlace, resolvePlaceText } from './placeAlias.js';
import { settlePlaces, settleTripKeys } from './placeSettle.js';

// The trip in progress, one set of keys (planner/tripsStore.js TRIP_KEYS), and
// the day plans with their sidecars (planner/dayPlanStore.js). Spelled here so
// the first module of the app imports no store.
const TRIP = ['carta.plannerDraft.v1', 'carta.tripDraft.v1', 'carta.dayplan.tripdraft', 'carta.dayprefs.tripdraft',
  'carta.tripextras.tripdraft'];
const PLANS = 'carta.dayplans.v1';
const PREFS = 'carta.dayprefs.';
const SIDE = ['carta.dayplan.', PREFS, 'carta.tripextras.'];

const SYNC = 'carta.accountSync.v1';
const TRIPS = 'carta.trips.v1';
// What the sync reads a thing from (auth/accountSync.js ADAPTERS).
const SYNCED = [SYNC, TRIPS, 'carta.keptTrips.v1', 'carta.deviceTrip.v1', 'carta.plan.place.v2', ...TRIP];

const parseList = (raw) => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } };

/** Every key and value of a Storage. */
function readAll(storage) {
  const out = {};
  for (let i = 0; i < storage.length; i += 1) {
    const k = storage.key(i);
    out[k] = storage.getItem(k);
  }
  return out;
}

/** What the stored keys become; the values that name no retired page stay the same strings. */
export function settleKeys(now) {
  const next = { ...now };
  const pick = (keys) => Object.fromEntries(keys.filter((k) => next[k] != null).map((k) => [k, next[k]]));
  // Day picks are numbers beside a list of towns, so they move with their trip.
  Object.assign(next, settleTripKeys(pick(TRIP)));
  const plans = parseList(now[PLANS]).filter((p) => p?.id);
  for (const p of plans) {
    const stops = p.stops || [{ destinationId: p.destinationId, days: p.days }];
    Object.assign(next, settleTripKeys(pick(SIDE.map((s) => s + p.id)), p.id, stops, null));
  }
  const local = new Set(['tripdraft', ...plans.map((p) => p.id)]);
  const names = Object.keys(next);
  for (const k of names) {
    // The answers of an account's trip: its towns are not on this device.
    const keepAdded = k.startsWith(PREFS) && !local.has(k.slice(PREFS.length));
    const nk = resolvePlaceText(k);
    const v = settlePlaces(next[k], { keepAdded });
    if (nk === k) { next[k] = v; continue; }
    if (now[nk] == null) next[nk] = v;
    delete next[k];
  }
  return next;
}

/** The stored things a sync knew under their old text; null when it knew none. */
function knownBefore(now) {
  if (!now[SYNC]) return null;
  // What was empty is written down as empty: by the next sync another trip can lie in the open one's keys.
  const out = Object.fromEntries(SYNCED.map((k) => [k, now[k] ?? null]));
  if (out[TRIPS]) {
    // Of the trips only those that change, and the open one, whose keys lie beside the list.
    try {
      const rec = JSON.parse(out[TRIPS]);
      const trips = rec.trips.filter((e) => e?.id === rec.activeId || namesRetiredPlace(JSON.stringify(e)));
      out[TRIPS] = JSON.stringify({ ...rec, trips });
    } catch { delete out[TRIPS]; }
  }
  return out;
}

/** The sync's record without its `was`, and that. Old text on purpose: it is neither settled nor a reason to settle. */
function takeWas(raw) {
  if (!raw || !namesRetiredPlace(raw)) return { raw };
  try {
    const { was, ...rec } = JSON.parse(raw);
    return was ? { raw: JSON.stringify(rec), was } : { raw };
  } catch { return { raw }; }
}

/** Settle one Storage. Returns the keys it wrote. */
export function settleDevice(storage) {
  let now;
  try { now = readAll(storage); } catch { return []; }
  const stored = now[SYNC];
  const { raw, was: known } = takeWas(stored);     // `was` from an earlier start, not synced since
  if (known) now[SYNC] = raw;
  if (!Object.entries(now).some(([k, v]) => namesRetiredPlace(k) || namesRetiredPlace(v))) return [];
  const next = settleKeys(now);
  const wrote = [];
  const was = known || knownBefore(now);
  if (known) now[SYNC] = stored;
  if (was) {
    try { next[SYNC] = JSON.stringify({ ...JSON.parse(next[SYNC]), was }); } catch { /* no record of a sync */ }
  }
  try {
    for (const [k, v] of Object.entries(next)) {
      if (v === now[k]) continue;
      wrote.push(k);
      storage.setItem(k, v);
    }
    for (const k of Object.keys(now)) {
      if (k in next) continue;
      wrote.push(k);
      storage.removeItem(k);
    }
  } catch {
    // A full store: put everything back, so a trip and its picks never part.
    for (const k of wrote) {
      try { if (now[k] == null) storage.removeItem(k); else storage.setItem(k, now[k]); } catch { /* blocked */ }
    }
    return [];
  }
  return wrote;
}

if (typeof window !== 'undefined') {
  for (const name of ['localStorage', 'sessionStorage']) {
    try { settleDevice(window[name]); } catch { /* storage blocked: nothing is kept there either */ }
  }
}

/**
 * flowMemory.js (T1123, ROADMAP G4): where the traveller stood in the plan
 * flow, so a reload (or a tab hop that remounts the screen) lands on the
 * same question or on the same priced trips instead of the Plan opening or
 * the trip's empty home.
 *
 * Two places are kept per device trip (tripsStore's ids), so another trip
 * never inherits them and every draft keeps its own:
 *   opening   PlanFlow's setup screen ({ screen, kindAsked, tellRun, paused })
 *   trip      TripFlow's phase ({ phase, walked, quick, paused })
 *
 * K1 Plan round 2 (c04, d03, bugs 3 and 15 of the 2026-12-16 audit): kept in
 * localStorage, not the tab's session, so a draft picks up where it was on
 * another day and after "Nieuw plan" too. The answers themselves live in the
 * planner draft (useTripSettings); this holds only the screen. A blocked
 * storage falls back to this module's memory. Every function takes the
 * storage, so tests pass a fake one.
 */
export const FLOW_PLACE_KEY = 'carta.plan.place.v2';
/** The most trips whose place is kept; the oldest go first. */
const MAX_TRIPS = 40;

let memory = {};

export function placeStore() {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}
/** Older name, kept for callers that pass it explicitly. */
export const sessionStore = placeStore;

function readAll(storage) {
  if (!storage) return memory;
  try {
    const v = JSON.parse(storage.getItem(FLOW_PLACE_KEY) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch { return memory; }
}

function writeAll(storage, all) {
  memory = all;
  if (!storage) return;
  try { storage.setItem(FLOW_PLACE_KEY, JSON.stringify(all)); } catch { /* memory holds it */ }
}

/** Keep (or with value null, forget) one place for this trip. */
export function rememberPlace(where, tripId, value, storage = placeStore()) {
  if (!tripId) return;
  const id = String(tripId);
  const all = { ...readAll(storage) };
  const mine = { ...(all[id] || {}) };
  const was = Boolean(mine[where]?.paused);
  if (value == null) delete mine[where];
  // `t`: when the step was taken, so the newest step wins across devices (syncPlaces).
  else mine[where] = { ...value, trip: id, t: Number(value.t) || Date.now() };
  delete all[id];
  // Re-inserted last, so the trips kept longest unused are the first to go.
  if (Object.keys(mine).length) all[id] = mine;
  const ids = Object.keys(all);
  for (const old of ids.slice(0, Math.max(0, ids.length - MAX_TRIPS))) delete all[old];
  writeAll(storage, all);
  // The dock's + reads "Continue" while a run is paused: tell it when that changes.
  if (was !== Boolean(mine[where]?.paused)) pausedListeners.forEach((fn) => fn());
}

/** Forget every place of one trip (it was deleted). */
export function forgetTrip(tripId, storage = placeStore()) {
  const all = { ...readAll(storage) };
  if (!tripId || !all[String(tripId)]) return;
  delete all[String(tripId)];
  writeAll(storage, all);
  pausedListeners.forEach((fn) => fn());
}

const pausedListeners = new Set();
/** Hear a run being paused or picked up again (App's "Continue" on the +). */
export function onPausedChange(fn) {
  pausedListeners.add(fn);
  return () => pausedListeners.delete(fn);
}

// The + was tapped while a run is paused on Plan home: PlanFlow takes the
// request when it mounts, or hears it when it is already on screen.
let resumeAsked = false;
const resumeListeners = new Set();
export function askResume() {
  resumeAsked = true;
  resumeListeners.forEach((fn) => fn());
}
export function takeResume() {
  const v = resumeAsked;
  resumeAsked = false;
  return v;
}
export function onResumeAsked(fn) {
  resumeListeners.add(fn);
  return () => resumeListeners.delete(fn);
}

/**
 * The kept place for this trip, or null: another trip's place, a screen the
 * caller no longer offers (`allowed`, the screens valid now) and a broken
 * entry all read as nothing kept.
 */
export function recallPlace(where, tripId, allowed, storage = placeStore()) {
  if (!tripId) return null;
  const v = readAll(storage)[String(tripId)]?.[where];
  if (!v || typeof v !== 'object' || v.trip !== String(tripId)) return null;
  const at = v.screen || v.phase;
  if (!at || (allowed && !allowed.includes(at))) return null;
  return v;
}

/**
 * K1 (reel tabs v2): the cross on a question keeps the place with
 * `paused: true`, so Plan home can offer "Continue". The paused run of this
 * trip, { where: 'opening' | 'trip', at }, or null.
 */
export function pausedRun(tripId, storage = placeStore()) {
  for (const where of ['opening', 'trip']) {
    const v = recallPlace(where, tripId, null, storage);
    if (v?.paused) return { where, at: v.screen || v.phase };
  }
  return null;
}

/**
 * K1 Plan round 2: where a draft stands, paused or not, for its step circles
 * and "Ga verder": { where, at, paused } from the trip slot when the trip was
 * made (the priced trips and their questions), else from the opening; null
 * when nothing is kept.
 */
export function placeOf(tripId, storage = placeStore()) {
  for (const where of ['trip', 'opening']) {
    const v = recallPlace(where, tripId, null, storage);
    if (v) return { where, at: v.screen || v.phase, paused: Boolean(v.paused), tellRun: Boolean(v.tellRun) };
  }
  return null;
}

/* ---- The step in the account (K1 Plan round 2, d03) ----
 * A signed-in traveller's drafts ride the account sync (auth/accountSync.js,
 * kind 'trip'); the step each draft stands on rides along in its synced
 * body as `place`, so another device resumes at the same step. Only the
 * step's ids, a few flags and its time leave the device. */

const SLOT_FIELDS = ['screen', 'phase', 'kindAsked', 'tellRun', 'paused', 'walked', 'quick', 'last', 'back'];
const SLOTS = ['opening', 'trip'];

/** One slot as it may travel: the known fields only, short ids, its time. */
function cleanSlot(v) {
  if (!v || typeof v !== 'object') return null;
  const out = {};
  for (const k of SLOT_FIELDS) {
    if (typeof v[k] === 'string' && v[k].length <= 40) out[k] = v[k];
    else if (typeof v[k] === 'boolean') out[k] = v[k];
  }
  if (!out.screen && !out.phase) return null;
  out.t = Number(v.t) || 0;
  return out;
}

/** Pure: the two slots of one trip, cleaned; null when nothing is kept. */
export function cleanPlaces(raw) {
  const out = {};
  for (const w of SLOTS) { const c = cleanSlot(raw?.[w]); if (c) out[w] = c; }
  return Object.keys(out).length ? out : null;
}

/** Pure: per slot, the newer step wins (no time counts as oldest); null when neither holds one. */
export function mergePlaces(local, remote) {
  const a = cleanPlaces(local) || {};
  const b = cleanPlaces(remote) || {};
  const out = {};
  for (const w of SLOTS) {
    const x = a[w];
    const y = b[w];
    if (x && y) out[w] = (y.t || 0) > (x.t || 0) ? y : x;
    else if (x || y) out[w] = x || y;
  }
  return Object.keys(out).length ? out : null;
}

/** The newest time among a trip's slots (0 with none). */
export function placesTime(places) {
  return Math.max(0, ...SLOTS.map((w) => Number(places?.[w]?.t) || 0));
}

/** This trip's slots as they ride the account sync, or null. */
export function placesForSync(tripId, storage = placeStore()) {
  if (!tripId) return null;
  return cleanPlaces(readAll(storage)[String(tripId)]);
}

/** A synced body's slots kept here, the newer step winning per slot. */
export function applySyncedPlaces(tripId, remote, storage = placeStore()) {
  if (!tripId || !remote) return false;
  const id = String(tripId);
  const all = { ...readAll(storage) };
  const local = all[id] || null;
  const merged = mergePlaces(local, remote);
  if (!merged || JSON.stringify(cleanPlaces(local)) === JSON.stringify(merged)) return false;
  const mine = {};
  for (const w of SLOTS) if (merged[w]) mine[w] = { ...merged[w], trip: id };
  all[id] = mine;
  writeAll(storage, all);
  pausedListeners.forEach((fn) => fn());
  return true;
}

/** Tests only: forget the memory fallback. */
export function resetFlowMemory() { memory = {}; }

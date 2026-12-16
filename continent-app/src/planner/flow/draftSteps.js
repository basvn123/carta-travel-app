/**
 * draftSteps.js (K1 Plan round 2, c04, d03, owner note 84): a draft's steps
 * as the circles on its trip card ("Je was bezig met een plan" and the In
 * planning cards on Plan home): the basics in the walk's order, each one
 * done (a tick), the step the traveller stands on (a terracotta ring, "Hier
 * ben je") or still to come (quiet).
 *
 * Pure and node-runnable: settings in, circles out. The step a draft stands
 * on comes from flowMemory (placeOf); with none kept it is the first step
 * still open, and once every basic is given, the trips.
 */
import { BASICS, askedSetup, askOpen, kidAgesMissing, KNOW_SCREEN, TRIPS_SCREEN } from './flowGraph.js';
import { normalizeSettings } from './tripSettings.js';

/** The circle after the basics: the priced trips (Reizen voor jou). */
export const TRIPS_STEP = 'trips';

/** Where a kept screen or phase stands among the circles, or null for none. */
export function stepOfPlace(at) {
  if (!at || at === 'kind' || at === 'now') return null;
  // The created trip: every guide question, the trips and the landings read as the trips.
  if (at === 'create' || at === TRIPS_SCREEN || at === KNOW_SCREEN || at === 'home' || at === 'ff' || String(at).startsWith('g:')) return TRIPS_STEP;
  return at;
}

/** Whether step `id` holds an answer (given on its screen, by the words, a door or the style). */
export function stepDone(s, id) {
  if (id === TRIPS_STEP) return Boolean(s.trip?.created);
  if (id === 'tell') return s.answered.includes('tell') || Boolean((s.note || '').trim());
  if (id === 'ages') return !kidAgesMissing(s);
  return s.answered.includes(id) || !askOpen(s, id);
}

/**
 * The circles of one draft: [{ id, state }] with state 'done' | 'now' |
 * 'todo', exactly one 'now'.
 *   at     the kept screen or phase (flowMemory placeOf(...).at), or null
 *   tell   the run opened on Tell (Naar, a typed line), so Tell leads
 * A trip under way walks its own run (NOW_SETUP), in the same circles.
 */
export function draftSteps(settings, { at = null, tell = false } = {}) {
  if (!settings) return [];
  const s = settings;
  const here = stepOfPlace(at);
  let ids = s.kind === 'now' ? askedSetup(s) : askedSetup(s).filter((id) => BASICS.includes(id));
  if (tell || here === 'tell' || (s.note || '').trim()) ids = ['tell', ...ids];
  // A fine-tune question or the trips the draft stands on closes the row.
  if (here && !ids.includes(here)) ids.push(here);
  let nowId = here && ids.includes(here) ? here : ids.find((id) => !stepDone(s, id)) || null;
  if (!nowId) {
    if (!ids.includes(TRIPS_STEP)) ids.push(TRIPS_STEP);
    nowId = TRIPS_STEP;
  }
  return ids.map((id) => ({ id, state: id === nowId ? 'now' : stepDone(s, id) ? 'done' : 'todo' }));
}

/** The step "Ga verder" opens: the 'now' circle's id ('trips' for the priced trips). */
export function draftNext(steps) {
  return (steps || []).find((x) => x.state === 'now')?.id || null;
}

/**
 * One device trip's circles from what is stored: its settings (tripsStore
 * settingsOf) and its kept place (flowMemory placeOf). Returns
 * { settings, at, steps, next, paused }, or null when the trip holds no settings.
 *   raw     the stored settings object (tripsStore.settingsOf(id))
 *   place   flowMemory.placeOf(id), or null
 *   tell    the kept run opened on Tell
 */
export function draftOf(raw, place = null) {
  if (!raw) return null;
  const settings = normalizeSettings(raw);
  const at = place?.at || null;
  const steps = draftSteps(settings, { at, tell: Boolean(place?.tellRun) });
  return { settings, at, steps, next: draftNext(steps), paused: Boolean(place?.paused) };
}

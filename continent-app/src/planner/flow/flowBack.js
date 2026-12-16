/**
 * flowBack.js (K1 Plan round 2, c01, bug 8): the way back from the priced
 * trips (TripFlow, lane L) to the last question the traveller answered, so
 * "Terug" on Reizen voor jou never lands on a bare "Mijn reis".
 *
 * PlanFlow walks its questions as steps in the browser history (one entry
 * per question, state.cartaFlow). When it hands over to the trips it marks
 * the hand-off: the question it left from, and the history length then. Back
 * from the trips is then one browser step (the phone's gesture does the
 * same); when other steps came in between, the question is reopened through
 * the kept place instead (opening slot with `back`).
 */
import { recallPlace, rememberPlace } from './flowMemory.js';

let handOff = null;

function historyLength() {
  try { return typeof window !== 'undefined' ? window.history.length : 0; } catch { return 0; }
}
function historyState() {
  try { return typeof window !== 'undefined' ? window.history.state || {} : {}; } catch { return {}; }
}

/** The screens that are a question to come back to (not Plan home or its sheets). */
export function isQuestionScreen(screen) {
  return Boolean(screen) && !['home', 'kind', 'now', 'carta', 'create'].includes(screen);
}

/**
 * PlanFlow, right before it opens the trips: keep the question it leaves
 * from (`last`, so a plain visit to Plan still opens Plan home), and the
 * history length, so the way back knows the trips sit right on top of it.
 */
export function markHandOff(tripId, screen, { tellRun = false, kindAsked = false } = {}, storage) {
  if (!tripId) return;
  if (!isQuestionScreen(screen)) { handOff = null; return; }
  handOff = { tripId: String(tripId), screen, len: historyLength() };
  rememberPlace('opening', tripId, { screen, tellRun, kindAsked, last: true }, storage);
}

/**
 * Pure: how to go back to the questions. 'pop' (one browser step, the
 * question is right under the trips), 'plan' (open Plan on the kept
 * question) or null (no question was asked: Verras me's fast path).
 */
export function backPlan({ kept, mark, tripId, state = {}, length = 0 }) {
  if (!kept || !isQuestionScreen(kept.screen)) return null;
  if (mark && mark.tripId === String(tripId) && state.cartaTab === 'trip' && length === mark.len + 1) return 'pop';
  return 'plan';
}

/**
 * Lane L's hand-over: call from the trips list's back. Returns true when it
 * took the traveller back to the last question (by a browser step, or by
 * calling `openPlanStart`, which must show the Plan tab, App's goToTab
 * ('planstart')); false when no question was asked, so the caller goes
 * where it went before (Plan home).
 */
export function backToQuestions(tripId, openPlanStart, storage) {
  const kept = recallPlace('opening', tripId, null, storage);
  const how = backPlan({ kept, mark: handOff, tripId, state: historyState(), length: historyLength() });
  if (!how) return false;
  handOff = null;
  if (how === 'pop') {
    try { window.history.back(); return true; } catch { /* sandboxed: open it instead */ }
  }
  rememberPlace('opening', tripId, { screen: kept.screen, tellRun: Boolean(kept.tellRun), kindAsked: Boolean(kept.kindAsked), back: true }, storage);
  openPlanStart?.();
  return true;
}

/** The last question of this trip, or null (for a label such as "Terug naar Vertrek"). */
export function lastQuestionOf(tripId, storage) {
  const kept = recallPlace('opening', tripId, null, storage);
  return kept && isQuestionScreen(kept.screen) ? kept.screen : null;
}

/** Tests only. */
export function resetHandOff() { handOff = null; }

/* ---- "Mijn reis toevoegen zoals hij is" from another screen (lane S's day page, a03) ---- */
let nowAddAsked = false;
const nowAddListeners = new Set();
/** Ask PlanFlow to start adding the trip under way (Tell, then the on-trip questions). */
export function requestNowAdd() {
  nowAddAsked = true;
  nowAddListeners.forEach((fn) => fn());
}
export function takeNowAdd() {
  const v = nowAddAsked;
  nowAddAsked = false;
  return v;
}
export function onNowAdd(fn) {
  nowAddListeners.add(fn);
  return () => nowAddListeners.delete(fn);
}

/*
 * Your trips on Plan home (K1, Plan round 1, lane R, owner notes 71 to 75):
 * the pure parts of the section, so they are tested without a browser.
 *
 *   todayISO()                 the device's own date, YYYY-MM-DD
 *   tripState(trip, today)     'past' | 'upcoming' | 'planning' (T903)
 *   tripsByState(trips, today) { upcoming, planning, past }, each sorted
 *   firstTab(byState)          the segment with a trip, else 'upcoming'
 *   draftFacts(trip)           an account draft's three facts and the
 *                              next open choice
 *   dayBar(start, end, today)  the day progress of a trip under way, or null
 */

export const TABS = ['upcoming', 'planning', 'past'];

/** Today as YYYY-MM-DD, the device's own date. */
export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** A trip's place on the home (T903): past, upcoming (dated) or planning. */
export function tripState(trip, today = todayISO()) {
  const end = trip.end || trip.start;
  if (end && end < today) return 'past';
  // K1 Plan round 2 (bug 6): dates alone do not make a trip coming. A draft
  // with dates and no route stays in planning; a trip with stops, one in the
  // account, or one already under way is coming.
  if (trip.start && (trip.stopCount > 0 || trip.account || trip.start <= today)) return 'upcoming';
  return 'planning';
}

/**
 * A device trip's stored facts (tripsStore summarize: start, end, stops,
 * planId) read the way Plan home reads them: true when Plan lists it under
 * In planning. Reizen uses it too, so the two tabs agree (bug 21).
 */
export function isPlanningMeta(meta = {}, today = todayISO()) {
  const m = meta || {};
  return tripState({ start: m.start || '', end: m.end || '', stopCount: (m.stops || []).length, account: Boolean(m.planId) }, today) === 'planning';
}

/** The trips per segment: upcoming soonest first, past latest first, drafts newest first. */
export function tripsByState(trips = [], today = todayISO()) {
  const out = { upcoming: [], planning: [], past: [] };
  for (const trip of trips) out[tripState(trip, today)].push(trip);
  out.upcoming.sort((a, b) => a.start.localeCompare(b.start));
  out.past.sort((a, b) => (b.end || b.start).localeCompare(a.end || a.start));
  out.planning.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return out;
}

/** The segment shown when the traveller has not picked one: the first with a trip. */
export function firstTab(byState) {
  return TABS.find((k) => byState[k]?.length) || 'upcoming';
}

/**
 * A draft's three facts (nights, where, when), how many are chosen and the next open choice, in the order the card asks for
 * them: where first, then when, then nights; 'go' once all three stand.
 */
export function draftFacts(trip) {
  const nights = trip.nights > 0;
  const where = trip.stopCount > 0;
  const when = Boolean(trip.start || trip.months?.length);
  const done = [nights, where, when].filter(Boolean).length;
  const next = !where ? 'where' : !when ? 'when' : !nights ? 'nights' : 'go';
  return { nights, where, when, done, next };
}

const DAY_MS = 86400000;
const dayNum = (iso) => Math.round(Date.parse(`${iso}T12:00:00Z`) / DAY_MS);

/**
 * The day progress of a trip under way: one segment per day, today marked.
 * A trip of more than MAX_CELLS days draws one bar with a fill instead, so
 * a segment never shrinks under a few pixels. Null before or after the trip.
 *   -> { days, at, cells } with `at` 1-based; `cells` false for the bar
 */
export const MAX_CELLS = 31;
export function dayBar(start, end, today = todayISO()) {
  if (!start) return null;
  const s = dayNum(start);
  const e = dayNum(end || start);
  const now = dayNum(today);
  if (now < s || now > e) return null;
  const days = e - s + 1;
  return { days, at: now - s + 1, cells: days <= MAX_CELLS };
}

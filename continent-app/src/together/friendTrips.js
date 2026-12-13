/**
 * A friend's trips as her page and her trips sheet show them (K1, Friends
 * round 5, comp v13 boards A to A4; owner notes 67a, 68d, 68e and 69).
 * Plain JS, so tests/friendPageTrips.test.mjs reads it in node.
 *
 * What may show is unchanged by this round: her trips are only the ones
 * list_friend_trips gives you (what she chose to share), plus a trip you are
 * on yourself, which is one of your own plans already (yours with her as a
 * co-planner, or hers that you co-plan). Nothing else is read.
 *
 * "Plan samen een dag" belongs only on a trip you are both on that has not
 * ended (note 67a: "alleen op een reis waar jij ook op zit").
 */
import { dateLocale } from './dates.js';

const ISO = /^\d{4}-\d{2}-\d{2}/;
const isIso = (v) => typeof v === 'string' && ISO.test(v);
const dayMs = (iso) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);
const DAY = 86400000;

/** Nights between two dates; 0 when a date is missing or it is a day trip. */
export function nightsOf(start, end) {
  if (!isIso(start) || !isIso(end)) return 0;
  const n = Math.round((dayMs(end) - dayMs(start)) / DAY);
  return n > 0 ? n : 0;
}

/** Whole days from today to a date (negative once it has passed). */
export function daysUntil(iso, today) {
  if (!isIso(iso) || !isIso(today)) return null;
  return Math.round((dayMs(iso) - dayMs(today)) / DAY);
}

/**
 * Her trips, sorted and marked.
 *   friendId     the friend's user id
 *   friendTrips  list_friend_trips rows ({ ownerId, tripPlanId, startDate, endDate, ... })
 *   myPlans      your trip plans (p.coplan: a plan someone else owns that you co-plan)
 *   withFriend   ids of your own plans she is an accepted co-planner on
 *   today        'YYYY-MM-DD'
 * Each trip: { key, planId, tripPlanId, start, end, destinationIds, cities,
 * label, shared, past }. planId is set when the trip is one of your plans
 * (so it opens); shared when you are both on it.
 */
export function friendTripsOf({ friendId, friendTrips = [], myPlans = [], withFriend = new Set(), today }) {
  const plans = new Map(myPlans.map((p) => [p.id, p]));
  const out = [];
  const seen = new Set();
  for (const tr of friendTrips) {
    if (!tr || tr.ownerId !== friendId) continue;
    const mine = tr.tripPlanId && plans.has(tr.tripPlanId);
    seen.add(tr.tripPlanId);
    out.push({
      key: `ft:${tr.tripPlanId}`, planId: mine ? tr.tripPlanId : null, tripPlanId: tr.tripPlanId,
      start: tr.startDate || null, end: tr.endDate || tr.startDate || null,
      destinationIds: tr.destinationIds || [], cities: tr.cities || [], label: tr.label || '', shared: Boolean(mine),
    });
  }
  for (const p of myPlans) {
    if (!p || seen.has(p.id)) continue;
    // Yours with her on it, or hers that you co-plan (she owns it, you are on it).
    const together = p.coplan ? p.user_id === friendId : withFriend.has(p.id);
    if (!together) continue;
    seen.add(p.id);
    out.push({
      key: `mp:${p.id}`, planId: p.id, tripPlanId: p.id,
      start: p.start_date || null, end: p.end_date || p.start_date || null,
      destinationIds: p.destination_ids || [], cities: p.cities || [], label: p.label || '', shared: true,
    });
  }
  for (const tr of out) tr.past = Boolean(isIso(tr.end) && isIso(today) && tr.end.slice(0, 10) < today);
  // Coming: soonest first, an undated trip last. Been: the latest first.
  const upcoming = out.filter((tr) => !tr.past).sort((a, b) => {
    if (!isIso(a.start) || !isIso(b.start)) return (isIso(a.start) ? 0 : 1) - (isIso(b.start) ? 0 : 1);
    return a.start.localeCompare(b.start);
  });
  const past = out.filter((tr) => tr.past).sort((a, b) => String(b.end).localeCompare(String(a.end)));
  const shared = upcoming.filter(canPlanDay);
  return { trips: [...upcoming, ...past], upcoming, past, shared, sharedNext: shared[0] || null };
}

/** "Plan samen een dag" only on a trip you are both on that has not ended. */
export function canPlanDay(trip) {
  return Boolean(trip && trip.shared && !trip.past);
}

/** The day a day plan starts on: the trip's first day, or today once it runs. */
export function planDayDate(trip, today) {
  if (!trip || !isIso(trip.start)) return today;
  return trip.start.slice(0, 10) < today ? today : trip.start.slice(0, 10);
}

/**
 * What an empty place says and the one way on (comp v13 A3, A4).
 *   where        'page' (she shares no trips), 'up' or 'past' (a tab of the sheet)
 *   sharedNext   your next trip together, or null
 *   canNewTrip   the new group flow is there
 * Returns i18n keys: { title, line, action } with action 'planTrip',
 * 'planDay' or null (no next step, no button).
 */
export function emptyOf(where, { sharedNext = null, canNewTrip = false } = {}) {
  if (where === 'past') {
    return { title: 'fp.noPastTitle', line: 'fp.noPastLine', action: sharedNext ? 'planDay' : null };
  }
  if (where === 'up') return { title: 'fp.noComingTitle', line: 'fp.noneLine', action: canNewTrip ? 'planTrip' : null };
  return { title: 'fp.noneTitle', line: 'fp.noneLine', action: canNewTrip ? 'planTrip' : null };
}

/** "oktober", or "oktober 2025" when it is not this year: the month you became friends. */
export function sinceMonth(createdAt, lang, today) {
  if (!createdAt) return '';
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return '';
  const sameYear = isIso(today) && d.getUTCFullYear() === Number(today.slice(0, 4));
  try {
    return new Intl.DateTimeFormat(dateLocale(lang), { month: 'long', ...(sameYear ? {} : { year: 'numeric' }), timeZone: 'UTC' }).format(d);
  } catch {
    return '';
  }
}

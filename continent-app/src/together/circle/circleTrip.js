/**
 * The one stop a circle's trip starts with (auth/circles.js makeCircleTrip;
 * K1 round 4, lane G). Its `choices` are the group's when the group has a
 * style (groupPricer.tripChoicesOf), so the trip prices at the group's
 * party, bed, table and extras. Without a style the stop still carries the
 * group's headcount (`party`, the joined members), so the trip never prices
 * at the planner's default of two. Pure, so a node test reads it (circles.js
 * needs the browser).
 */
export function circleTripStop({ destId, city, country, start, end, choices = null, party = 0 }) {
  const own = choices && typeof choices === 'object' ? choices : null;
  const next = own || (validParty(party) ? { groupSize: party } : null);
  return {
    destinationId: destId, city, country, arriveDate: start, departDate: end,
    ...(next ? { choices: next } : {}),
  };
}

const validParty = (n) => Number.isInteger(n) && n > 0 && n <= 50;

/**
 * A group's trip made before round 4 has no party on its first stop, so
 * every screen priced it for two (useTripPlanner.loadPlan, myTrips.js
 * plannerStateFromPlan: `groupSize || 2`). Read back, such a trip takes its
 * group's joined headcount (K1 round 4 follow-up); the next save from Plan
 * writes it down. A party the trip already holds always wins.
 *   choices  the first stop's stored choices (or null)
 *   party    the group's joined members, or 0 when the trip is not a group's
 */
export function withCircleParty(choices, party) {
  const own = choices && typeof choices === 'object' ? choices : null;
  if (own && validParty(own.groupSize)) return choices;
  if (!validParty(party)) return choices;
  return { ...(own || {}), groupSize: party };
}

/** The joined headcount of each group trip: Map trip_plan_id -> count. */
export function partyByPlan(circles, members) {
  const joined = new Map();
  for (const m of members || []) {
    if (m?.status !== 'joined' || !m.circle_id) continue;
    joined.set(m.circle_id, (joined.get(m.circle_id) || 0) + 1);
  }
  const out = new Map();
  for (const c of circles || []) {
    const n = joined.get(c?.id) || 0;
    if (c?.trip_plan_id && n > 0) out.set(c.trip_plan_id, n);
  }
  return out;
}

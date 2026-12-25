/**
 * What a stop carries besides its place, nights and activities: its own bed
 * type (T842) and its day trips (T843, [{ destinationId, day }]). Every step
 * that rebuilds a stop (the seed, the hand-over, the planner's load) named
 * its fields one by one and dropped these two, so a kept trip opened again
 * without its day trips (H-6). They all ask here now.
 */
import { STAY_TIERS } from '../stayPrice.js';

const MAX_DAY_TRIPS = 20;

export function stopParts(s) {
  const trips = (Array.isArray(s?.dayTrips) ? s.dayTrips : [])
    .filter((d) => d && d.destinationId)
    .slice(0, MAX_DAY_TRIPS)
    .map((d) => ({ ...d, destinationId: String(d.destinationId) }));
  return {
    ...(STAY_TIERS.includes(s?.stayTier) ? { stayTier: s.stayTier } : {}),
    ...(trips.length ? { dayTrips: trips } : {}),
  };
}

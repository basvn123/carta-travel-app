/**
 * groupTripStyle.js, a trip made from a group keeps the group's style (K1,
 * Friends round 4, lane G; decision-b.md section 5). Pure.
 *
 * A circle's trip is written with the group's style on its first stop
 * (together/circle/groupPricer.js tripChoicesOf): `priceRequest` (bed, table,
 * extras) and `style` (the label, with `group: { id, name }`). Plan prices
 * that trip from these, not from whoever opens it, and a save from Plan
 * writes them back as they were: without this override the planner took
 * the editor's own bed, table and extras (useTripPlanner) and the next
 * member to save overwrote the group's figure with theirs.
 *
 *   styleOverrideOf(choices)   the override a saved trip's first stop holds,
 *                              or null for a trip of one's own
 *   pricedWith(override, own)  the bed, table and extras a trip prices at
 */
import { normalizeExtras } from './price/extras.js';

export function styleOverrideOf(choices) {
  const c = choices && typeof choices === 'object' ? choices : {};
  const label = c.style && typeof c.style === 'object' ? c.style : null;
  const group = label?.group;
  const pr = c.priceRequest;
  if (!group || !(group.id || group.name) || !pr || typeof pr !== 'object') return null;
  return {
    stay: typeof pr.stay === 'string' && pr.stay ? pr.stay : null,
    lifestyle: pr.lifestyle && typeof pr.lifestyle === 'object' ? pr.lifestyle : null,
    extras: normalizeExtras(pr.extras),
    groupSize: Number.isInteger(c.groupSize) && c.groupSize > 0 ? c.groupSize : null,
    label,
  };
}

/** The bed, table and extras a trip prices at: the group's when the trip
 *  holds an override, else the traveller's own. */
export function pricedWith(override, { stayTier = 'home', lifestyle = null, extras = null } = {}) {
  if (!override) return { stayTier, lifestyle, extras };
  return {
    stayTier: override.stay || stayTier,
    lifestyle: override.lifestyle || lifestyle,
    extras: override.extras,
  };
}

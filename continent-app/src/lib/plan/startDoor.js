/**
 * startDoor.js, what a door that plans a trip asks of the one Plan flow
 * (K1 Plan round 1, owner note 73 b: "one Plan flow, many doors, no new
 * flows"). PlanFlow's startTrip reads it, so Plan home's doors (Plan met
 * Viantra, Naar, Verras me, Zoals, Met vrienden) and a seed from another tab
 * (App's openPlan, Vrienden's carta:plan-group event) all enter the same way.
 *
 *   startDoor(door, { underWay }) -> { seed, text, tell, fast, kindSheet } or null
 *
 *   door.tell       open Tell, the flow's first question (Naar, a booking)
 *   door.text       a line already typed, read on Tell
 *   door.fast       Verras me: straight to the priced trips
 *   door.seed       a PlanSeed a door built (lib/plan/seed.js)
 *   door.group      Met vrienden: { group, place } as doorGroups gives it;
 *                   the seed is Vrienden's own (seedWriters friendsSeed)
 *   door.kindSheet  false for a door that names its trip
 *   underWay        a trip of the traveller's is under way today
 *
 * The trip-kind sheet ("a new trip or the one you are on", T1103) is asked
 * only while a trip is under way, and only on Plan home's own doors: a seed
 * from another tab or a group already says which trip it is. Null when a
 * group door has nothing to seed (no group id).
 *
 * Pure, so node tests hold it (tests/planStartDoor.test.mjs).
 */
import { friendsSeed } from './seedWriters.js';

export function startDoor(door = {}, { underWay = false } = {}) {
  const d = door || {};
  const seed = d.group ? friendsSeed(d.group.group, d.group.place || {}) : d.seed || null;
  if (d.group && !seed) return null;
  const text = String(d.text || '');
  const tell = Boolean(d.tell || text.trim());
  const named = d.kindSheet === false || Boolean(d.group);
  return {
    seed,
    text,
    tell,
    fast: Boolean(d.fast) && !tell,
    kindSheet: Boolean(underWay) && !named,
  };
}

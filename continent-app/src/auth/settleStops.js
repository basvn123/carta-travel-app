/**
 * The stays of an account's trip on their way in and out (ROADMAP D15; pure
 * beside planner/dayPlanStore.js, used by tripPlanStorage.js).
 *
 * In: retired place pages are resolved on read; the rows in the account stay as
 * they are. Two stays in a row that became one place read as one, and the day
 * picks kept beside the trip move with them.
 * Out: a save writes the resolved stays, and with that the old ones would be
 * gone. They ride along on the first stay (`choices.placesWas`), so a device or
 * a fellow planner whose picks still have the old numbering can move them too.
 */
import { namesRetiredPlace } from '../lib/placeAlias.js';
import { settlePlaces } from '../lib/placeSettle.js';
import { settlePlan, staysBefore } from '../planner/dayPlanStore.js';

export function settleStops(planId, rows) {
  if (!rows?.length || !namesRetiredPlace(JSON.stringify(rows))) return rows;
  const was = rows[0].choices?.placesWas;
  let stops = rows;
  if (was) {
    const { placesWas: _was, ...choices } = rows[0].choices;
    stops = [{ ...rows[0], choices }, ...rows.slice(1)];
  }
  // A stay saved with an old id again (another device on the old app) is the newer word.
  const old = namesRetiredPlace(JSON.stringify(stops));
  settlePlan(planId, old ? stops : was);
  return old ? settlePlaces({ stops }).stops : stops;
}

/** The first stay's choices for a save, with the stays from before where there are any. */
export function choicesToSave(planId, choices) {
  const placesWas = staysBefore(planId);
  return placesWas ? { ...choices, placesWas } : choices;
}

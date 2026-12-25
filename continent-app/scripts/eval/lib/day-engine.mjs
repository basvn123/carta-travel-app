/**
 * E8 at `new` for the golden set day-feasibility.json: timeDay, the clock with
 * the way back in it. Same answer shape as dayOld in logic-engines.mjs, which
 * registers it as E8's new path.
 */
import { timeDay, DAY_END_MIN, DINNER_EARLIEST_MIN } from '../../../src/planner/daySchedule.js';

export function dayNew(c) {
  const stops = c.stops;
  const s = timeDay({
    items: stops, legMin: (i) => stops[i].legAfterMin ?? null, dwellMin: (it) => it.dwellMin,
    stayLegMin: c.stayLegMin || 0, returnLegMin: c.returnLegMin || 0,
  });
  const gaps = s.rows.slice(1).map((r, i) => r.arriveMin - s.rows[i].departMin);
  return {
    fits: s.homeMin <= DAY_END_MIN,
    legsInOrder: gaps.every((g, i) => g >= (stops[i].legAfterMin ?? 0)),
    dinnerNotEarly: !s.dinner || s.dinner.startMin >= DINNER_EARLIEST_MIN,
    lunchBetweenStops: !s.lunch || s.lunch.startMin === s.rows[s.lunch.afterIndex].departMin,
    endMin: s.endMin,
  };
}

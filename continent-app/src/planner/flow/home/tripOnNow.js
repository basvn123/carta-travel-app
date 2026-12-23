/**
 * tripOnNow.js, the trip under way today and which day of it this is (K1,
 * Plan round 1b, comp v6-7): "Ik ben nu op reis" names it, "Testgroep, dag
 * 16 van 25". Pure, so node tests hold it (tests/planTripOnNow.test.mjs).
 * Dates are ISO days; a trip without both dates is never under way, as in
 * flowGraph.js tripUnderWay.
 */

const DAY = 86400000;
const at = (iso) => Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`);

/**
 * The first trip under way on `today`: { name, day, days }, the day counted
 * from 1 on the start day, the days from start to end inclusive; else null.
 */
export function tripOnNow(trips, today) {
  const now = at(today);
  if (!Number.isFinite(now)) return null;
  for (const x of trips || []) {
    if (!x?.start || !x?.end) continue;
    const a = at(x.start);
    const b = at(x.end);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a > now || b < now) continue;
    return { name: String(x.name || '').trim(), day: Math.round((now - a) / DAY) + 1, days: Math.round((b - a) / DAY) + 1 };
  }
  return null;
}

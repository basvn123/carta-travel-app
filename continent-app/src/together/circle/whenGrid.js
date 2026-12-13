/**
 * whenGrid.js, Wanneer's month heat grid as plain data (K1, Friends round 5,
 * comp v13 board D; owner note 67 j: the part under the dates "clearer and
 * more visual"). Pure, node-tested (`tests/circleWhenGrid.test.mjs`).
 *
 *   monthGrid(ym, counts, total, win)
 *     -> { lead, cells: [{ day, iso, count, level, best, edge }] }
 *        lead   blank cells before day 1; the week starts on Monday, so a
 *               month that starts on a Sunday has 6
 *        count  joined members free that day (window.js dayCounts)
 *        level  0 to 3, darker as more are free (heatLevel)
 *        best   the day is inside the best window (bestWindow)
 *        edge   'a' the window's first day, 'b' its last, 'ab' both, else ''
 *   heatLevel(count, total)   -> 0 none, then 1 to 3 in thirds of the group
 *   heatSteps(total)          -> the legend: [{ level, from, to }] per step
 *                                that some count can reach
 *   monthsSpan(availability, ids) -> every 'YYYY-MM' from the first range to
 *                                the last, so the grid can step between them
 *   notYet(ids, availability) -> the joined members who gave no dates
 */
const pad = (n) => String(n).padStart(2, '0');

export function daysIn(ym) {
  return new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
}

/** Blank cells before the 1st, Monday first (getUTCDay: Sunday is 0). */
export function leadOf(ym) {
  const first = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1));
  return (first.getUTCDay() + 6) % 7;
}

export function heatLevel(count, total) {
  if (!(count > 0) || !(total > 0)) return 0;
  return Math.min(3, Math.max(1, Math.ceil((count * 3) / total)));
}

export function heatSteps(total) {
  const out = [];
  for (let level = 1; level <= 3; level += 1) {
    const counts = [];
    for (let n = 1; n <= total; n += 1) if (heatLevel(n, total) === level) counts.push(n);
    if (counts.length) out.push({ level, from: counts[0], to: counts[counts.length - 1] });
  }
  return out;
}

export function monthGrid(ym, counts, total, win = null) {
  const n = daysIn(ym);
  const cells = [];
  for (let day = 1; day <= n; day += 1) {
    const iso = `${ym}-${pad(day)}`;
    const count = (counts && typeof counts.get === 'function' ? counts.get(iso) : counts?.[iso]) || 0;
    const best = Boolean(win && iso >= win.start && iso <= win.end);
    const edge = best ? `${iso === win.start ? 'a' : ''}${iso === win.end ? 'b' : ''}` : '';
    cells.push({ day, iso, count, level: heatLevel(count, total), best, edge });
  }
  return { lead: leadOf(ym), cells };
}

export function addMonths(ym, k) {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + k, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export function monthsSpan(availability, ids = null) {
  const keep = ids ? new Set(ids) : null;
  let lo = null;
  let hi = null;
  for (const r of availability || []) {
    if (!r?.start_date || !r?.end_date || (keep && !keep.has(r.user_id))) continue;
    const a = r.start_date.slice(0, 7);
    const b = r.end_date.slice(0, 7);
    if (lo == null || a < lo) lo = a;
    if (hi == null || b > hi) hi = b;
  }
  if (lo == null) return [];
  const out = [];
  for (let m = lo; m <= hi && out.length < 24; m = addMonths(m, 1)) out.push(m);
  return out;
}

export function notYet(ids, availability) {
  const gave = new Set((availability || []).map((r) => r?.user_id));
  return (ids || []).filter((id) => !gave.has(id));
}

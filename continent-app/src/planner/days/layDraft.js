/**
 * layDraft.js: lays drafted days into a plan that may have changed while the
 * draft was being made (ROADMAP G4). A draft waits for the full list of places
 * and, with E8, for footpaths, up to eight seconds, and an AI answer for the
 * bot; what the traveller did to the plan in that time was written over.
 *
 * Kept: every day that was not drafted, as it is now; a place added to a
 * drafted day during the wait (at its end). Left out: a place taken off the
 * stay during the wait, and one that went to another day in the meantime.
 */

/**
 * Whether what was planned still has its place in the plan: the same plan, the same town there
 * and, for one day, the day still in it and on its date. An answer is a list of numbers into one
 * town's places, so in another town they are other places.
 *   live  { planId, towns: [destination id], stays: [the plan's stops] } as the plan is now
 *   stop  the town as it was when the wait began
 */
export function stillThere(live, { planId, stop, stopIdx, dayIdx = null }) {
  if (live.planId !== planId || live.towns?.[stopIdx] !== stop?.destination_id) return false;
  const now = live.stays?.[stopIdx];
  return dayIdx == null || !now || (dayIdx < now.nights && now.arrive_date === stop?.arrive_date);
}

/**
 * @param {object} o
 * @param {Record<string, Record<string, number[]>>} o.now     the plan as it is
 * @param {Record<string, Record<string, number[]>>} o.before  the plan when the draft began
 * @param {number} o.stopIdx
 * @param {Array<[number, number[]]>} o.lists  [day, places] of every drafted day
 * @param {boolean} [o.whole]  the whole stay was drafted: days outside `lists` go, an empty day has no list
 */
export function layDraft({ now, before, stopIdx, lists, whole = false }) {
  const was = before?.[stopIdx] || {};
  const is = now?.[stopIdx] || {};
  const drafted = new Set(lists.map(([di]) => String(di)));
  const nowAll = new Set(Object.values(is).flat());
  const gone = new Set(Object.values(was).flat().filter((i) => !nowAll.has(i)));
  const taken = new Set(whole ? [] : Object.entries(is).filter(([di]) => !drafted.has(di)).flatMap(([, l]) => l || []));
  const laid = new Set(lists.flatMap(([, l]) => l));
  const stay = whole ? {} : { ...is };
  for (const [di, list] of lists) {
    const had = new Set(was[di] || []);
    const added = (is[di] || []).filter((i) => !had.has(i) && !laid.has(i));
    const day = [...list.filter((i) => !gone.has(i) && !taken.has(i)), ...added];
    if (day.length || !whole) stay[di] = day;
  }
  return { ...now, [stopIdx]: stay };
}

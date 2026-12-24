// Clock model for a planned day. The timeline used to be purely ordinal
// ("stop 3 of 6"); this walks the same ordered stops with the per-kind dwell
// estimates and the real (or estimated) legs between them to produce arrival
// and departure clock times, a lunch pause once the morning runs past it, and
// the honest leftover: how much of the day is still open to fill. Pure
// functions, shared by the timeline UI and the calendar (.ics) export so both
// speak the same times.

export const DAY_START_MIN = 9 * 60 + 30; // matches the AI planner's 09:30 start
export const DAY_END_MIN = 18 * 60;       // "open time" measures to a 18:00 dinner
export const LUNCH_EARLIEST_MIN = 12 * 60 + 30;
export const LUNCH_BREAK_MIN = 45;
// Below this leftover the day is effectively full; suggesting more would just
// pack it. Matches the classic 45-minute usable-gap threshold.
export const GAP_SUGGEST_MIN = 45;
// Straight-line fallback when a leg's minutes are unknown (no coords yet).
const UNKNOWN_LEG_MIN = 15;

/** Minutes-from-midnight to a 24h clock label ("09:30"). */
export function fmtClock(min) {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60) % 24;
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Same clock, rounded out to the nearest quarter hour. A holiday runs on
 *  "around four-ish", not on 16:07, so every time the traveller actually reads
 *  is softened; the exact minutes stay in the model for the calendar export. */
export function fmtClockLoose(min, stepMin = 15) {
  return fmtClock(Math.round(Math.max(0, min) / stepMin) * stepMin);
}

export const DINNER_EARLIEST_MIN = 18 * 60;
export const DINNER_BREAK_MIN = 75;

/**
 * The three parts of a day (T501, roadmap 1.3d, owner T492-c and T492-l):
 * Morning to 12:00, Afternoon to 17:00, Evening after. A gentle suggestion
 * the traveller can opt into ("Parts of the day"), never a timetable: the
 * minute clock keeps running underneath, and a stop belongs to the part it
 * starts in. `fromMin` is where a stop pinned to the part waits until;
 * `untilMin` is exclusive. Midday is gone: lunch heads the afternoon.
 */
export const DAY_BANDS = [
  { key: 'morning', labelKey: 'day.phaseMorning', fromMin: 0, untilMin: 12 * 60 },
  { key: 'afternoon', labelKey: 'day.phaseAfternoon', fromMin: 12 * 60, untilMin: 17 * 60 },
  { key: 'evening', labelKey: 'day.phaseEvening', fromMin: 17 * 60, untilMin: Infinity },
];

/** The part a given minute-of-day falls in. Never returns undefined. */
export function dayPhase(min) {
  const m = Math.max(0, Math.round(min || 0));
  return DAY_BANDS.find((p) => m < p.untilMin) || DAY_BANDS[DAY_BANDS.length - 1];
}

/** Position of a part by key (0 morning, 1 afternoon, 2 evening); -1 unknown. */
export function bandIndex(key) {
  return DAY_BANDS.findIndex((b) => b.key === key);
}

/** The minute a stop pinned to `key` may start at the earliest (0 = no wait). */
export function bandStartMin(key) {
  const b = DAY_BANDS[bandIndex(key)];
  return b ? b.fromMin : 0;
}

/** The part each row of a schedule starts in, as keys aligned to the rows. */
export function rowBands(schedule) {
  return (schedule?.rows || []).map((r) => dayPhase(r.arriveMin).key);
}

/**
 * Move a stop one place earlier or later with a tap (T501, no drag). Inside
 * a part it swaps with its neighbour; at the edge of a part it crosses into
 * the next part, one part at a time, by pinning the stop to that part (a pin
 * means "not before this part starts"). When a pin cannot pull a stop into
 * the earlier part (the stop before it runs on past the boundary) it jumps
 * over that stop instead.
 *
 *   order     the day's stop ids in walking order
 *   pins      { [id]: bandKey } the parts stops are pinned to
 *   i, dir    the row and -1 (earlier) or 1 (later)
 *   bandsFor  (order, pins) => band keys aligned to order (the clock)
 *
 * Returns { order, pins } or null when the stop cannot move that way.
 */
export function moveStopInDay({ order, pins = {}, i, dir, bandsFor }) {
  const n = order.length;
  if (i < 0 || i >= n || !dir) return null;
  const bands = bandsFor(order, pins);
  const b = bandIndex(bands[i]);
  const id = order[i];
  const swap = (j) => {
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  };
  if (dir < 0) {
    if (i > 0 && bands[i - 1] === bands[i]) return { order: swap(i - 1), pins };
    if (b <= 0) return i > 0 ? { order: swap(i - 1), pins } : null;
    const tryPins = { ...pins, [id]: DAY_BANDS[b - 1].key };
    if (b - 1 === 0) delete tryPins[id];
    const after = bandsFor(order, tryPins);
    if (bandIndex(after[i]) < b || i === 0) return { order, pins: tryPins };
    const jumped = { ...pins };
    const prevBand = bands[i - 1];
    if (bandIndex(prevBand) > 0) jumped[id] = prevBand; else delete jumped[id];
    return { order: swap(i - 1), pins: jumped };
  }
  if (i < n - 1 && bands[i + 1] === bands[i]) return { order: swap(i + 1), pins };
  if (b >= DAY_BANDS.length - 1 || b < 0) return null;
  return { order, pins: { ...pins, [id]: DAY_BANDS[b + 1].key } };
}

/** Whether a row can move earlier or later at all, for the menu's state. */
export function canMoveStop(bands, i, dir) {
  const b = bandIndex(bands[i]);
  if (dir < 0) return i > 0 || b > 0;
  return i < bands.length - 1 || (b >= 0 && b < DAY_BANDS.length - 1);
}

/**
 * Where a stop added to a part goes (T501): at the end of that part, before
 * the first stop of a later part, pinned to it so the clock starts it there.
 * `band` null appends it to the end of the day with no pin.
 * Returns { order, pins }.
 */
export function insertStopInBand({ order, pins = {}, id, band, bands }) {
  if (!band || bandIndex(band) < 0) return { order: [...order, id], pins };
  const target = bandIndex(band);
  let at = order.length;
  for (let k = 0; k < order.length; k += 1) {
    if (bandIndex(bands[k]) > target) { at = k; break; }
  }
  const next = [...order];
  next.splice(at, 0, id);
  const nextPins = { ...pins };
  if (target > 0) nextPins[id] = band; else delete nextPins[id];
  return { order: next, pins: nextPins };
}

/**
 * "Best route" inside the parts (T501, owner T492-e): each part keeps its
 * stops; only the order within a part is improved. `optimize(ids, anchor)`
 * is the walking-order solver; `anchorOf(lastId)` gives the start of a part
 * (null for the first part, the last stop of the part before for the rest).
 */
export function optimizeWithinBands({ order, bands, optimize, anchorOf }) {
  const groups = [];
  order.forEach((id, k) => {
    const last = groups[groups.length - 1];
    if (last && last.band === bands[k]) last.ids.push(id);
    else groups.push({ band: bands[k], ids: [id] });
  });
  const out = [];
  groups.forEach((g, gi) => {
    const anchor = anchorOf(gi === 0 ? null : out[out.length - 1]);
    out.push(...(g.ids.length > 1 ? optimize(g.ids, anchor) : g.ids));
  });
  return out;
}

/** The pins of one day, with stops no longer on it and morning pins dropped. */
export function prunePins(pins, order) {
  const keep = new Set(order.map(String));
  return Object.fromEntries(Object.entries(pins || {}).filter(([id, b]) => keep.has(String(id)) && bandIndex(b) > 0));
}

/** "09:30" -> minutes past midnight, or null for anything unparseable. The AI
 *  returns its arrival times as clock strings. */
export function clockToMin(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/**
 * Phase labels for a list of AI stops, announced ONCE per block instead of a
 * clock on every row. Returns a sparse array of i18n keys aligned to `stops`:
 * entry i is the label to print above stop i, or null when that stop just
 * continues the block before it. A stop with no parseable time inherits the
 * running block rather than restarting one.
 */
export function stopPhaseLabels(stops) {
  const out = [];
  let prev = null;
  (stops || []).forEach((s, i) => {
    const min = clockToMin(s?.arrive);
    const key = min == null ? prev : dayPhase(min).labelKey;
    out[i] = key && key !== prev ? key : null;
    if (key) prev = key;
  });
  return out;
}

/**
 * Build the day's clock schedule.
 *   items       - today's stops, already in walking order
 *   legMin(i)   - minutes from stop i to stop i+1 (null/undefined = unknown)
 *   dwellMin(x) - minutes spent at stop x
 *   stayLegMin  - minutes of the door -> first stop leg (0 = no stay anchor)
 *   startMin    - when the day starts (defaults to 09:30)
 *
 * Returns { rows, lunch, endMin, freeMin }:
 *   rows[i]  - { arriveMin, departMin } aligned to items
 *   lunch    - { afterIndex, startMin, endMin } | null; slotted into the first
 *              pause between stops after 12:30, never mid-visit
 *   endMin   - when the last visit wraps up
 *   freeMin  - minutes still open before DAY_END_MIN (never negative)
 */
export function buildDaySchedule({
  items, legMin, dwellMin, stayLegMin = 0, startMin = DAY_START_MIN, pinOf = null,
}) {
  let t = startMin + Math.max(0, Math.round(stayLegMin || 0));
  const rows = [];
  let lunch = null;
  let dinner = null;
  (items || []).forEach((it, i) => {
    // A stop pinned to a part of the day waits for that part (T501): the
    // gap before it is free time, never a stretched visit.
    const pin = pinOf ? pinOf(it, i) : null;
    const arriveMin = Math.max(t, bandStartMin(pin));
    const departMin = arriveMin + Math.max(0, Math.round(dwellMin(it) || 0));
    rows.push({ arriveMin, departMin });
    t = departMin;
    if (i < items.length - 1) {
      if (!lunch && departMin >= LUNCH_EARLIEST_MIN) {
        lunch = { afterIndex: i, startMin: t, endMin: t + LUNCH_BREAK_MIN };
        t += LUNCH_BREAK_MIN;
      } else if (!dinner && departMin >= DINNER_EARLIEST_MIN) {
        dinner = { afterIndex: i, startMin: t, endMin: t + DINNER_BREAK_MIN };
        t += DINNER_BREAK_MIN;
      }
      const l = legMin(i);
      t += Math.max(0, Math.round(l == null ? UNKNOWN_LEG_MIN : l));
    }
  });
  // Dinner (T501): slotted in the loop after the first visit that ends at or
  // past 18:00 with more to come; otherwise after the last visit, never
  // before 18:00. It has no amount of its own: the food is already in the
  // day's price.
  if (!dinner && rows.length) {
    const at = Math.max(t, DINNER_EARLIEST_MIN);
    dinner = { afterIndex: rows.length - 1, startMin: at, endMin: at + DINNER_BREAK_MIN };
  }
  return {
    rows,
    lunch,
    dinner,
    endMin: t,
    freeMin: Math.max(0, DAY_END_MIN - t),
  };
}

// ---- E8: the one day clock ----
// Behind flag E8 (planner/dayClock.js picks). The old buildDaySchedule above stays the
// path that ships until the flag flips.

/**
 * The numbers every clock of a day shares.
 *   streetFactor  street km for a straight km. Measured on the walking router, 1,520 legs
 *                 between sights in 200 towns: median 1.37 (2026-12-24); it was 1.25, 1.3 or
 *                 nothing, by screen
 *   walkKmh       strolling speed by who walks
 *   betweenMin    out of one sight and into the next, on top of the way: the door, a photo, a hill.
 *                 Nothing here knows heights, and a longer walk climbs more often: 50 m or more
 *                 on 3% of walks under 1 km, 8% to 1.5 km, 14% past that (1,801 walks, 2026-12-24)
 *   strollMin     so past this many minutes on the way, half of every extra minute comes on top
 *   maxWalkKm     the longest single walk before a bus is the honest answer
 */
export const DAY = Object.freeze({
  streetFactor: 1.35,
  betweenMin: 6,
  strollMin: 13,
  walkKmh: Object.freeze({ adults: 4.5, group: 3.8, smallChild: 3.5, stepFree: 3.4 }),
  maxWalkKm: Object.freeze({ adults: 3, group: 3, smallChild: 2, stepFree: 0.9 }),
  maxDayWalkKm: Object.freeze({ adults: 12, group: 12, smallChild: 6, stepFree: 3 }),
  rideKmh: 20,
  rideStreetFactor: 1.4,
  rideWaitMin: 8,
  rideFloorMin: 10,
  lunchFromMin: 11 * 60 + 30,
  lunchUntilMin: 14 * 60 + 30,
});

/** Who sets the pace of the day: { stepFree, smallChild, groupSize } to a key of DAY.walkKmh. */
export function paceOf({ stepFree = false, smallChild = false, groupSize = 2 } = {}) {
  if (stepFree) return 'stepFree';
  if (smallChild) return 'smallChild';
  return groupSize >= 5 ? 'group' : 'adults';
}

/** The way itself plus what it takes to leave one sight and be in the next. */
const wayMin = (min) => min + DAY.betweenMin + Math.round(Math.max(0, min - DAY.strollMin) / 2);

const EARTH_KM = 6371;
const rad = (d) => (d * Math.PI) / 180;
const placedAt = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon);
function straightKm(a, b) {
  const s = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Minutes for a bus or tram hop nobody has looked up, from the straight line. */
export function rideMinutesFor(km) {
  return Math.max(DAY.rideFloorMin, Math.round(((km || 1) * DAY.rideStreetFactor / DAY.rideKmh) * 60) + DAY.rideWaitMin);
}

/** Minutes for a walk of so many street km. */
export const walkMinutesFor = (km, party = {}) => Math.max(1, Math.round((km / DAY.walkKmh[paceOf(party)]) * 60));

/** The leg between two points when no router has answered: a walk, or a ride past what this party walks. */
export function estimateLeg(a, b, party = {}) {
  if (!placedAt(a) || !placedAt(b)) return null;
  const straight = straightKm(a, b);
  const km = straight * DAY.streetFactor;
  return km > DAY.maxWalkKm[paceOf(party)]
    ? { mode: 'ride', status: 'far', km, straightKm: straight, min: rideMinutesFor(straight), estimated: true }
    : { mode: 'walk', status: 'ok', km, straightKm: straight, min: walkMinutesFor(km, party), estimated: true };
}

/**
 * The day's clock. Same input and rows as buildDaySchedule, with three rules it lacks:
 *   returnLegMin  the way back is part of the day: homeMin, and freeMin counts to it (I-4)
 *   lunch         the pause between two visits closest to 12:30 inside 11:30 to 14:30, so a long
 *                 visit is eaten before or after, never at four in the afternoon (I-5)
 *   nothing wraps: an end past midnight is over 1440 (I-3)
 */
export function timeDay({
  items, legMin, dwellMin, stayLegMin = 0, returnLegMin = 0, startMin = DAY_START_MIN, pinOf = null,
}) {
  const list = items || [];
  const dwell = list.map((it) => Math.max(0, Math.round(dwellMin(it) || 0)));
  const legs = list.map((_, i) => (i < list.length - 1 ? wayMin(Math.max(0, Math.round(legMin(i) ?? UNKNOWN_LEG_MIN))) : 0));
  const pins = list.map((it, i) => bandStartMin(pinOf ? pinOf(it, i) : null));
  const wayThere = Math.max(0, Math.round(stayLegMin || 0));
  const run = (lunchAfter, dinnerAfter) => {
    let t = startMin + (wayThere ? wayMin(wayThere) : 0);
    return list.map((_, i) => {
      const arriveMin = Math.max(t, pins[i]);
      const departMin = arriveMin + dwell[i];
      t = departMin + (i === lunchAfter ? LUNCH_BREAK_MIN : 0) + (i === dinnerAfter ? DINNER_BREAK_MIN : 0) + legs[i];
      return { arriveMin, departMin };
    });
  };
  const last = list.length - 1;
  let rows = run(-1, -1);
  let lunchAfter = -1;
  // A morning that ends by itself before half past one eats afterwards.
  if (last > 0 && rows[last].departMin > 13 * 60 + 30) {
    let far = Infinity;
    for (let i = 0; i < last; i += 1) {
      const at = rows[i].departMin;
      if (at >= DAY.lunchFromMin && at <= DAY.lunchUntilMin && Math.abs(at - LUNCH_EARLIEST_MIN) < far) {
        far = Math.abs(at - LUNCH_EARLIEST_MIN);
        lunchAfter = i;
      }
    }
    if (lunchAfter < 0) lunchAfter = rows.findIndex((r, i) => i < last && r.departMin > DAY.lunchUntilMin && (i === 0 || rows[i - 1].departMin < DAY.lunchFromMin));
    if (lunchAfter >= 0) rows = run(lunchAfter, -1);
  }
  const dinnerAfter = rows.findIndex((r, i) => i < last && r.departMin >= DINNER_EARLIEST_MIN);
  if (dinnerAfter >= 0) rows = run(lunchAfter, dinnerAfter);
  const endMin = rows.length ? rows[last].departMin : startMin + wayThere;
  const homeMin = endMin + Math.max(0, Math.round(returnLegMin || 0));
  const lunch = lunchAfter >= 0
    ? { afterIndex: lunchAfter, startMin: rows[lunchAfter].departMin, endMin: rows[lunchAfter].departMin + LUNCH_BREAK_MIN } : null;
  let dinner = null;
  if (rows.length) {
    const i = dinnerAfter >= 0 ? dinnerAfter : last;
    const at = Math.max(rows[i].departMin, DINNER_EARLIEST_MIN);
    dinner = { afterIndex: i, startMin: at, endMin: at + DINNER_BREAK_MIN };
  }
  return { rows, lunch, dinner, endMin, homeMin, freeMin: Math.max(0, DAY_END_MIN - homeMin) };
}

// I-16: how many candidates a chat plan sends, by days. A multi-day plan chose from about
// three places a day at a flat 24; 12 plus 10 a day is capped at what the server reads.
export const DECK_BASE = 12;
export const DECK_PER_DAY = 10;
export const DECK_MAX = 28;
export function deckSize(days) {
  return Math.min(DECK_MAX, DECK_BASE + DECK_PER_DAY * Math.max(1, Math.round(Number(days) || 1)));
}

/**
 * I-14: for each row of a day, its position among the rows that have
 * coordinates (-1 for a row without). A route is drawn through placed stops
 * only, so the leg after row i is route.legs[placedIndex[i]] (plus any lead),
 * and only when row i and the next row are both placed.
 */
export function placedIndex(items) {
  let n = 0;
  return (items || []).map((it) => (Number.isFinite(it?.lat) && Number.isFinite(it?.lon) ? n++ : -1));
}

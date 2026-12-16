/*
 * Your trips on Plan home (K1, Plan round 1, lane R, owner notes 71 to 75):
 * the pure parts of the section, so they are tested without a browser.
 *
 *   todayISO()                 the device's own date, YYYY-MM-DD
 *   tripState(trip, today)     'past' | 'upcoming' | 'planning' (T903)
 *   tripsByState(trips, today) { upcoming, planning, past }, each sorted
 *   firstTab(byState)          the segment with a trip, else 'upcoming'
 *   draftFacts(trip)           the draft card's three facts, the ring and
 *                              the next open choice
 *   dayBar(start, end, today)  the day progress of a trip under way, or null
 *   postcardRoute(seed, stops) the postcard's own route, from the trip's id
 *   postmarkDay(iso)           the day of the month the postmark prints
 */

export const TABS = ['upcoming', 'planning', 'past'];

/** Today as YYYY-MM-DD, the device's own date. */
export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** A trip's place on the home (T903): past, upcoming (dated) or planning. */
export function tripState(trip, today = todayISO()) {
  const end = trip.end || trip.start;
  if (end && end < today) return 'past';
  // K1 Plan round 2 (bug 6): dates alone do not make a trip coming. A draft
  // with dates and no route stays in planning; a trip with stops, one in the
  // account, or one already under way is coming.
  if (trip.start && (trip.stopCount > 0 || trip.account || trip.start <= today)) return 'upcoming';
  return 'planning';
}

/**
 * A device trip's stored facts (tripsStore summarize: start, end, stops,
 * planId) read the way Plan home reads them: true when Plan lists it under
 * In planning. Reizen uses it too, so the two tabs agree (bug 21).
 */
export function isPlanningMeta(meta = {}, today = todayISO()) {
  const m = meta || {};
  return tripState({ start: m.start || '', end: m.end || '', stopCount: (m.stops || []).length, account: Boolean(m.planId) }, today) === 'planning';
}

/** The trips per segment: upcoming soonest first, past latest first, drafts newest first. */
export function tripsByState(trips = [], today = todayISO()) {
  const out = { upcoming: [], planning: [], past: [] };
  for (const trip of trips) out[tripState(trip, today)].push(trip);
  out.upcoming.sort((a, b) => a.start.localeCompare(b.start));
  out.past.sort((a, b) => (b.end || b.start).localeCompare(a.end || a.start));
  out.planning.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  return out;
}

/** The segment shown when the traveller has not picked one: the first with a trip. */
export function firstTab(byState) {
  return TABS.find((k) => byState[k]?.length) || 'upcoming';
}

/**
 * A draft's three facts (nights, where, when), how many are chosen (the
 * ring's n of 3) and the next open choice, in the order the card asks for
 * them: where first, then when, then nights; 'go' once all three stand.
 */
export function draftFacts(trip) {
  const nights = trip.nights > 0;
  const where = trip.stopCount > 0;
  const when = Boolean(trip.start || trip.months?.length);
  const done = [nights, where, when].filter(Boolean).length;
  const next = !where ? 'where' : !when ? 'when' : !nights ? 'nights' : 'go';
  return { nights, where, when, done, next };
}

const DAY_MS = 86400000;
const dayNum = (iso) => Math.round(Date.parse(`${iso}T12:00:00Z`) / DAY_MS);

/**
 * The day progress of a trip under way: one segment per day, today marked.
 * A trip of more than MAX_CELLS days draws one bar with a fill instead, so
 * a segment never shrinks under a few pixels. Null before or after the trip.
 *   -> { days, at, cells } with `at` 1-based; `cells` false for the bar
 */
export const MAX_CELLS = 31;
export function dayBar(start, end, today = todayISO()) {
  if (!start) return null;
  const s = dayNum(start);
  const e = dayNum(end || start);
  const now = dayNum(today);
  if (now < s || now > e) return null;
  const days = e - s + 1;
  return { days, at: now - s + 1, cells: days <= MAX_CELLS };
}

/** FNV-1a: the same trip id always draws the same route. */
export function hashSeed(seed) {
  let h = 0x811c9dc5;
  for (const c of String(seed ?? '')) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32: a small, steady generator from one 32-bit seed. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n) => Math.round(n * 10) / 10;
export const POSTCARD_BOX = 168;

/**
 * The two shapes a postcard is drawn in: the square tile (and the small
 * covers), and the wide next-trip card, where the route keeps to the upper
 * part so the name on the fade stays clear. x and y are the share of the
 * box the points may take.
 */
export const POSTCARD_SHAPES = {
  square: { w: POSTCARD_BOX, h: POSTCARD_BOX, x: [24 / 168, 144 / 168], y: [36 / 168, 112 / 168] },
  wide: { w: 320, h: 220, x: [0.14, 0.86], y: [0.24, 0.56] },
};

/**
 * The postcard's route: home plus one point per stop (two to five points;
 * a trip with no stops yet draws four, the idea of a route), spread left to
 * right and up and down by the trip's own seed, joined by one smooth line
 * with a loop of character between points. A wide band low on the card is
 * the land the route crosses.
 *   -> { points: [[x, y]], d, band, w, h }
 */
export function postcardRoute(seed, stops = 0, shape = 'square') {
  const box = POSTCARD_SHAPES[shape] || POSTCARD_SHAPES.square;
  const { w, h } = box;
  const n = stops > 0 ? Math.min(5, Math.max(2, stops + 1)) : 4;
  const rand = rng(hashSeed(seed));
  const left = box.x[0] * w;
  const right = box.x[1] * w;
  const top = box.y[0] * h;
  const bottom = box.y[1] * h;
  const mid = (top + bottom) / 2;
  const step = (right - left) / (n - 1);
  const points = Array.from({ length: n }, (_, i) => {
    const x = left + i * step + (i && i < n - 1 ? (rand() - 0.5) * step * 0.3 : 0);
    // Alternate high and low so the line reads as a journey, never a flat rule.
    const y = i % 2 ? mid + rand() * (bottom - mid) : top + rand() * (mid - top);
    return [r1(x), r1(y)];
  });
  const swing = (bottom - top) * 0.25;
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < n; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const dx = x1 - x0;
    const lift = (i % 2 ? -1 : 1) * swing * (0.75 + rand() * 0.6);
    d += ` C ${r1(x0 + dx * 0.45)} ${r1(y0 + lift)}, ${r1(x1 - dx * 0.45)} ${r1(y1 + lift)}, ${x1} ${y1}`;
  }
  const sx = w / POSTCARD_BOX;
  const by = h * (0.76 + rand() * 0.08);
  const band = `M -12 ${r1(by + 18)} C ${r1(34 * sx)} ${r1(by - 14)}, ${r1(66 * sx)} ${r1(by + 26)}, ${r1(104 * sx)} ${r1(by + 2)} S ${r1(160 * sx)} ${r1(by - 12)}, ${r1(w + 16)} ${r1(by - 22)}`;
  return { points, d, band, w, h };
}

/** The postmark's day of the month, from a trip's first date, or ''. */
export function postmarkDay(iso) {
  const m = /^\d{4}-\d{2}-(\d{2})/.exec(iso || '');
  return m ? String(Number(m[1])) : '';
}

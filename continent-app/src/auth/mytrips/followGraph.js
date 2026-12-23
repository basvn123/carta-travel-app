/* The followed price's time chart, in numbers (K1, reel tabs v2; the owner's
   note 7 on checkpoint F: "clean, insightful, clear axis"). Pure: the sheet
   draws what these return, a test reads them without a browser. Every value
   is a stored point; nothing is smoothed, filled in or guessed. */

const DAY = 86400000;
const toMs = (iso) => { const n = Date.parse(iso || ''); return Number.isFinite(n) ? n : 0; };
const startOfDay = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

// Round steps a price axis can count in: 1, 2, 5, 10, 20, 25, 50, 100...
const STEPS = [];
for (let e = 0; e <= 6; e++) {
  const m = 10 ** e;
  STEPS.push(m, 2 * m);
  if (e) STEPS.push(2.5 * m);
  STEPS.push(5 * m);
}
// The lowest price stands this share of the axis above the bottom tick, so a
// label under its dot never lands on the time axis.
const FLOOR_ROOM = 0.18;

/** Three round ticks that hold every price: [bottom, middle, top]. The axis
 *  need not start at zero; the ticks say where it starts. */
export function priceTicks(lo, hi) {
  // A flat or nearly flat price still gets an axis a few percent of the
  // price tall, so a euro's wobble does not draw as a cliff.
  const least = Math.max(hi * 0.08, 2);
  for (const step of STEPS) {
    if (2 * step < least) continue;
    for (const k of [Math.floor(lo / step), Math.floor(lo / step) - 1]) {
      if (k < 0) continue;
      const base = k * step;
      const roomy = lo - base >= FLOOR_ROOM * 2 * step || (base === 0 && k === Math.floor(lo / step) - 1);
      if (base + 2 * step >= hi && roomy) return [base, base + step, base + 2 * step];
    }
  }
  const step = Math.max(1, Math.ceil(hi / 2));
  return [0, step, 2 * step];
}

/** The stored points on a w x h plot: x by date from the day followed to
 *  today, y by price between the bottom and the top tick. */
export function graphGeometry(pts, w, h, { now = Date.now(), pad = { l: 40, r: 60, t: 30, b: 30 } } = {}) {
  if (!pts?.length) return null;
  const t0 = startOfDay(toMs(pts[0].at));
  const t1 = Math.max(startOfDay(now) + DAY - 1, toMs(pts[pts.length - 1].at), t0 + DAY);
  const vals = pts.map((p) => p.eur);
  const ticks = priceTicks(Math.min(...vals), Math.max(...vals));
  const [lo, , hi] = ticks;
  const X = (ms) => pad.l + ((ms - t0) / (t1 - t0)) * (w - pad.l - pad.r);
  const Y = (v) => pad.t + ((hi - v) / (hi - lo)) * (h - pad.t - pad.b);
  return {
    t0, t1, lo, hi, ticks, X, Y, pad,
    dots: pts.map((p) => ({ x: X(toMs(p.at)), y: Y(p.eur), eur: p.eur, at: toMs(p.at) })),
  };
}

/** The lowest point when it is worth a mark of its own: lower than the price
 *  now and neither the first nor the latest point (those carry their own
 *  figure). Its index, or -1. */
export function lowMark(pts) {
  const n = pts?.length || 0;
  if (n < 3) return -1;
  let at = 0;
  pts.forEach((p, i) => { if (p.eur < pts[at].eur) at = i; });
  return at > 0 && at < n - 1 && pts[at].eur < pts[n - 1].eur ? at : -1;
}

/** What the points say about the price now, or null when they say nothing:
 *  { kind: 'lowNow' } it was never lower, { kind: 'highNow' } never higher,
 *  { kind: 'aboveLow', eur } it has been that much lower. */
export function followInsight(pts) {
  const n = pts?.length || 0;
  if (n < 2) return null;
  const now = pts[n - 1].eur;
  const before = pts.slice(0, -1).map((p) => p.eur);
  if (now < Math.min(...before)) return { kind: 'lowNow' };
  if (now > Math.max(...before)) return { kind: 'highNow' };
  const low = Math.min(...before);
  return now > low ? { kind: 'aboveLow', eur: Math.round((now - low) * 100) / 100 } : null;
}

/**
 * The trip's Foto's tab, as data (K1 trip overview phase 4, comp v2
 * section 4): which photos show, grouped by trip day with the newest day
 * on top, and the place each one takes in the day's wall.
 */
import { dayStrip } from './dayStrip.js';

/**
 * A photo we may draw: an inline image (what the phone wrote) or a path on
 * our own site (the sample trips' film stills). Never another site's URL:
 * synced extras could carry one, and drawing it would tell that site who
 * looked (TripMemoryView keeps the same rule).
 */
export function drawablePhoto(src) {
  return typeof src === 'string' && (src.startsWith('data:image/') || (src.startsWith('/') && !src.startsWith('//')));
}

/**
 * The trip's days with their date and town: [{ n, iso, place }]. The way
 * home (the strip's last disc) keeps the last stop's town.
 */
export function tripDays(stopDetails, tripStart = '') {
  const { days } = dayStrip(stopDetails, tripStart);
  const towns = (stopDetails || []).map((s) => s?.dest?.city || '');
  const last = towns.filter(Boolean).pop() || '';
  return days.map((d) => ({ n: d.n, iso: d.iso || '', place: (d.stop != null ? towns[d.stop] : '') || last }));
}

/**
 * The photos per day, newest day first; photos with no day (a past trip's
 * memory) end the list as one group with day null. Inside a day the order
 * they were added in.
 */
export function photoGroups(photos) {
  const byDay = new Map();
  for (const p of photos || []) {
    if (!p || !drawablePhoto(p.src)) continue;
    const day = Number.isFinite(Number(p.day)) && Number(p.day) > 0 ? Number(p.day) : null;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(p);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => (a == null ? 1 : b == null ? -1 : b - a))
    .map(([day, list]) => ({ day, photos: list }));
}

/**
 * Where each photo of a day stands in its wall (a six column grid): one
 * photo fills the width; two are halves; from three the first is big with
 * two beside it, then pairs, and a last odd one runs the full width.
 */
export function wallKinds(n) {
  if (n <= 0) return [];
  if (n === 1) return ['solo'];
  if (n === 2) return ['half', 'half'];
  const out = ['big', 'side', 'side'];
  for (let i = 3; i < n; i++) out.push((n - 3) % 2 === 1 && i === n - 1 ? 'wide' : 'pair');
  return out;
}

/**
 * A photo's own width over height, for the wall's justified rows (K1 round 3,
 * owner V15: the six column grid cropped every photo to its cell). Square
 * until the photo has loaded and its size is known.
 */
export function photoRatio(w, h) {
  if (!(w > 0) || !(h > 0)) return 1;
  return Math.round((w / h) * 1000) / 1000;
}

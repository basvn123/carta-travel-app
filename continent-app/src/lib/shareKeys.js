/**
 * What a share link may carry (logic wave 0a, ROADMAP C9 and I12; owner
 * defaults 11 and 12).
 *
 * A share link is the view, never the person. The audit found three builders
 * that copied the whole address or the whole draft, so a friend got the
 * sender's home point, shortlist, party and taste. Every share builder now
 * goes through this module, and its lists are allow-lists: a key that is not
 * named here stays private by default.
 *
 * Not here on purpose: the dates and When (`d r df wm wy wn`, the lens month
 * `xm`), the way (`t`), the price view (`pv ps px`) and the Together group id
 * (`tg`). Opening a link would overwrite the recipient's own settings with
 * them (critic correctness). The lists are read from the one state table
 * (lib/stateKeys.js, wave 2 E9); this module keeps the pure functions.
 */
import { isOn } from './flags.js';
import { legacyFilterKeys, shareViewKeys } from './stateKeys.js';

/** The address keys an Explore "share this view" link keeps: the table's
 * `share` keys (lib/stateKeys.js), the place and category, the filters and
 * Explore's lens. */
export const SHARE_VIEW_KEYS = shareViewKeys();

/** Trip share fields that describe the sender, not the trip. Party counts
 * stay: the shared booked figures (ownFlight, ownStays) are party totals. */
export const TRIP_SHARE_DROP = ['anchorOrigin', 'homeTown', 'drive_home', 'dh'];

/** Decimals a stored home point keeps: 0.01 degree, about 1 km. */
export const HOME_POINT_DP = 2;

const hrefNow = () => (typeof window !== 'undefined' && window.location ? window.location.href : '');

/** The page a share link points at: origin and path, no query, no hash. */
export function shareBase(href = hrefNow()) {
  return String(href || '').split('#')[0].split('?')[0];
}

// What a sent list leaves out of the shared view: the older country filters,
// the picked pin, and "fits my style", which reads the sender's taste and
// would leave somebody without one an empty list. Its name search and its
// month are the list itself, so they do go.
const NOT_IN_LIST = ['cf', 'cn', 'dm', 'un', 'gem', 'xr', 'xi', 'xall', 'xs'];
const listKeys = () => [
  ...SHARE_VIEW_KEYS.filter((k) => !NOT_IN_LIST.includes(k) && !(isOn('E9') && legacyFilterKeys().includes(k))),
  'xq', 'xm',
];

/**
 * The address of a list, to send to somebody (K1): its kind, name search,
 * filters, order and whether it is on the map. The reader sees the same list
 * at their own prices. `loc`: a Location, or { origin, pathname, search }.
 */
export function listLink(loc) {
  const keep = new Set(listKeys());
  const q = new URLSearchParams();
  for (const [k, v] of new URLSearchParams(loc.search || '')) if (keep.has(k) && v) q.set(k, v);
  if (!q.has('tab')) q.set('tab', 'explore');
  return `${loc.origin}${loc.pathname}?${q.toString()}`;
}

/** A sanitized trip draft without the sender's own fields; null stays null. */
export function tripForShare(draft) {
  if (!draft || typeof draft !== 'object') return null;
  const out = { ...draft };
  for (const k of TRIP_SHARE_DROP) delete out[k];
  return out;
}

/** A home point's coordinates rounded to HOME_POINT_DP decimals. */
export function roundHomePoint(lat, lon) {
  const f = 10 ** HOME_POINT_DP;
  const r = (n) => (Number.isFinite(n) ? Math.round(n * f) / f : n);
  return { lat: r(lat), lon: r(lon) };
}

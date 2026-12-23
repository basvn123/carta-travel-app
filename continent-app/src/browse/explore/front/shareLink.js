/*
 * The address of a list, to send to somebody (K1, the final round). It says
 * what the list holds: its kind, its name search, its filters, its order and
 * whether it is on the map. The rest of the app's address is the sender's own
 * (home, party, travel style, taste, dates, saved places) and stays behind:
 * the reader sees the same list at their own prices.
 *
 * "Fits my style" and the picked pin go too: the first reads the sender's
 * taste and would leave somebody without one an empty list.
 */
const LIST_KEYS = new Set([
  'tab', 'cat', 'dc', 'dq', 'sort', 'tk', 'rh', 'rr', 'tb', 'big', 'top',
  'fr', 'fo', 'fm', 'fc',
  'xa', 'xb', 'xc', 'xd', 'xe', 'xg', 'xk', 'xm', 'xn', 'xo', 'xp', 'xq', 'xt', 'xu', 'xv', 'xw',
]);

/** `loc` is a Location, or anything with origin, pathname and search. */
export function listLink(loc) {
  const from = new URLSearchParams(loc.search || '');
  const q = new URLSearchParams();
  for (const [k, v] of from) if (LIST_KEYS.has(k) && v) q.set(k, v);
  if (!q.has('tab')) q.set('tab', 'explore');
  return `${loc.origin}${loc.pathname}?${q.toString()}`;
}

/**
 * Which key a trip's own bed is kept under, stop by stop (B-17): the town's id for the first visit, `id#2` for the
 * second. Keyed by town alone, one booked bed stood in for every visit, so a trip that ends where it began paid the
 * same booking twice and lost the second one's price. A trip kept before this has first visits only, so it reads as it was.
 */
export function ownStayKeys(ids) {
  const seen = new Map();
  return (ids || []).map((id) => {
    const n = (seen.get(id) || 0) + 1;
    seen.set(id, n);
    return n > 1 ? `${id}#${n}` : String(id);
  });
}

/**
 * The same prices after the route changed. `before` are the towns' ids as they were, `after` is the new route as
 * [{ id, from }], `from` the visit's old place, or -1 for a new one. A price stays with its visit; the key is a rank, so
 * taking off the first visit used to hand its price to the second. A visit that is gone takes its price along.
 */
export function moveOwnStays(ownStays, before, after) {
  if (!Object.keys(ownStays || {}).length) return ownStays;
  const old = ownStayKeys(before);
  const keys = ownStayKeys(after.map((s) => s.id));
  return Object.fromEntries(after.map((s, i) => [keys[i], ownStays[old[s.from]]]).filter(([, eur]) => eur != null));
}

// K1 owner's answer 10 (2026-12-04): Add a stop's three filters as the
// picture draws them. Saved is the shortlist the sheet already resolves (your
// saved places in reach of the town); Ideas is what "All" showed; Nearby is
// below. Every older pick (Sights, Nature, Active, Top rated) sits behind More.

export const ADD_FILTERS = ['saved', 'nearby', 'all'];
export const ADD_MORE_PICKS = ['sight', 'nature', 'active', 'top'];

/** Where Nearby measures from: the day's last stop, or the town centre on an
 *  empty day. items: the day's places by index; centre: { lat, lon }. */
export function nearFrom(assignedIdx, items, centre) {
  for (let i = (assignedIdx || []).length - 1; i >= 0; i -= 1) {
    const it = items?.[assignedIdx[i]];
    if (Number.isFinite(it?.lat) && Number.isFinite(it?.lon)) return { lat: it.lat, lon: it.lon };
  }
  return Number.isFinite(centre?.lat) && Number.isFinite(centre?.lon) ? { lat: centre.lat, lon: centre.lon } : null;
}

/** Nearby: the rows with coordinates, each once, closest first, with its
 *  straight-line km from `from` (data the app has; no walking time is made up). */
export function nearbyRows(lists, from, distKm) {
  if (!from) return [];
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    for (const r of list || []) {
      if (seen.has(r.idx)) continue;
      seen.add(r.idx);
      const { lat, lon } = r.item || {};
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const km = distKm(from.lat, from.lon, lat, lon);
      if (Number.isFinite(km)) out.push({ ...r, km });
    }
  }
  return out.sort((a, b) => a.km - b.km);
}

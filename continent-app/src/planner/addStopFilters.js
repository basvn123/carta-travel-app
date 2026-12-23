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

/** Which filter Add a stop opens on (the Fable judgement of the days, fix 4):
 *  Saved when this town has saved places, else Ideas. A pick the traveller
 *  made stays theirs. */
export function openingPick(chosen, savedCount) {
  return chosen || (savedCount > 0 ? 'saved' : 'all');
}

// A walk longer than this reads as its km, not its minutes.
export const ROW_WALK_MAX_KM = 3;

/**
 * What a row says after its kind, as the picture's "Bridge, free, 6 min
 * walk" (fix 5): the ticket only where the data has one ({ free } or
 * { eur }, else null), the straight-line km from `from`, and the walk in
 * minutes only when `from` is a stop on the day (the day's own estimate for
 * a walk it has not routed, `walkMin(km)`); from a town centre there is no
 * walk to time.
 */
export function rowFacts(item, { from = null, fromStop = false, distKm = null, walkMin = null, ticket = null } = {}) {
  const price = ticket?.kind === 'known' ? { eur: ticket.eur } : ticket?.kind === 'free' ? { free: true } : null;
  let km = null;
  if (from && distKm && Number.isFinite(item?.lat) && Number.isFinite(item?.lon)) {
    const d = distKm(from.lat, from.lon, item.lat, item.lon);
    if (Number.isFinite(d)) km = d;
  }
  const min = fromStop && walkMin && km != null && km <= ROW_WALK_MAX_KM ? walkMin(km) : null;
  return { price, km, walkMin: Number.isFinite(min) && min > 0 ? min : null };
}

/** Whether the day's last stop (not the town centre) is where `nearFrom` measures from. */
export function nearIsStop(assignedIdx, items) {
  return (assignedIdx || []).some((i) => Number.isFinite(items?.[i]?.lat) && Number.isFinite(items?.[i]?.lon));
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

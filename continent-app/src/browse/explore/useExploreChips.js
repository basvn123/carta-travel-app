import React from 'react';
import { bandWord, minVerdict } from '../../lib/rating.js';

/** Every filter off: the one shape Clear all and a guided search's "start
 *  over" write. budgetMin, tempMin and tempMax are the filter pane's two
 *  handles (filters/kindFilters.js); temps, old day-high bands, stays empty. */
export const XF_EMPTY = Object.freeze({ verdicts: [], month: null, budget: null, budgetMin: null, nocar: false, quiet: false,
  vibe: null, area: null, near: null, nb: [], temps: [], tempMin: null, tempMax: null, picks: [], minScore: null, minMatch: null });

/** The rating bands an old link names and the pane does not draw: "Best
 *  rated" alone is the pane's own tile. */
export const ownVerdicts = (list) => (list?.length === 1 && list[0] === 'excellent' ? [] : list || []);

/**
 * The filters that stand on Explore's places and that the filter pane does
 * not draw (K1, the final round), as lane G's chips take them: { id, label,
 * remove }. The typed name is the first; it is a search, not a filter, so
 * the Filter button does not count it (`isSearch`).
 */
export function useExploreChips({
  gLabels, locationQuery, nearRow, patchXf, reachAvailable, reachHours,
  setLocationQuery, setReachHours, setTripKinds, t, tripKinds, xf,
}) {
  return React.useMemo(() => {
    const list = [];
    const drop = (delta) => () => patchXf(delta);
    const q = locationQuery?.trim();
    if (q) list.push({ id: 'q', label: q, remove: () => setLocationQuery(''), isSearch: true });
    for (const k of tripKinds) list.push({ id: `s:${k}`, label: t(`kind.${k}`), remove: () => setTripKinds(tripKinds.filter((x) => x !== k)) });
    const bands = ownVerdicts(xf.verdicts);
    if (bands.length) list.push({ id: 'rating', label: t('filter.ratingAtLeast', { band: bandWord(t, minVerdict(bands)) }), remove: drop({ verdicts: [] }) });
    if (xf.month) list.push({ id: 'month', label: t('gs.whyMonth', { month: gLabels.monthInline(xf.month) }), remove: drop({ month: null }) });
    if (xf.vibe) list.push({ id: 'vibe', label: gLabels.vibe(xf.vibe), remove: drop({ vibe: null }) });
    if (xf.area) list.push({ id: 'area', label: gLabels.area(xf.area), remove: drop({ area: null }) });
    if (xf.near) list.push({ id: 'near', label: t('gs.near', { place: nearRow?.city || xf.near }), remove: drop({ near: null }) });
    for (const x of xf.nb) list.push({ id: `nb:${x}`, label: gLabels.extra(x), remove: drop({ nb: xf.nb.filter((y) => y !== x) }) });
    if (reachAvailable && reachHours != null) list.push({ id: 'reach', label: t('filter.reachHours', { n: reachHours }), remove: () => setReachHours(null) });
    return list;
  }, [xf, locationQuery, setLocationQuery, tripKinds, reachHours, reachAvailable, t, patchXf, setTripKinds, setReachHours, gLabels, nearRow]);
}

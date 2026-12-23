/*
 * A day price in its printed parts, plain JS so node tests hold it: the
 * receipt's own lines (lib/price/priceSheet.js) in the traveller's view, a
 * day or the trip, each or the group, in whole euros. It prices nothing.
 */
import { fitWhole } from '../../../lib/price/extras.js';
import { receiptLines } from '../../../lib/price/priceSheet.js';

/**
 * The figure and its parts in whole euros, the parts adding up to it:
 * { total, basis, bed, food, more: [{ key, eur }] }, in the view's own unit.
 */
export function dayOf(cost, model) {
  const r = receiptLines({ cost }, model || {});
  const more = [
    ...(r.extras || []),
    ...(r.way.inTotal && r.way.eur != null ? [{ key: 'way', eur: r.way.eur, mode: r.way.mode }] : []),
  ].filter((x) => x.eur > 0);
  if (r.total == null || r.bed.eur == null || r.food.eur == null) return { ...r, bedEur: r.bed.eur, foodEur: r.food.eur, more };
  const whole = fitWhole([r.bed.eur, r.food.eur, ...more.map((x) => x.eur)], r.total);
  return { ...r, bedEur: whole[0], foodEur: whole[1], more: more.map((x, i) => ({ ...x, eur: whole[i + 2] })) };
}

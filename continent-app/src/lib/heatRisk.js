/**
 * Heat and fire months (ROADMAP D20, T1200). The pipeline (pipeline/heat_fire.py)
 * ships `climate.heat` and `climate.fire` month lists beside `climate.best`;
 * this is the ONE rule that uses them: for a family or a traveller who avoids
 * heat, the best months drop the heat and fire months. Thresholds live in
 * config/pricing.json `when.heat`; the app only reads the lists.
 */
import { rule } from './price/config.js';
import { isOn } from './flags.js';
import { normalizeStyles, activeStyle } from './travelStyles.js';
import { bestMonthsOf } from './monthScore.js';

const { min_best: MIN_BEST } = rule('when.heat');

const list = (x) => (Array.isArray(x) ? x.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12) : []);

/** { heat, fire, any } month lists for a climate block (empty when the wire has none). */
export function riskMonths(climate) {
  const heat = list(climate?.heat);
  const fire = list(climate?.fire);
  return { heat, fire, any: [...new Set([...heat, ...fire])].sort((a, b) => a - b) };
}

/**
 * What the place page may show of it: nothing while flag E5 is old. The wire carries the
 * lists since the data wave, so without this gate the next data sync alone would put a new
 * sentence on the page and move the best months of families.
 */
export const shownRisk = (climate) => riskMonths(isOn('E5') ? climate : null);
export const shownGuard = (settings) => isOn('E5') && guardsHeat(settings || {});
/** "Avoid heat" for the match (G-13): one rule for the card, the For you order, the Strong match filter and Ask. */
export const shownAvoidHeat = (settings) => isOn('E5') && Array.isArray(settings?.avoid) && settings.avoid.includes('heat');

/**
 * What the active travel style avoids (the Style Studio's "avoid" step), for
 * the settings value: the "Avoid heat" answer reaches `guardsHeat` through it
 * (REQ-data-3). A shared link or a fresh device has no style: nothing avoided.
 */
export function styleAvoids(travelStyles) {
  const a = activeStyle(normalizeStyles(travelStyles));
  return Array.isArray(a?.explore?.avoid) ? a.explore.avoid : [];
}

/** True for a party with children or babies, or an "avoid heat" answer. */
export function guardsHeat({ children = 0, babies = 0, avoid = [] } = {}) {
  return Number(children) > 0 || Number(babies) > 0 || (Array.isArray(avoid) && avoid.includes('heat'));
}

/**
 * The best months to show. Unguarded travellers get climate.best as shipped.
 * Guarded ones get it minus heat and fire months, unless that would leave
 * fewer than min_best months (then the shipped list stands and the note
 * carries the warning). `dropped` lists what was removed.
 *
 * With E5 and the `place` itself, both lists come from the one month score, so
 * the page names the months Explore filters on.
 */
export function bestMonthsFor(climate, guard = false, place = null) {
  if (place && isOn('E5')) {
    const open = bestMonthsOf(place);
    if (!guard) return { best: open, dropped: [] };
    const kept = bestMonthsOf(place, { avoid: ['heat'] });
    return { best: kept, dropped: open.filter((m) => !kept.includes(m)) };
  }
  const best = list(climate?.best);
  if (!guard) return { best, dropped: [] };
  const { any } = riskMonths(climate);
  const kept = best.filter((m) => !any.includes(m));
  if (kept.length < MIN_BEST) return { best, dropped: [] };
  return { best: kept, dropped: best.filter((m) => any.includes(m)) };
}

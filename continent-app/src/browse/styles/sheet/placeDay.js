/*
 * One place's day on the style sheet and on its page (K1, final round), all
 * from the engine's own calls: priceDay for the bed and the table, dayOf.js
 * for the figure in the traveller's own view. Nothing here computes a price of its own.
 */
import { useMemo } from 'react';
import { useSettings } from '../../../components/SettingsLine.jsx';
import { useFirstRun } from '../../../lib/firstRunContext.js';
import { foodBreakdown, priceDay } from '../../../lib/price/priceDay.js';
import { bedIsGuess, bedWord, shownCost } from '../../../lib/price/display.js';
import { DEFAULT_PRICE_REQUEST, priceRequest } from '../../../lib/price/request.js';
import { PROFILES } from '../../../lib/lifestyleProfiles.js';
import { dayOf } from './dayOf.js';

const ITEM = {
  dinners_per_week: 'dinners', lunches_per_week: 'lunches', fastfood_per_week: 'fastfood', self_catered_days_per_week: 'groceries',
  drinks_per_week: 'drinks', coffees_per_day: 'coffees', club_nights_per_week: 'clubbing',
};
// One of everything on one day, so each food line is one time.
const ONE_OF_EACH = { cadence: 'day', ...Object.fromEntries(Object.keys(ITEM).map((k) => [k, 1])) };

/**
 * A place for the sheet: { id, dest, name, cost, day, bed(tier), guess(tier), eat(name),
 * each(key) }, priced at the choices as they are at this tap (the lists
 * behind trail them while they re-price). Null without a priced record.
 */
export function usePlaceDay(place) {
  const ctx = useFirstRun();
  const model = useSettings()?.model || null;
  const id = typeof place === 'object' ? place?.id : place;
  const all = ctx?.data?.destinations || null;
  const dest = id ? all?.[id] || null : null;
  const choices = ctx?.choices;
  const base = ctx?.priceRequest || DEFAULT_PRICE_REQUEST;
  const way = dest ? ctx?.indices?.get?.(id)?.way || null : null;

  const request = useMemo(() => {
    const now = priceRequest({ choices });
    return { ...base, group: now.group, stay: now.stay, lifestyle: now.lifestyle, extras: now.extras };
  }, [base, choices]);

  return useMemo(() => {
    if (!dest) return null;
    const cost = shownCost({ ...priceDay(dest, request, all), way });
    const day = dayOf(cost, model);
    const times = day.group ? day.n : 1;
    const beds = new Map();
    const eats = new Map();
    const memo = (map, k, make) => { if (!map.has(k)) map.set(k, make()); return map.get(k); };
    let one;
    const at = (tier) => memo(beds, tier, () => priceDay(dest, { ...request, stay: tier }, all));
    return {
      id, dest, cost, day, name: dest.city || dest.name || '',
      bed: (tier) => { const a = at(tier); return a && !a.tierFallback && a.stayEur > 0 ? a.stayEur * times : null; },
      // The word beside a price nobody found here (its i18n key), or null.
      guess: (tier) => (bedIsGuess(at(tier)) ? bedWord(at(tier)) : null),
      eat: (name) => memo(eats, name, () => {
        const f = foodBreakdown(dest, { ...request, lifestyle: PROFILES[name] }, 1);
        return f?.total > 0 ? f.total * times : null;
      }),
      each: (key) => {
        if (one === undefined) one = foodBreakdown(dest, { ...request, lifestyle: ONE_OF_EACH }, 1);
        return one?.[ITEM[key]] ?? null;
      },
    };
  }, [id, dest, all, request, way, model]);
}

/**
 * How well one place fits one traveller, engine E6's new path (ROADMAP G4,
 * behind config/flags.json E6; lib/match.js calls it). Pure; every number is
 * in config/rating.json `match.place_fit`, with the reason beside it.
 *
 * Why it replaces F = mean(p): p is a percentile over the whole catalogue, so
 * for city, culture or skiing hundreds of places read 0.9 and up and the
 * quality decided alone; and a like nobody measured was left out, which lifted
 * the places we know least about. Here:
 *
 *   evidence   two witnesses per like: the place's own tags ("known for
 *              skiing") and the profile's value. Not measured counts low,
 *              never as nothing and never as absent
 *   season     how far the like still holds in the month asked about
 *   fit        weighted geometric mean of the likes (every wish counts, a rare
 *              one more), times size, quiet, car, spend and party
 *   order      fit and the place's own quality, half and half
 *   percent    the order figure on a two-parameter curve, fitted to graded
 *              places: "of 100 travellers like you, this many would be glad
 *              they went". One curve, so the percent falls down the list
 *
 * It reads only fields the light catalogue carries too (lib/bootIndex.js
 * RANK_FIELDS). That record holds rounded figures, so when a country's file
 * lands a place can still move by at most 0.0075 on the 0 to 10 order key.
 */
import RATING from '../../config/rating.json' with { type: 'json' };

const M = RATING.match;
const C = M.place_fit;
const S = C.season;

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ramp = (x, lo, hi) => clamp01((x - lo) / (hi - lo));
const tagged = (place, tags) => !!tags && (place?.categories || []).some((c) => tags.includes(c));

/** The profile's value for a like, or null when nobody measured it. */
function measured(place, k) {
  const v = place?.taste?.likes?.[k];
  if (!Array.isArray(v) || v[0] == null || !Number.isFinite(Number(v[0]))) return null;
  // The catalogue holds 513 cycle routes for all of Europe, so no route nearby
  // says nothing about the cycling (Girona, Melk and Mallorca read 0).
  if (k === 'cycling' && Number(v[0]) === 0) return null;
  return clamp01(Number(v[0]));
}

/** Lake Bled's islet does not make it an island to hop to: an island in a lake, with no sea by it. */
const SEA_TAGS = [...C.known_tags.beach, ...C.near_tags.beach];
const lakeIsland = (place) => tagged(place, C.known_tags.lakes) && !tagged(place, SEA_TAGS);

/** 0 for a place nobody looks up, 1 for a world city, by Wikipedia views. */
const renown = (place) => clamp01(Math.log1p(Math.max(0, Number(place?.rating?.fame) || 0)) / Math.log1p(C.fame_full));

/** How far a place has what the like asks for, 0 to 1, any month. */
export function evidence(place, k) {
  // The class says how much city there is; the percentile reads 0.97 and 0.83 for a metro and a small city.
  if (k === 'city') return C.city_by_size[place?.taste?.size] ?? C.unmeasured;
  const m = measured(place, k);
  if (k === 'islands') return m > 0 && !lakeIsland(place) ? 1 : 0;
  if (k === 'hidden') return clamp01((1 - renown(place) + (m ?? C.unmeasured)) / 2);
  // No tag in the catalogue says cycling: a witness we do not have counts as
  // not measured, so one route nearby cannot settle it alone. A tag that could
  // be there and is not speaks against: "food" with no value means no source
  // calls the place known for it, and must not beat a measured 0.9.
  const tag = !C.known_tags[k] ? C.unmeasured
    : tagged(place, C.known_tags[k]) ? 1 : tagged(place, C.near_tags[k]) ? C.near_share : 0;
  return C.tag_weight * tag + (1 - C.tag_weight) * (m ?? C.unmeasured);
}

/** How far a like still holds in a month (1-12), 0 to 1; 1 without a month or a climate. */
export function inSeason(place, k, month) {
  const m = Number(month);
  if (!(m >= 1 && m <= 12) || S.any_month.includes(k)) return 1;
  if (k === 'ski') return S.ski_months.includes(m) ? 1 : 0;
  const t = place?.taste?.tmax_by_month?.[m - 1];
  if (!Number.isFinite(t)) return 1;
  if (S.warm_likes.includes(k)) return ramp(t, S.cold_c, S.warm_c);
  return S.low_share + (1 - S.low_share) * Math.min(ramp(t, S.chill_c, S.mild_c), 1 - ramp(t, S.hot_c, S.too_hot_c));
}

// Worked out once: the order asks for it on every place of the catalogue.
const RARITY = Object.fromEntries(Object.entries(C.have_share).map(([k, share]) => [k, Math.log(1 / share) ** C.rarity_power]));

/**
 * The fit before quality, 0 to 1. `t` is a clean taste (lib/taste.js
 * normalizeTaste); `crowd` is the crowd tier the match reads for the month
 * (null when not measured); `heat` is true when the traveller avoids heat and
 * the month is too hot.
 */
export function wishFit(t, place, month, { crowd = null, heat = false } = {}) {
  let sum = 0;
  let w = 0;
  for (const k of t.likes) {
    const v = C.floor + (1 - C.floor) * evidence(place, k) * inSeason(place, k, month);
    sum += RARITY[k] * Math.log(v);
    w += RARITY[k];
  }
  let F = w ? Math.exp(sum / w) : 1;
  const size = place?.taste?.size;
  if (t.size && t.size !== 'mix') F *= 1 - C.size_weight * (1 - (M.size_fit[t.size]?.[size] ?? C.near_share));
  if (t.quiet === 'quiet') F *= 1 - C.quiet_weight * (crowd == null ? C.near_share : crowd / 3);
  if (t.quiet === 'lively') F *= 1 - C.quiet_weight * (1 - evidence(place, 'nightlife'));
  if (t.noCar && place?.taste?.car_need === true) F *= C.car_factor;
  if (heat) F *= M.conflicts.heat;
  if (C.spend.lifestyles.includes(t.lifestyle)) {
    const meal = place?.costs?.meal_mid_eur;
    F *= 1 - C.spend.take * (Number.isFinite(meal) ? ramp(meal, C.spend.from_eur, C.spend.to_eur) : C.near_share);
  }
  if (t.party === 'family' && tagged(place, ['party'])) F *= C.party_factor;
  return clamp01(F);
}

/** The figure the list is ordered by, 0 to 1; `q` is the place's quality on 0 to 10. */
export const orderOf = (F, q) => C.fit_weight * F + (1 - C.fit_weight) * clamp01(Number(q || 0) / 10);

/** The order figure as a chance, 0 to 1, on the fitted curve. */
export const chanceOf = (order) => 1 / (1 + Math.exp(-(C.percent.a + C.percent.b * order)));

/**
 * The value a like's bar shows, or null for no bar: not measured, or the tags
 * and the profile disagree (Mykonos is known for its beaches, the profile
 * reads 0). Better no bar than a wrong one.
 */
export function barValue(place, k) {
  const m = measured(place, k);
  if (k === 'islands' && lakeIsland(place)) return 0;
  return m === 0 && tagged(place, C.known_tags[k]) ? null : m;
}

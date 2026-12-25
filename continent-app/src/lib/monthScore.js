/**
 * The one month score (engine E5, ROADMAP G4): how good a month is for a place,
 * 0 to 1, for a traveller or for anyone. Every screen that says "good in", "best
 * months" or orders by a month reads this file, so two screens cannot disagree.
 *
 *   monthScores(place, opts)    twelve scores, or null when the place has no
 *                               monthly climate (the boot index carries only
 *                               climate.best)
 *   monthScore(place, m, opts)  one of them
 *   monthWord(score)            'best' | 'good' | 'fine' | 'poor' (config words)
 *   monthYear(place, opts)      { scores, words, best: [m], good: [m] }; good
 *                               holds the best months too
 *   goodIn(place, m, opts)      best or good; without a series, climate.best
 *   withMonths(place)           the place with climate.best, climate.good and
 *                               the twelve scores (climate.month_score) written
 *                               on it, for the one spot that loads the
 *                               catalogue. A screen's own row often drops the
 *                               season or the taste; with the scores on it, it
 *                               still answers what every other screen does
 *
 *   opts: { likes: ['ski', ...], avoid: ['heat', 'crowds'], children, babies }
 *
 * How it works. A place has one or more seasons: its warm season (sights, beach,
 * lake or trails, whichever it is known for) and, where the snow is the reason
 * to go, a snow season. Each season is scored from the monthly climate on the
 * wire and set against its own best month, so February in St. Anton and July in
 * St. Anton can both be right. The place's year is the better season of each
 * month, and 1 is the place at its best: every place has a best month, and a
 * traveller in January meets the places whose January is close to their best.
 *
 * What is estimated: the sea where the wire has no water_c (air of this month
 * and the last), snow (day highs at the height of the slopes or trails) and the
 * light (from the latitude). They move the score and are never shown as a fact.
 * Every number is in config/month.json. The score itself knows no flag; the three
 * readers at the end (monthOk, bestMonthsOf, monthOrder) are what a screen calls,
 * and they answer from climate.best alone while engine E5 is old.
 */
import CONFIG from '../../config/month.json' with { type: 'json' };
import { rule } from './price/config.js';
import { isOn } from './flags.js';
import { closedMonths, SKIP_CONF } from './season.js';

export const SCALE = Object.freeze(CONFIG.scale);
const { words: WORDS, weather: W, profiles: P, like_profile: LIKE_PROFILE, category_like: CATEGORY_LIKE, place: KIND, guard: GUARD, december: DECEMBER } = CONFIG;
const HEAT = rule('when.heat');

const YEAR = Object.freeze(Array.from({ length: 12 }, (_, i) => i));
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ramp = ([a, b], x) => clamp01((x - a) / (b - a));
const hill = ([a, b, c, d], x) => Math.min(ramp([a, b], x), 1 - ramp([c, d], x));
const prev = (i) => (i + 11) % 12;
const num = (x) => (Number.isFinite(x) ? x : null);
const listOf = (x) => (Array.isArray(x) ? x : []);

/** Hours between sunrise and sunset on the 15th of month i (0 to 11) at a latitude. */
export function dayLength(lat, i) {
  const day = 15 + i * 30.4;
  const tilt = -23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365) * (Math.PI / 180);
  const x = -Math.tan(lat * (Math.PI / 180)) * Math.tan(tilt);
  return x <= -1 ? 24 : x >= 1 ? 0 : (24 / Math.PI) * Math.acos(x);
}

const likeOf = (place, key) => {
  const v = place?.taste?.likes?.[key];
  return num(Array.isArray(v) ? v[0] : v) ?? 0;
};

/** The place's twelve months in the shape the profiles read, or null. */
function weatherOf(place) {
  const c = place?.climate;
  const m = c?.m;
  if (!Array.isArray(m) || m.length !== 12 || m.some((r) => !Array.isArray(r) || num(r[0]) == null)) return null;
  const cats = place.categories || [];
  const coastal = cats.includes('beach') || cats.includes('coast');
  // An island's climate row can sit at its middle height (Gran Canaria at 597 m)
  // while the beds and beaches are at the sea.
  const lift = coastal && c.elev > W.coast_lift_m ? (c.elev / 1000) * W.lapse_c_per_km : 0;
  const high = m.map((r) => r[0] + lift);
  const mean = m.map((r) => (r[0] + (num(r[1]) ?? r[0])) / 2 + lift);
  const mm = m.map((r) => num(r[2]) ?? 0);
  const lat = num(place.lat);
  const share = place.crowding?.monthly?.share;
  const busiest = Array.isArray(share) && share.length === 12 ? Math.max(...share) : 0;
  return {
    high,
    wet: YEAR.map((i) => (ramp(W.wet_days, num(c.rd?.[i]) ?? mm[i] / W.mm_per_wet_day) + ramp(W.wet_mm, mm[i])) / 2),
    light: YEAR.map((i) => (lat == null ? W.light_h[1] : dayLength(lat, i))),
    // The sea follows the air by a month or so.
    water: YEAR.map((i) => num(c.water_c?.[i]) ?? mean[i] * (1 - W.sea_lag) + mean[prev(i)] * W.sea_lag + W.sea_offset_c),
    crowd: YEAR.map((i) => (busiest > 0 ? share[i] / busiest : 0)),
    wind: YEAR.map((i) => num(c.wind?.[i]) ?? 0),
    mean,
    elev: num(c.elev) ?? 0,
    hills: ['alps', 'mountains', 'skiing'].some((k) => cats.includes(k)) || c.elev >= KIND.mountain_m,
  };
}

/** One activity's twelve raw scores (0 to 1), before it is set against its own best month. */
function activity(key, w, { crowdsAvoided }) {
  const p = P[key];
  const crowdW = crowdsAvoided ? GUARD.crowd_avoided : p.crowd;
  if (p.cold) {
    // Skiing happens above the village; a base needs last month's cold too.
    const up = p.up_m ? (w.elev >= p.high_from_m ? p.up_m : p.up_low_m) : 0;
    const cold = w.high.map((h) => 1 - ramp(p.cold, h - (up / 1000) * W.lapse_c_per_km));
    return YEAR.map((i) => {
      const light = ramp(key === 'ski' ? W.ski_light_h : W.winter_light_h, w.light[i]);
      const dark = key === 'winter' ? 1 - ramp(W.dark_h, w.light[i]) : 1;
      return cold[i] * (1 - p.base_w + p.base_w * cold[prev(i)]) * dark * (1 - p.light * (1 - light)) * (1 - crowdW * w.crowd[i]);
    });
  }
  return YEAR.map((i) => {
    let s = hill(p.high, w.high[i]) * (1 - p.wet * w.wet[i]) * (1 - p.light * (1 - ramp(W.light_h, w.light[i]))) * (1 - crowdW * w.crowd[i]);
    if (p.water) s *= 1 - p.water_w * (1 - ramp(p.water, w.water[i]));
    // The trade winds and the meltemi blow hardest in July and August: sand in the air on the beach.
    if (p.wind_ms) s *= 1 - p.wind_w * ramp(p.wind_ms, w.wind[i]);
    if (p.trail_up_m && w.hills) {
      // Snow leaves the high trails late: this month's and last month's mean up there.
      const at = (w.mean[i] + w.mean[prev(i)]) / 2 - (p.trail_up_m / 1000) * W.lapse_c_per_km;
      s *= ramp(p.snowfree, at);
    }
    return s;
  });
}

const COLD = new Set(['ski', 'winter']);

/** What the place is visited for: { key: weight } over the warm profiles, and over its snow seasons. */
function purposesOf(place, w) {
  const cats = new Set(place.categories || []);
  const big = ['metro', 'city'].includes(place.place?.class);
  const mountain = !big && (cats.has('skiing') || cats.has('alps') || cats.has('mountains')) && w.elev >= KIND.mountain_m;
  const warm = {};
  if (mountain) warm.hiking = 1;
  else warm.general = 1;
  if (cats.has('beach') && (likeOf(place, 'beach') >= KIND.strong_like || cats.has('island'))) warm.beach = big ? KIND.city_beach_w : cats.has('island') ? KIND.island_beach_w : 1;
  if (!big && cats.has('lake')) warm.lakes = 1;
  if (cats.has('thermal') || cats.has('spa')) warm.wellness = 1;
  // Known for its slopes: the snow season counts in full. Slopes nearby: a second season.
  const snow = {};
  if (!big && cats.has('skiing')) snow.ski = 1;
  else if (!big && likeOf(place, 'ski') >= KIND.ski_like && w.elev >= KIND.mountain_m) snow.ski = KIND.second_season;
  if (cats.has('northern-lights') || cats.has('winter')) snow.winter = 1;
  return { warm, snow };
}

/** The traveller's own purposes, as far as the place can serve them; null when it serves none. */
function askedPurposes(place, likes) {
  // The taste layer misses a few (Bansko has no ski score): the place's own category answers too.
  const serves = (k) => likeOf(place, k) >= KIND.like_min || listOf(CATEGORY_LIKE[k]).some((c) => (place.categories || []).includes(c));
  const keys = likes.filter((k) => LIKE_PROFILE[k] && serves(k));
  if (!keys.length) return null;
  const warm = {};
  const snow = {};
  for (const k of keys) for (const p of LIKE_PROFILE[k]) { if (COLD.has(p)) snow[p] = 1; else warm[p] = Math.max(warm[p] || 0, k === 'islands' && p === 'beach' ? KIND.island_beach_w : 1); }
  return { warm, snow };
}

/** The factor a party with children, or one that avoids heat, puts on month i (0 to 11). */
function heatFactor(place, w, i) {
  const c = place.climate;
  const row = c.m[i];
  const m = i + 1;
  const extreme = Array.isArray(c.heat) ? c.heat.includes(m) : row[0] >= SCALE.extreme_c;
  const fire = Array.isArray(c.fire) ? c.fire.includes(m) : row[0] >= HEAT.fire_high_c && row[2] < HEAT.fire_dry_mm;
  if (extreme) return GUARD.extreme;
  if (w.high[i] >= SCALE.hot_c) return GUARD.hot;
  return fire ? GUARD.fire : 1;
}

/** Set a series against its own best month. */
function normal(series) {
  const top = Math.max(...series);
  return top > 0 ? series.map((x) => x / top) : null;
}

// The last traveller's year per place. A record carries the year for anyone; a
// family's was scored again for every month and every step of one Ask answer,
// 250 to 500 ms on a desktop.
const PERSONAL = new WeakMap();

export function monthScores(place, { likes = [], avoid = [], children = 0, babies = 0 } = {}) {
  const kids = Number(children) > 0 || Number(babies) > 0;
  if (!listOf(likes).length && !listOf(avoid).length && !kids) {
    return Array.isArray(place?.climate?.month_score) ? place.climate.month_score : scoreYear(place, {});
  }
  if (!place) return null;
  const traveller = JSON.stringify([listOf(likes), listOf(avoid), kids]);
  let kept = PERSONAL.get(place);
  if (kept?.traveller !== traveller) {
    kept = { traveller, year: scoreYear(place, { likes, avoid, children, babies }) };
    PERSONAL.set(place, kept);
  }
  return kept.year;
}

function scoreYear(place, { likes = [], avoid = [], children = 0, babies = 0 }) {
  const w = weatherOf(place);
  if (!w) return null;
  const opts = { crowdsAvoided: listOf(avoid).includes('crowds') };
  const asked = askedPurposes(place, listOf(likes));
  const { warm, snow } = asked || purposesOf(place, w);
  const seasons = [];
  const keys = Object.keys(warm);
  if (keys.length) {
    const sum = keys.reduce((s, k) => s + warm[k], 0);
    const rows = keys.map((k) => activity(k, w, opts).map((x) => (x * warm[k]) / sum));
    const n = normal(YEAR.map((i) => rows.reduce((s, r) => s + r[i], 0)));
    if (n) seasons.push(n);
  }
  for (const k of Object.keys(snow)) {
    const raw = activity(k, w, opts);
    // A coast with one frosty month has no snow season.
    if (Math.max(...raw) >= KIND.season_min) seasons.push(normal(raw).map((x) => x * snow[k]));
  }
  if (!seasons.length) {
    // The snow asked for never comes here: the place's own year answers.
    if (asked) return monthScores(place, { avoid, children, babies });
    // Too cold all year for any season (the Icelandic highlands): its mildest month is still its best.
    const low = Math.min(...w.high);
    seasons.push(normal(w.high.map((h) => h - low)) || YEAR.map(() => 1));
  }
  let year = YEAR.map((i) => Math.max(...seasons.map((s) => s[i])));
  if (!asked || warm.general) {
    if (DECEMBER.places.includes(place.id)) year[11] = Math.max(year[11], DECEMBER.score);
  }
  if (Number(children) > 0 || Number(babies) > 0 || listOf(avoid).includes('heat')) {
    year = normal(year.map((x, i) => x * heatFactor(place, w, i))) || year;
  }
  if (SKIP_CONF.includes(place.season?.conf)) {
    const shut = closedMonths(place.season);
    if (shut.length) year = normal(year.map((x, i) => (shut.includes(i + 1) ? 0 : x))) || year;
  }
  return year;
}

export function monthScore(place, month, opts) {
  const s = monthScores(place, opts);
  return s && month >= 1 && month <= 12 ? s[month - 1] : null;
}

export function monthWord(score) {
  if (!Number.isFinite(score)) return null;
  if (score >= WORDS.best) return 'best';
  if (score >= WORDS.good) return 'good';
  return score >= WORDS.fine ? 'fine' : 'poor';
}

/** The whole year at once, or null without a monthly climate. */
export function monthYear(place, opts) {
  const scores = monthScores(place, opts);
  if (!scores) return null;
  const words = scores.map(monthWord);
  const at = (...w) => words.map((x, i) => (w.includes(x) ? i + 1 : 0)).filter(Boolean);
  return { scores, words, best: at('best'), good: at('best', 'good') };
}

/** Is the month good (or best) for the place? The boot index has no series: its lists answer. */
export function goodIn(place, month, opts) {
  const s = monthScore(place, month, opts);
  if (s != null) return s >= WORDS.good;
  return listOf(place?.climate?.good ?? place?.climate?.best).includes(month);
}

/** The place as the catalogue should hand it out: its month lists written from the score. */
export function withMonths(place) {
  const y = monthYear(place);
  return y ? { ...place, climate: { ...place.climate, best: y.best, good: y.good, month_score: y.scores } } : place;
}

/** What a month adds to a place's order key (config order.lambda): 0 for a month without a score. */
export function monthLift(place, month, opts) {
  const s = monthScore(place, month, opts);
  return s == null ? 0 : CONFIG.order.lambda * (s - WORDS.good);
}

/** Is the month one to name for the place? What every month filter and "Good in" line asks. */
export function monthOk(place, month, opts) {
  return isOn('E5') ? goodIn(place, month, opts) : listOf(place?.climate?.best).includes(month);
}

/** The months a "Best in" line names. */
export function bestMonthsOf(place, opts) {
  const y = isOn('E5') ? monthYear(place, opts) : null;
  return y ? y.best : listOf(place?.climate?.best);
}

/**
 * The order of a list under a month: the place's Score and what the month adds,
 * so a strong place in a fine month is not behind a weak one in its best. null
 * while E5 is old: the list keeps the order it had.
 */
export function monthOrder(month, opts) {
  if (!month || !isOn('E5')) return null;
  const at = new Map();
  const value = (p) => {
    if (!at.has(p)) at.set(p, (p.rating?.score ?? 0) + monthLift(p, month, opts));
    return at.get(p);
  };
  return (a, b) => value(b) - value(a);
}

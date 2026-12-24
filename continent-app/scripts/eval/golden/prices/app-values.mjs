/*
 * What the app shows a traveller for a town's bed and food, read from a wire
 * (golden-labels program, wave 3). It imports the app's own price functions and
 * never changes them. The mapping is written in evals/golden/prices/GUIDE.md.
 *
 *   double room per night, 2 adults
 *     priceDays (continent-app/src/lib/price/priceDay.js) with DEFAULT_PRICE_REQUEST
 *     (request.js: 2 adults, the year's average, 7 nights) at the stay tier closest to the
 *     quote's kind (TIER_BY_KIND below). The row's stayEur is euros per person per night, so
 *     the room is stayEur x 2 seats. The same figure at the default stay tier ('home', an
 *     entire place) is returned as `default`, for information only.
 *   dorm bed per night   the same call for 1 adult at tier 'dorm': stayEur.
 *   food per person per day   foodBreakdown(dest, DEFAULT_PRICE_REQUEST, 1).total
 *     (priceDay.js); the food line's foodEur is returned next to it as a cross-check.
 *
 * A tier the town cannot price (the engine falls back to another tier, tierFallback)
 * gives no figure: the result says `missing`, it never shows the fallback as the tier's.
 * The beds are read the way the app reads them: the block in app_data.json, then the stays wire
 * (stays/v1/{cc}.json, staysData.js) with its months, when that folder is there. A quote for named
 * months (`months` on the need) is compared with the app's price for those months; the year's
 * average is kept next to it as `annual`.
 *
 * No network, no model.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'src');
export const DEFAULT_PUBLIC = 'C:/Users/Gebruiker/Documents/Portfolio/Travel App/continent-app/public';
export const publicDir = () => resolve(process.env.CARTA_PUBLIC || DEFAULT_PUBLIC);

const imp = (p) => import(pathToFileURL(join(SRC, p)).href);

/** The stay tier closest to a quote's kind; the first matching rule wins (GUIDE.md, "Which figure the app shows"). */
export const TIER_BY_KIND = [
  [/private room/i, 'private'],
  [/^budget hotel range/i, 'hotel2'],
  [/\b2 to 3 star\b/i, 'hotel2'],
  [/./, 'hotel3'],
];
export const tierForKind = (kind) => TIER_BY_KIND.find(([re]) => re.test(String(kind || '')))[1];

// The wire's key of each tier in accommodation.beds, and the bound a night per person must lie in (config stay.bounds_pp_night).
const WIRE_KEY = { dorm: 'dorm', private: 'private', hotel2: 'hotel2', hotel3: 'hotel3', hotel4: 'hotel4', hotel5: 'hotel5', home: 'bnb_home', room: 'bnb_room' };

// The hostel and hotel tiers of a bed block: two towns with the same values in all of them share a copied block.
const blockKey = (b) => JSON.stringify(['dorm', 'private', 'hotel2', 'hotel3', 'hotel4', 'hotel5'].map((k) => b?.[k] ?? null));

const r2 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);

/** Read the wire's destinations and its dates. */
export function readWire(dir = publicDir()) {
  const data = JSON.parse(readFileSync(join(dir, 'app_data.json'), 'utf8'));
  return {
    destinations: data.destinations,
    wire: { path: 'continent-app/public/app_data.json', generated_at: data.meta?.generated_at ?? null, asof: data.meta?._asof ?? null, schema_version: data.meta?.schema_version ?? null },
  };
}

/** The stays wire of a folder ({ id: record }), or null without one: CARTA_STAYS, else <public>/stays/v1. */
export function readStays(dir = process.env.CARTA_STAYS || join(publicDir(), 'stays', 'v1')) {
  if (!existsSync(dir)) return null;
  const out = {};
  for (const f of readdirSync(dir)) if (/^[A-Z]{2}\.json$/.test(f)) Object.assign(out, JSON.parse(readFileSync(join(dir, f), 'utf8')).dests || {});
  return Object.keys(out).length ? out : null;
}

const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** The months a quote was read for, from its `stay_dates`: only a search for named dates counts, an average over a year has none. */
export function quoteMonths(expect) {
  const s = String(expect?.stay_dates || '').toLowerCase();
  if (!/\(20\d\d-\d\d-\d\d to|test date|search dates|^rolling, [a-z]+ 20/.test(s)) return null;
  const ms = [...new Set([...s.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/g)].map((m) => MONTH_NAMES.indexOf(m[1]) + 1))];
  return ms.length ? ms : null;
}

/**
 * The app's food for a day like the one a quote describes. A quote on the one food formula is 2.5
 * inexpensive restaurant meals, so the app's own price of that meal goes through the same formula; a
 * traveller's reported spend on meals is held against the eating part of the app's day. The day the
 * app shows also holds a drink a day and a night out a week, which no quote here covers: held against
 * the meals alone it read 47% too dear with meal prices that were 10% off. It stays next to it as `as_shown`.
 */
export function foodLikeQuote(costs, breakdown, basis) {
  if (!breakdown) return null;
  if (basis === 'formula') return Number.isFinite(costs?.meal_cheap_eur) ? 2.5 * costs.meal_cheap_eur : null;
  return breakdown.total - (breakdown.drinks || 0) - (breakdown.clubbing || 0);
}
/** How a food quote was built: 'formula' (dated meal prices) or 'meals' (reported spend on meals). */
export const foodBasisOf = (expect) => (/^one food formula/.test(String(expect?.basis || '')) ? 'formula' : 'meals');

/**
 * The app's figures for these needs. `needs` is a list of { id, measure, tier?, months?, food? }
 * (a double room carries the stay tier to ask). Returns a Map keyed `${id}|${measure}`
 * to { value, tier, quality, default, note }; value is null when the app shows nothing.
 */
export async function appValues(destinations, needs, stays = null) {
  const { setStayRecords } = await imp('lib/staysData.js');
  setStayRecords(stays || {});
  const [{ priceDays, foodBreakdown }, { DEFAULT_PRICE_REQUEST }] = await Promise.all([imp('lib/price/priceDay.js'), imp('lib/price/request.js')]);
  const tiers = new Set(['home']);
  for (const n of needs) if (n.measure === 'bed-double') tiers.add(n.tier);
  const two = { ...DEFAULT_PRICE_REQUEST };
  const days = new Map();
  for (const t of tiers) days.set(t, priceDays(destinations, { ...two, stay: t }));
  const one = needs.some((n) => n.measure === 'bed-dorm')
    ? priceDays(destinations, { ...DEFAULT_PRICE_REQUEST, stay: 'dorm', group: { adults: 1, children: 0, babies: 0 } }) : null;
  const { rule } = await imp('lib/price/config.js');
  const BOUNDS = rule('stay.bounds_pp_night');
  const twinsOf = new Map();
  for (const [id, d] of Object.entries(destinations)) {
    const b = d?.accommodation?.beds;
    if (!b) continue;
    const k = blockKey(b);
    if (!twinsOf.has(k)) twinsOf.set(k, []);
    twinsOf.get(k).push(id);
  }
  // What the wire holds for a bed row: the raw tier value, its bound, whether the engine repaired it, and the towns with the very same bed block.
  const bedFacts = (id, tier, row) => {
    const dest = destinations[id];
    const raw = dest?.accommodation?.beds?.[WIRE_KEY[tier]];
    const twins = (twinsOf.get(blockKey(dest?.accommodation?.beds)) || []).filter((x) => x !== id);
    return { repaired: !!row?.stayRepaired, raw: typeof raw === 'number' ? raw : null, bound: BOUNDS[tier] || BOUNDS.default, twins };
  };
  // The same request for a named month, priced once per tier and month.
  const byMonth = new Map();
  const rowIn = (n, tier, month) => {
    const key = `${tier}|${month}`;
    if (!byMonth.has(key)) {
      byMonth.set(key, priceDays(destinations, { ...DEFAULT_PRICE_REQUEST, stay: tier, dateMode: 'month',
        when: { kind: 'month', month, months: [month], start: null, end: null, ym: null },
        ...(tier === 'dorm' ? { group: { adults: 1, children: 0, babies: 0 } } : {}) }));
    }
    return byMonth.get(key).get(n.id);
  };
  // What the app shows for the quote's own months (their mean), or the year's figure without any.
  const forMonths = (n, tier, annual, seats) => {
    if (annual == null || !n.months?.length || !stays) return annual;
    const xs = n.months.map((m) => rowIn(n, tier, m)).filter((r) => r?.stayEur != null && !r.tierFallback).map((r) => r.stayEur * seats);
    return xs.length === n.months.length ? r2(xs.reduce((a, b) => a + b, 0) / xs.length) : annual;
  };
  const out = new Map();
  for (const n of needs) {
    const key = `${n.id}|${n.measure}`;
    const dest = destinations[n.id];
    if (!dest) { out.set(key, { value: null, tier: n.tier ?? null, quality: 'missing', default: null, note: 'town not in the wire' }); continue; }
    if (n.measure === 'food-day') {
      const fb = foodBreakdown(dest, DEFAULT_PRICE_REQUEST, 1);
      const line = days.get('home').get(n.id);
      out.set(key, { value: r2(foodLikeQuote(dest.costs, fb, n.food)), as_shown: r2(fb?.total), tier: null, quality: line?.lines?.[1]?.quality ?? 'missing', default: null, food_line_eur: r2(line?.foodEur), note: fb ? null : 'no food costs' });
    } else if (n.measure === 'bed-dorm') {
      const row = one.get(n.id);
      const bed = row?.lines?.[0];
      const ok = row && row.stayEur != null && !row.tierFallback;
      const annual = ok ? r2(row.stayEur) : null;
      out.set(key, { value: forMonths(n, 'dorm', annual, 1), annual, tier: 'dorm', quality: ok ? bed.quality : 'missing', default: null, ...bedFacts(n.id, 'dorm', row), note: ok ? null : row?.tierFallback ? 'no dorm supply: the app falls back to another tier' : 'no bed price' });
    } else {
      const row = days.get(n.tier).get(n.id);
      const def = days.get('home').get(n.id);
      const ok = row && row.stayEur != null && !row.tierFallback;
      const annual = ok ? r2(row.stayEur * 2) : null;
      out.set(key, {
        value: forMonths(n, n.tier, annual, 2), annual, tier: n.tier, quality: ok ? row.lines[0].quality : 'missing',
        default: def?.stayEur != null ? r2(def.stayEur * 2) : null, ...bedFacts(n.id, n.tier, row),
        note: ok ? null : row?.tierFallback ? `no ${n.tier} supply: the app falls back to another tier` : 'no bed price',
      });
    }
  }
  return out;
}

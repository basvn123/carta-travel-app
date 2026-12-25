/**
 * One bed price for every screen (schema v18, T534).
 *
 * Before this, a bed was priced three ways (the Explore day figure without
 * season or party, the planner's full model, the ready-made trips' written
 * ranges), so one stay showed different prices on different screens
 * (T374-d, T392-c). Every bed price in the app now comes from bedPrice().
 *
 * The data, per destination (pipeline/stays/build_stays.py):
 *   dest.accommodation   {beds, q, captured, supply}: annual medians, baked
 *                        into the first paint
 *   stays wire record    month[bed][12] measured prices, weekend factor, peak
 *                        factors, single-room ratio, sources (staysData.js,
 *                        fetched per country from the monthly refresh)
 *
 * Tiers, cheapest to priciest. 'home' (an entire Airbnb place) and 'room' (an
 * Airbnb private room) keep the short ids the URL state and accounts store;
 * the wire calls them bnb_home and bnb_room.
 *   dorm     one hostel bed, per person
 *   private  a private room in a hostel or guesthouse (double)
 *   room     an Airbnb private room (double)
 *   home     an entire place, sized to the group (2, 4, 6 or 8 sleepers)
 *   hotel2..hotel5   a hotel room by star class (double)
 *
 * Night by night: each night takes its own month's price, the weekend factor
 * on Friday and Saturday, and a peak factor in the Christmas, Easter and
 * mid-August weeks. A stay of 28 July to 4 August pays July and August prices.
 *
 * Live (T540) was removed in T1074: the Xotelo keys it needed left the build
 * in T1021, so no stay is ever priced from tonight's hotel rates.
 */

import { countryHotel, stayRecord } from './staysData.js';
import { rule } from './price/config.js';
import { isOn } from './flags.js';
import { pickTier, roomsFor, dormBeds } from './price/ladder.js';

export const STAY_TIERS = ['dorm', 'private', 'room', 'home', 'hotel2', 'hotel3', 'hotel4', 'hotel5'];

// Stored values from before v18 still arrive from URLs and accounts.
const ALIAS = { hotel: 'hotel3', bnb_home: 'home', bnb_room: 'room' };

const WIRE = { dorm: 'dorm', private: 'private', room: 'bnb_room', home: 'bnb_home',
  hotel2: 'hotel2', hotel3: 'hotel3', hotel4: 'hotel4', hotel5: 'hotel5' };

// Airbnb's own charges on top of the nightly price; the pipeline ships the
// same numbers as meta.stays.fees, which win when present. T690: every rule
// below is read from config/pricing.json (lib/price/config.js).
// Only for a price that leaves them out: see chargesIn.
export const DEFAULT_FEES = rule('stay.fees');

const HOME_CAPS = rule('stay.home_caps');
const PEAKS = rule('stay.peaks');
const PEOPLE_PER_ROOM = rule('stay.people_per_room');
// The half bed a child took in a dorm before E3 (config stay.dorm_child_weight_before_e3); E3 reads
// stay.dorm_child_weight through price/ladder.js.
const DORM_CHILD_OLD = rule('stay.dorm_child_weight_before_e3');
const WEEKEND = rule('stay.weekend_nights');

export function normaliseTier(t) {
  const k = ALIAS[t] || t;
  return STAY_TIERS.includes(k) ? k : 'home';
}

const HOTELS = ['hotel3', 'hotel2', 'private', 'hotel4'];
const { before: WRONG_BEFORE, ids: WRONG_IDS } = rule('stay.wrong_lists');
const WRONG = new Set(WRONG_IDS);
const joined = new WeakMap(); // a catalogue block -> { rec, hotel, block }: what bedBlock made of it

/** The stays record a place is priced from. Null for one whose scrape listed another town's beds: the
 *  hotels at the airport for "London (Heathrow)", or a namesake's (D10, 2026-12-25). */
function recordOf(id) {
  const rec = stayRecord(id);
  return rec && WRONG.has(id) && (rec.captured || '') < WRONG_BEFORE ? null : rec;
}

/** A block from before the scrape: Inside Airbnb's homes, and one modelled hotel, private and dorm
 *  price for a whole country (France: 439 euro a dorm bed in all 591 places). */
const isOldBlock = (a) => !a.captured || a.beds?.bnb_room > 0;

/** The homes the old block measured in the town itself. Airbnb's price leaves its fees out. */
function airbnbBeds(a) {
  if (!isOldBlock(a) || a.q !== 'measured' || !(a.beds?.bnb_home?.['2'] > 0) || a.supply?.bnb === false) return null;
  return { bnb_home: a.beds.bnb_home, ...(a.beds.bnb_room > 0 ? { bnb_room: a.beds.bnb_room } : {}) };
}

/** False for a scraped home that is a group house's price, not one for two: Booking lists both to two
 *  adults, so Hexham's 30 homes stood at 1,127 euro a night beside a hotel room at 112. */
function homeForTwo(beds, hotel) {
  const night = beds.bnb_home?.['2'] ?? 0;
  const room = HOTELS.map((k) => beds[k]).find((v) => v > 0) || hotel;
  return !room || night <= rule('stay.home_max_hotels') * room;
}

/**
 * The beds a place is priced from: read them through this, never from dest.accommodation (D10, 2026-12-24).
 * The catalogue's block is rebuilt less often than the bed file, and the app read the months from the new
 * file but the kinds of bed and the yearly price from the old block.
 *   the newer of the two wins, whole; bigger homes keep the size step of the older block, since the
 *     scrape prices a home for two only
 *   a home for more than two sold as one for two is left out (homeForTwo); Airbnb's own stands in
 *   a place the scrape does not have keeps Airbnb's measured homes and nothing modelled for a country
 * Until the country's file is in, the block is shown as it is.
 */
export function bedBlock(dest) {
  const a = dest?.accommodation || null;
  if (!a?.beds) return a;
  const rec = recordOf(dest.id);
  // The same wrong list baked into the catalogue is as wrong as its record.
  if (!rec && WRONG.has(dest.id) && !isOldBlock(a) && a.captured < WRONG_BEFORE) return { ...a, beds: null };
  const hotel = countryHotel(dest.iso2);
  const hit = joined.get(a);
  if (hit && hit.rec === rec && hit.hotel === hotel) return hit.block;
  const block = joinBlock(a, rec, hotel);
  joined.set(a, { rec, hotel, block });
  return block;
}

function joinBlock(a, rec, hotel) {
  const newer = rec?.captured && rec.beds && Object.keys(rec.beds).length > 0 && !(a.captured >= rec.captured);
  if (!newer && isOldBlock(a)) {
    if (hotel == null) return a;
    const beds = airbnbBeds(a);
    return { ...a, beds, airbnb: !!beds };
  }
  const from = newer ? rec : a;
  if (from.beds.bnb_home && homeForTwo(from.beds, hotel)) {
    if (!newer) return a;
    const home = rec.beds.bnb_home;
    const old = a.beds.bnb_home;
    const steps = home['2'] > 0 && old?.['2'] > 0
      ? Object.fromEntries(HOME_CAPS.filter((c) => old[String(c)] > 0).map((c) => [c, Math.round((home['2'] * old[String(c)]) / old['2'])])) : null;
    return fresh(a, from, { ...rec.beds, bnb_home: { ...steps, ...home } }, rec.src?.bnb_home?.charges);
  }
  const { bnb_home: _groupHouses, ...beds } = from.beds;
  const airbnb = airbnbBeds(a);
  const block = fresh(a, from, { ...beds, ...airbnb }, airbnb ? 'out' : undefined);
  return airbnb ? { ...block, supply: { ...block.supply, bnb: true }, airbnb: true } : block;
}

const fresh = (a, from, beds, charges) => ({
  ...a, beds: Object.keys(beds).length ? beds : null, q: from.q || 'measured', captured: from.captured, supply: from.supply || {}, charges,
});

/** True for a block the current scrape build wrote (pipeline/stays/bed_rules.py is_measured): a legacy
 *  block, q measured but with no capture date, is not a measurement we can date. */
export function isMeasured(acc) {
  return !!acc && typeof acc === 'object' && acc.q === 'measured' && !!acc.beds && Object.keys(acc.beds).length > 0 && !!acc.captured;
}

/**
 * D10 (2026-12-24): does this home price already hold cleaning and service? `part` is the block or the
 * stays record the price was read from.
 *   scraped (it has a capture date)   yes: Booking shows the total. 328,654 of the 329,934 home rows that
 *                                     say anything (99.6%) say "Includes taxes and charges"
 *   an Airbnb block, from before it   no: the nightly price, before its fees. It has no capture date, or it
 *                                     still has an Airbnb private room, which the scrape never prices
 * A build whose source leaves them out says so itself: `charges: 'out'` (build_stays.py). Until this rule
 * the fees went on top of every home, so a scraped one read a third too dear over three nights.
 */
export function chargesIn(part) {
  const says = part?.src?.bnb_home?.charges ?? part?.charges;
  if (says) return says !== 'out';
  return !!part?.captured && !(part.beds?.bnb_room > 0);
}

/** The annual nightly of a tier at a destination (EUR, per bed for a dorm,
 *  per room for rooms, per place for 'home' at `cap` sleepers), or null. */
export function annualRate(dest, tier, cap = 4) {
  const beds = bedBlock(dest)?.beds;
  if (!beds) return null;
  const v = beds[WIRE[normaliseTier(tier)]];
  if (v && typeof v === 'object') return homeBucket(v, cap).night;
  return v > 0 ? v : null;
}

/** Tiers this destination can price, in STAY_TIERS order. A tier the town has
 *  no supply of (no hostels, no 5-star hotels) is left out rather than priced
 *  from a neighbour. */
export function tiersAt(dest) {
  const a = bedBlock(dest);
  if (!a?.beds) return [];
  const sup = a.supply || {};
  return STAY_TIERS.filter((t) => {
    if (annualRate(dest, t) == null) return false;
    if (t === 'dorm' && sup.hostel === false) return false;
    if (t.startsWith('hotel') && sup.hotel === false) return false;
    if (t === 'hotel5' && sup.hotel5 === false) return false;
    if ((t === 'home' || t === 'room') && sup.bnb === false) return false;
    return true;
  });
}

/** Smallest measured home that sleeps the group, or the biggest one. */
function homeBucket(homes, people) {
  const caps = HOME_CAPS.filter((c) => homes[String(c)] > 0);
  if (!caps.length) return { night: null, cap: null };
  const cap = caps.find((c) => c >= people) || caps[caps.length - 1];
  return { night: homes[String(cap)], cap };
}

function easterSunday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(y, month - 1, day);
}

const DAY = 86400000;

/** Which peak week a night falls in, if any: 'xmas' | 'easter' | 'aug15'. */
const monthDay = (d) => `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
// A window may run over the new year (23 Dec to 1 Jan).
const inWindow = (md, w) => (w.from <= w.to ? md >= w.from && md <= w.to : md >= w.from || md <= w.to);

export function peakOf(ms) {
  const d = new Date(ms);
  const md = monthDay(d);
  if (inWindow(md, PEAKS.xmas)) return 'xmas';
  if (inWindow(md, PEAKS.aug15)) return 'aug15';
  const e = easterSunday(d.getUTCFullYear());
  if (ms >= e - PEAKS.easter.days_before * DAY && ms <= e + PEAKS.easter.days_after * DAY) return 'easter';
  return null;
}

function parseDay(s) {
  if (!s || typeof s !== 'string' || s.length < 10) return null;
  const ms = Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Number.isFinite(ms) ? ms : null;
}

/**
 * The price of one night for the whole party, at one tier.
 *   ms       a night's date (UTC ms), or null for "a month" / "any time"
 *   month    1..12 when there is no date; null for the annual figure
 * Returns { rate, unit, units, night, season, charged } where rate is the listed
 * price of one unit (bed, room or place), night is what the party pays, and
 * charged is false for a home whose price leaves its fees out (chargesIn).
 */
function nightFor(dest, rec, tier, people, ms, month, rooms = null) {
  const acc = bedBlock(dest);
  const key = WIRE[tier];
  const m = ms != null ? new Date(ms).getUTCMonth() + 1 : month;
  let base, annual, units, unit;
  let charged = true; // only a home can have fees on top
  if (tier === 'home') {
    const homes = acc.beds.bnb_home || {};
    const b = homeBucket(homes, people);
    annual = b.night;
    // Airbnb's homes have no months, and the scrape's belong to other homes.
    const curve = acc.airbnb ? null : rec?.month?.bnb_home;
    // The curve is the price of one size of place: four sleepers in an Airbnb record, two in a scraped one
    // (the scrape asks for two and has no other size). Read as four, a couple paid the measured price
    // times what a place for two cost against one for four, about a fifth too little.
    const sizes = rec?.beds?.bnb_home;
    const size = !sizes || sizes['4'] > 0 ? 4 : HOME_CAPS.find((c) => sizes[String(c)] > 0) || 4;
    const level = homes[String(size)] || annual;
    const measured = m && curve?.[m - 1] && level;
    base = measured ? (curve[m - 1] / level) * annual : annual;
    charged = chargesIn(measured ? rec : acc);
    // T1021: the scrape prices a place for two; a bigger group books as many
    // of the largest measured place as it fills.
    units = b.cap ? Math.max(1, Math.ceil(people / b.cap)) : 1;
    unit = 'place';
  } else {
    annual = acc.beds[key];
    const curve = rec?.month?.[key];
    base = m && curve?.[m - 1] ? curve[m - 1] : annual;
    if (tier === 'dorm') { units = people; unit = 'bed'; } else {
      units = rooms ?? Math.ceil(people / PEOPLE_PER_ROOM);
      unit = 'room';
      // One traveller in a hotel books a single room where it was measured.
      if (people === 1 && tier.startsWith('hotel') && rec?.single?.hotel) {
        base *= Math.min(1, rec.single.hotel);
      }
    }
  }
  if (!(annual > 0) || !(base > 0)) return null;
  let rate = base;
  if (ms != null) {
    const wd = new Date(ms).getUTCDay();
    if (WEEKEND.includes(wd) && rec?.weekend > 1) rate *= rec.weekend;
    const pk = peakOf(ms);
    if (pk && rec?.peak?.[pk] > 1) rate *= rec.peak[pk];
  }
  return { rate, unit, units, night: rate * units, season: rate / annual, charged };
}

/**
 * Everything a screen needs about the beds of one stay.
 *
 *   dest      the destination record (with .accommodation)
 *   tier      a STAY_TIERS id (aliases accepted); when the town cannot price it, falls down
 *             config stay.fallback_order (E3; before: the entire place), and says so (fallback: true)
 *   adults, children   with flag E3 children share the parents' room (a room holds 2 adults and up to
 *             2 children, config stay.room_occupancy) and take a dorm bed each; before E3 they counted as
 *             people for rooms and half a bed in a dorm. Babies are free and not passed in
 *   nights    0 prices nothing
 *   start     'YYYY-MM-DD' of the first night, or null
 *   month     1..12 when there is no start date (the Explore month filter)
 *   fees      meta.stays.fees
 *
 * Returns null when the destination has no bed price at all, else
 *   { total, perPerson, perNight, nightlyPp, rate, unit, units, tier,
 *     tierRequested, fallback, season, cleaning, service, weeklyDiscount,
 *     q, from, km, n, captured, basis }
 * total is what the party pays for every night, a home's cleaning and service
 * included: measured with the price, or added where the price leaves them out (chargesIn);
 * basis is 'dated' | 'month' | 'annual'.
 */
export function bedPrice({ dest, tier, adults = 2, children = 0, nights = 1, start = null,
  month = null, fees = null } = {}) {
  const acc = bedBlock(dest);
  if (!acc?.beds) return null;
  const want = normaliseTier(tier);
  const offered = tiersAt(dest);
  const e3 = isOn('E3');
  // E3 (A-2, G-6): a tier the town lacks falls down the declared ladder (config stay.fallback_order),
  // the entire place last; before, it was the entire place, else whatever came first.
  const t = e3 ? pickTier(want, offered)?.tier
    : offered.includes(want) ? want
      // Without a home the ladder answers too: "whatever came first" was a dorm bed for who asked for a home.
      : offered.includes('home') ? 'home' : pickTier(want, offered)?.tier;
  if (!t) return null;
  const rec = recordOf(dest.id);
  const heads = Math.max(1, (adults || 0) + (children || 0));
  // Rooms are shared by whoever is travelling; a dorm bed is per sleeper.
  // E3 (A-4, A-15): a room holds the adults and up to two children on top; a child has a dorm bed of its own.
  const people = t === 'dorm' ? (e3 ? dormBeds(adults, children) : Math.max(1, (adults || 0) + Math.ceil((children || 0) * DORM_CHILD_OLD))) : heads;
  const rooms = e3 && t !== 'dorm' && t !== 'home' ? roomsFor(adults, children) : null;
  const n = Math.max(0, Math.round(nights || 0));
  const f = { ...DEFAULT_FEES, ...(fees || {}) };
  const startMs = parseDay(start);
  const basis = startMs != null ? 'dated' : month ? 'month' : 'annual';

  let lodging = 0, seasonSum = 0, first = null;
  const count = Math.max(1, n);
  for (let i = 0; i < count; i += 1) {
    const ms = startMs != null ? startMs + i * DAY : null;
    const one = nightFor(dest, rec, t, people, ms, month, rooms);
    if (!one) return null;
    if (!first) first = one;
    if (i < n) lodging += one.night;
    seasonSum += one.season;
  }
  const avgNight = n > 0 ? lodging / n : first.night;

  let cleaning = 0, service = 0, weekly = 1;
  if (t === 'home' && n > 0) {
    if (n >= (f.min_nights_for_weekly || 7)) weekly = 1 - (f.weekly_discount_pct || 0) / 100;
    lodging *= weekly;
    // E3 (A-3): every place the party books is cleaned; before, the fee was charged once.
    if (!first.charged) {
      cleaning = (f.cleaning_fee_frac_of_night || 0) * annualRate(dest, 'home', people) * (e3 ? first.units : 1);
      service = (lodging + cleaning) * ((f.service_fee_pct || 0) / 100);
    }
  }
  const total = lodging + cleaning + service;
  const src = (t === 'home' && acc.airbnb ? null : rec?.src?.[WIRE[t]]) || {};
  return {
    total: round2(total),
    perPerson: round2(total / heads),
    perNight: round2(n > 0 ? total / n : avgNight),
    nightlyPp: round2(avgNight / heads),
    rate: round2(first.rate),
    unit: first.unit,
    units: first.units,
    tier: t,
    tierRequested: want,
    fallback: t !== want,
    season: round2(seasonSum / count),
    cleaning: round2(cleaning),
    service: round2(service),
    weeklyDiscount: weekly < 1,
    q: src.q || acc.q || null,
    // REQ-data-2: the pipeline's own test (bed_rules.is_measured): q measured, beds present, a capture date.
    measured: isMeasured(acc),
    from: src.from || null,
    km: src.km ?? null,
    n: src.n ?? null,
    scaled: !!src.scaled,
    captured: acc.captured || null,
    basis,
  };
}

/** The cheapest bed for one person of two, per night (annual), across the
 *  tiers in a beds block: a dorm bed, or half a room or a place for two.
 *  For the "a bed from" facts (the PDF, the trip page). */
export function bedFromPerPerson(beds) {
  if (!beds) return null;
  const halves = [beds.private, beds.bnb_room, beds.hotel2, beds.hotel3, beds.bnb_home?.['2']]
    .filter((v) => v > 0).map((v) => v / 2);
  const all = [beds.dorm, ...halves].filter((v) => v > 0);
  return all.length ? Math.round(Math.min(...all) * 100) / 100 : null;
}

/** The 12 monthly nightly prices of a tier (EUR per unit), measured where the
 *  wire has them, else the annual figure repeated. For the month bars. */
export function monthRates(dest, tier, people = 2) {
  const t = normaliseTier(tier);
  const rec = recordOf(dest?.id);
  const out = [];
  for (let m = 1; m <= 12; m += 1) {
    const one = bedBlock(dest)?.beds ? nightFor(dest, rec, t, people, null, m) : null;
    out.push(one ? round2(one.rate) : null);
  }
  return out;
}

/** A-14: a curve whose dearest month is within `when.guide.stay_flat` of its cheapest has no
 *  cheap months to name (the same bar whenGuide's stayByMonth calls flat). */
export function flatCurve(curve) {
  return Math.max(...curve) / Math.min(...curve) < rule('when.guide').stay_flat;
}

/** The two cheapest months to stay (1-based), from the measured curve of the
 *  tier, or null without a measured curve or on a flat one. */
export function cheapestMonths(dest, tier = 'home') {
  const rec = recordOf(dest?.id);
  const curve = rec?.month?.[WIRE[normaliseTier(tier)]] || rec?.month?.hotel3 || rec?.month?.bnb_home;
  if (!Array.isArray(curve) || curve.length !== 12 || !curve.every((v) => v > 0) || flatCurve(curve)) return null;
  return curve.map((v, i) => [v, i + 1]).sort((a, b) => a[0] - b[0])
    .slice(0, 2).map(([, m]) => m).sort((a, b) => a - b);
}

/** The destination's 12-month price shape (a ratio to the year's mean) for
 *  the month price row, or null unless at least half the months were
 *  measured rather than filled. Reads the entire place first, then a 3-star
 *  room, then whatever bed was measured. */
export function seasonCurve(dest) {
  const rec = recordOf(typeof dest === 'string' ? dest : dest?.id);
  if (!rec?.month) return null;
  const measured = (rec.season_q || '').split('').filter((c) => c === 'm').length;
  if (measured < 6) return null;
  const curve = rec.month.bnb_home || rec.month.hotel3 || Object.values(rec.month)[0];
  if (!Array.isArray(curve) || curve.length !== 12 || !curve.every((v) => v > 0)) return null;
  const mean = curve.reduce((a, b) => a + b, 0) / 12;
  return curve.map((v) => Math.round((v / mean) * 1000) / 1000);
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

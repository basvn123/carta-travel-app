/**
 * groupPricer.js, what a group's trip costs, the same for every member (K1,
 * Friends round 4, decision-b.md sections 4 and 7; explore-style-everywhere.md
 * section 3). Pure, no React, node-tested (tests/groupPricer.test.mjs).
 *
 * A group holds one travel style (086 circles.travel_style): only its priced
 * fields. The land part of a trip (bed, food, getting around and the style's
 * own extras) is priced from that style and the group's headcount, never from
 * the viewer's own choices: the request is built from a clean base with the
 * view, the switched-off items, the bag, the start and the date mode pinned,
 * so two members with different settings read the same figure. Only "Jouw
 * vlucht" is each member's own line (their airport, their way).
 *
 *   groupStyleOf      the snapshot the owner saves for the group: the priced
 *                     fields and a name, party set to the headcount; never
 *                     the taste (explore, days) and never a limit
 *   groupChoices      the app choices that snapshot prices at, pinned
 *   groupRequest      the price request, at the group's best window
 *   groupPricer       { get(destId) -> { dayEur, day } }: the group's day
 *                     price a person at a place (memoised); without a group
 *                     style it hands back `fallback`, today's behaviour
 *   tripLines         a member's trip in lines that add up: Verblijf en eten,
 *                     Souvenirs, Marge, Jouw vlucht
 *   tripChoicesOf     the first stop's `choices` of the trip Klaar makes
 *   groupDayEur       one style's day a person at one place and window: the
 *                     figure the group's style page prints
 *   tripDayEur        the same figure for a trip made from the group (Plan's
 *                     style card), read from the trip's saved override, so
 *                     the page and the trip never print two prices
 */
import { priceDay } from '../../lib/price/priceDay.js';
import { priceRequest } from '../../lib/price/request.js';
import { normalizeExtras } from '../../lib/price/extras.js';
import { choicesFromStyle, normalizeStyle } from '../../lib/travelStyles.js';

/** The most people a group style prices for (lib/party.js max seats). */
const MAX_HEAD = 20;
const headOf = (n) => Math.min(MAX_HEAD, Math.max(1, Math.round(Number(n)) || 1));

/**
 * The style as the group keeps it: who (the headcount, all adults), the bed,
 * the table, the way there and the extras, with the name and the tone for
 * its cover. Everything else a style holds (the taste, the trade-offs) stays
 * the owner's own. Null without a style.
 */
export function groupStyleOf(style, headcount) {
  const s = normalizeStyle(style);
  if (!s) return null;
  const n = headOf(headcount);
  return {
    name: s.name,
    nameKey: s.nameKey,
    tone: s.tone,
    who: { kind: 'group', adults: n, kids: 0, babies: 0 },
    stay: s.stay,
    lifestyle: { ...s.lifestyle },
    way: s.way,
    ways: [...s.ways],
    extras: { ...s.extras },
  };
}

/**
 * The choices a group style prices at. Built from nothing but the style and
 * the headcount: a viewer's price_view, switched-off items, bag, start and
 * date mode would each move a figure, so each is pinned here.
 */
export function groupChoices(style, headcount) {
  const base = choicesFromStyle(style);
  return {
    ...base,
    group_size: headOf(headcount),
    children: 0,
    babies: 0,
    price_view: 'pp',
    price_span: 'day',
    price_excluded: [],
    baggage_key: null,
    origin: null,
    drive_home: null,
    origin_kind: 'place',
  };
}

/** The price request at the group's best window (exact dates), or any time
 *  of year at the default stay when there is no window yet. */
export function groupRequest(style, headcount, win = null) {
  const choices = groupChoices(style, headcount);
  if (win?.start && win?.end && win.end > win.start) {
    return priceRequest({ choices: { ...choices, date_mode: 'dates' }, departDate: win.start, returnDate: win.end, ownDates: true });
  }
  return priceRequest({ choices: { ...choices, date_mode: 'any' } });
}

/**
 * The group's day prices. `get(destId)` answers { dayEur, day } (day is the
 * engine's whole answer, with its lines) the way App's exploreIndices does,
 * so the step pages read it the same; each place is priced once (the engine
 * repairs a place against the whole catalogue, which is not free).
 *
 * Without a group style (an old group, or 086 not live) it is `fallback`:
 * every member reads their own settings, as before round 4.
 */
export function groupPricer({ style = null, headcount = 0, win = null, destinations = null, fallback = null } = {}) {
  if (!style || !(headcount > 0)) return fallback;
  const req = groupRequest(style, headcount, win);
  const memo = new Map();
  return {
    grouped: true,
    request: req,
    get(destId) {
      const id = String(destId);
      if (memo.has(id)) return memo.get(id);
      const d = destinations?.[id] || null;
      let day = null;
      if (d) {
        try { day = priceDay(d, req, destinations); } catch { day = null; }
      }
      const out = day && Number.isFinite(day.dayEur) ? { dayEur: day.dayEur, day } : null;
      memo.set(id, out);
      return out;
    },
  };
}

const ok = (v) => Number.isFinite(v) && v >= 0;

/**
 * A member's trip as lines that add up to the figure (honest numbers):
 *
 *   land       the day price as printed (whole euros) times the nights, the
 *              rule Waar and Klaar use (whereView.allIn), so a place costs
 *              the same on every step
 *   souvenirs  the style's own souvenirs a person for the trip, whole euros
 *   margin     the style's margin on the land without it, whole euros
 *   stay       Verblijf en eten: the land minus the two extras, so the
 *              rounding of the day stays in the stay and never needs a line
 *   flight     your own return fare, or null ("Nog niet")
 *   total      the lines that are in; `complete` when the land and the
 *              flight both are
 *
 * `day` is the engine's answer for the place (groupPricer().get().day); with
 * only a `dayEur` (the fallback) there are no extras lines.
 */
export function tripLines({ dayEur = null, day = null, nights = null, fare = null, extras = null } = {}) {
  const flight = ok(fare) ? Math.round(fare) : null;
  const n = Number.isInteger(nights) && nights > 0 ? nights : null;
  const de = ok(dayEur) ? dayEur : null;
  const land = de != null && n ? Math.round(de) * n : null;
  let souvenirs = 0;
  let margin = 0;
  if (land != null && day?.lines) {
    const x = normalizeExtras(extras ?? day.request?.extras);
    const on = (k) => day.lines.find((l) => l.key === k && l.status === 'included' && l.eur != null);
    if (on('souvenirs')) souvenirs = x.souvenirs;
    const m = on('margin');
    if (m) margin = Math.round(m.eur * n);
    // A land so small the extras would leave the stay below zero is not a
    // real trip; keep the land whole rather than print a negative line.
    if (souvenirs + margin > land) { souvenirs = 0; margin = 0; }
  }
  const stay = land != null ? land - souvenirs - margin : null;
  const parts = [land, flight].filter((v) => v != null);
  return {
    stay,
    souvenirs: land != null && souvenirs > 0 ? souvenirs : null,
    margin: land != null && margin > 0 ? margin : null,
    land,
    flight,
    total: parts.length ? parts.reduce((s, v) => s + v, 0) : null,
    complete: land != null && flight != null,
  };
}

/** The planner's word for a style's way there (useTripPlanner transportPref):
 *  driving there is the own car, train and bus are public, the rest Viantra picks. */
const PREF_OF_WAY = { car: 'owncar', train: 'public', bus: 'public' };

/**
 * The first stop's `choices` of the trip Klaar makes (auth/circles.js
 * makeCircleTrip): the party, the price request (bed, table, extras), the
 * way and the style's label, so the trip prices as the group did and
 * Plan shows "Reisstijl van de groep" locked. Null without a style: the trip
 * is made as before (the viewer's settings, two people).
 */
export function tripChoicesOf(style, headcount, { circleId = '', groupName = '' } = {}) {
  const g = groupStyleOf(style, headcount);
  if (!g) return null;
  return {
    groupSize: g.who.adults,
    priceRequest: { stay: g.stay, lifestyle: { ...g.lifestyle }, extras: { ...g.extras } },
    transportPref: PREF_OF_WAY[g.way] || 'auto',
    style: {
      name: g.name, nameKey: g.nameKey, tone: g.tone, stay: g.stay, way: g.way,
      group: { id: String(circleId || ''), name: String(groupName || '').slice(0, 80) },
    },
  };
}

/**
 * One style's day a person for the group at one place, in one window: the
 * figure the group's style page prints (GroupStylePage). Null without a
 * style, a headcount, a place or a price.
 */
export function groupDayEur(style, headcount, { destId = null, win = null } = {}, destinations = null) {
  const g = groupStyleOf(style, headcount);
  if (!g || !destId || !destinations) return null;
  const v = groupPricer({ style: g, headcount: g.who.adults, win, destinations })?.get(destId)?.dayEur;
  return Number.isFinite(v) ? v : null;
}

/**
 * The same figure for a trip made from the group (lib/groupTripStyle.js
 * styleOverrideOf), at the trip's own place and dates: Plan's style card
 * prints this, so a member never reads one price on the group's page and
 * another on the trip. Null for a trip with no place yet (the card then
 * shows the studio's figure). A trip saved before the way was kept prices
 * at any way, as it was made.
 */
export function tripDayEur(override, { destId = null, start = null, end = null } = {}, destinations = null) {
  if (!override || !(override.groupSize > 0)) return null;
  const l = override.label || {};
  const style = {
    name: l.name || '', nameKey: l.nameKey || '', tone: l.tone || 'mist',
    stay: override.stay || l.stay, lifestyle: override.lifestyle, extras: override.extras,
    ...(l.way ? { way: l.way, ways: [l.way] } : {}),
  };
  return groupDayEur(style, override.groupSize, { destId, win: start && end ? { start, end } : null }, destinations);
}

/**
 * compareWords.js, Compare said the way a friend would (K1, reel tabs v2,
 * checkpoint D2+D3 round 5, owner: "human, language, more custom, it can be
 * more simple"). Two to four ticked trips become one plain sentence for each
 * thing that differs, what is the same said once, and what is not priced
 * yet named apart. Pure: no React, no words; TripCompare turns each item
 * into its sentence.
 *
 * Honest numbers: every figure is the trip's own (cardView, compareRows);
 * a sentence whose figure is missing on any trip is left out, never
 * guessed. A total with any line not priced yet (the flight, getting
 * around, the bed or food) is never set against another. Rain days are not in the finder's catalogue, so no sentence names
 * them. The weather sentence speaks of "the weather you asked for" only
 * when the traveller answered the weather question.
 */
import RECOMMEND from '../../../config/recommend.json' with { type: 'json' };
import { compareRows } from '../../lib/recommend/compare.js';
import { cardView } from './cardModel.js';
import { totalUnit, unpricedSlot as unpricedLine } from './priceCard.js';

/** The one index whose value leads, 'tie' when two share it, null when any value is missing. */
function lead(vals, { high = false } = {}) {
  if (vals.length < 2 || vals.some((v) => !Number.isFinite(v))) return null;
  const best = high ? Math.max(...vals) : Math.min(...vals);
  const at = vals.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
  return at.length === 1 ? at[0] : 'tie';
}

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/** A slot the trip has no figure for (public transport with no fare reads as none), the found trip's own test. */
const unpricedSlot = (trip, id) => {
  const s = trip.slots?.find((x) => x.id === id);
  return s ? unpricedLine(s) : false;
};

/**
 * Two totals closer than this share of the lower one read "about the same
 * price" (judgement trips 5: €11 on €1,950 is not a win). 2 % until the
 * owner sets the gap (docs/owner).
 */
export const SAME_PRICE_SHARE = 0.02;

/** The short word a won sentence gives the summary line (two trips only). */
const SUM_WORD = { price: 'cheaper', there: 'quicker', warmer: 'warmer', weatherAsked: 'weather', crowds: 'quieter', match: 'fit' };

/**
 * What Compare says.
 *   trips     the ticked trips, in tick order
 *   ctx       { destinations, settings }
 * -> {
 *   views     cardView of each trip
 *   rows      compareRows (the figures behind the sentences)
 *   says      [{ key, win?, diffs?, each?, month?, nights?, more?, rows: [row keys] }]
 *   same      [{ key, ... }] what every trip shares ({ key: 'price', about } when the gap is under SAME_PRICE_SHARE)
 *   notPriced { flight: [i], around: [i], other: [i] } trips with that line not priced yet
 *   heldBack  true when the totals are not set side by side (a line Not yet)
 *   units     ['partial' | 'soFar' | ''] each postcard total's word, as its trip page
 *   sum       [{ i, words: [word] }] the summary line, two trips only
 * }
 */
export function compareSays(trips, { destinations = {}, settings = null } = {}) {
  const views = trips.map((trip) => cardView(trip, destinations, settings));
  const rows = compareRows(trips, { settings, destinations });
  const says = [];
  const same = [];
  const month = views.find((v) => v.month)?.month || null;
  const notPriced = {
    flight: views.map((v, i) => (v.partial ? i : -1)).filter((i) => i >= 0),
    around: trips.map((trip, i) => (unpricedSlot(trip, 'local') ? i : -1)).filter((i) => i >= 0),
    other: trips.map((trip, i) => (['stay', 'food'].some((id) => unpricedSlot(trip, id)) ? i : -1)).filter((i) => i >= 0),
  };
  // Each postcard's total says what its found trip page says (priceCard.js):
  // "without the flight", "so far" when another line is Not yet, else nothing.
  const units = trips.map((trip) => ({ Partial: 'partial', SoFar: 'soFar' })[totalUnit(trip)] || '');
  const nights = views.map((v) => v.nights);
  const nightsDiffer = nights.every(Number.isFinite) && nights.some((n) => n !== nights[0]);

  // The price, for the group: only when every total is whole. A total that
  // is "so far" (any line Not yet, the flight or any other) is never set
  // against another (judgement trips 5); the sheet says why in words.
  const whole = units.every((u) => !u);
  const heldBack = !whole;
  if (whole) {
    const vals = views.map((v) => (Number.isFinite(v.total) ? Math.round(v.total) : null));
    const win = lead(vals);
    const diffs = win == null || win === 'tie' ? null : vals.map((v) => v - vals[win]);
    const near = win === 'tie' || (diffs && diffs.every((d) => d <= SAME_PRICE_SHARE * vals[win]));
    if (win != null && near) same.push({ key: 'price', about: win !== 'tie' });
    else if (win != null) {
      // Two trips of different lengths: the sentence names the nights in
      // the same breath, and the summary does not call it cheaper.
      const withNights = trips.length === 2 && nightsDiffer;
      says.push({ key: 'price', win, diffs, head: views[win].head, ...(withNights ? { nights } : {}), rows: ['total', 'flight', 'stay', 'days'] });
    }
  }

  // Getting there: the minutes the card shows (flight and transfer where known).
  {
    const vals = views.map((v) => (Number.isFinite(v.minutes) ? Math.round(v.minutes) : null));
    const win = lead(vals);
    if (win != null && win !== 'tie') says.push({ key: 'there', win, diffs: vals.map((v) => v - vals[win]), rows: ['door'] });
    if (views.every((v) => v.way === 'plane' && v.stops === 0)) same.push({ key: 'direct' });
  }

  // The weather: closest to the answer when the weather was asked, else the warmer.
  {
    const vals = views.map((v) => (Number.isFinite(v.high) ? Math.round(v.high) : null));
    const asked = (settings?.answered || []).includes('g:weather') ? RECOMMEND.month.tmaxByWeather?.[settings?.guide?.weather] : null;
    if (vals.every(Number.isFinite) && vals.every((v) => v === vals[0])) same.push({ key: 'high', c: vals[0], month });
    else if (Number.isFinite(asked)) {
      const win = lead(vals.map((v) => (v == null ? null : Math.abs(v - asked))));
      if (win != null && win !== 'tie') says.push({ key: 'weatherAsked', win, each: vals, month, rows: ['weather'] });
    } else {
      const win = lead(vals, { high: true });
      if (win != null && win !== 'tie') says.push({ key: 'warmer', win, each: vals, month, rows: ['weather'] });
    }
  }

  // Crowds in the month: the quieter one.
  {
    const vals = views.map((v) => (Number.isFinite(v.crowd) ? v.crowd : null));
    const win = lead(vals);
    if (win === 'tie' && vals.every((v) => v === vals[0])) same.push({ key: 'crowd', tier: vals[0] });
    else if (win != null && win !== 'tie') says.push({ key: 'crowds', win, month, rows: ['crowds'] });
  }

  // What each is for: the traveller's own likes the trip matches.
  {
    const lists = views.map((v) => v.goodFor);
    if (lists.some((l) => l.length)) {
      if (lists.every((l) => l.length && sameSet(l, lists[0]))) same.push({ key: 'likes', likes: lists[0] });
      else says.push({ key: 'likes', each: lists, rows: ['match'] });
    }
  }

  // The fit with the answers.
  {
    const vals = views.map((v) => v.pct);
    const win = lead(vals, { high: true });
    if (win != null && win !== 'tie') says.push({ key: 'match', win, each: vals, rows: ['match'] });
  }

  // The budget, each trip on its own; a trip without a whole total says nothing.
  {
    const each = trips.map((trip, i) => (trip.budget?.eur && !views[i].partial && Number.isFinite(trip.budget?.delta) ? Math.round(trip.budget.delta) : null));
    if (each.some((v) => v != null)) says.push({ key: 'budget', each, rows: ['budget'] });
  }

  // The nights: with two trips one sentence for the longer one ("gives you
  // 2 more nights: 7 against 5"), left out when the price sentence already
  // names them; with three or four, each trip's own.
  if (nights.every(Number.isFinite) && !nightsDiffer) same.push({ key: 'nights', n: nights[0] });
  else if (nightsDiffer && !says.some((s) => s.key === 'price' && s.nights)) {
    if (trips.length === 2) {
      const win = nights[0] > nights[1] ? 0 : 1;
      says.push({ key: 'nights', win, more: nights[win] - nights[1 - win], each: nights, rows: [] });
    } else says.push({ key: 'nights', each: nights, rows: [] });
  }

  const sumWord = (s) => (s.key === 'price' && s.nights ? null : SUM_WORD[s.key]);
  const sum = trips.length === 2
    ? [0, 1].map((i) => ({ i, words: says.filter((s) => s.win === i && sumWord(s)).map(sumWord).slice(0, 2) })).filter((x) => x.words.length)
    : [];
  return { views, rows, says, same, notPriced, heldBack, units, sum };
}

/**
 * "See them side by side" in a circle (K1, reel tabs v2, checkpoint E,
 * `friends-circle-3-side-by-side.png`): the circle's two leading places
 * through the same rules as Compare. What each costs you all in is set side
 * by side only when both are whole ("about the same price" under
 * SAME_PRICE_SHARE); a total with a part Not yet is "so far" and never set
 * against another. Then the flight and a day there, each said apart where
 * the two split them; the warmth that month; the time in the air; the votes.
 *
 *   cols   [{ total, complete, flight, day, high, minutes, forN, againstN }]
 *          total and its parts from whereView.allIn; null where missing
 *   month  the circle's month (1 to 12), or null
 * -> { says, same, heldBack, units, sum, missing: { flight: [i], day: [i] } }
 */
export function compareCircleSays(cols, { month = null } = {}) {
  const says = [];
  const same = [];
  const num = (v) => (Number.isFinite(v) ? Math.round(v) : null);
  const whole = cols.every((c) => c.complete && Number.isFinite(c.total));
  const units = cols.map((c) => (Number.isFinite(c.total) && !c.complete ? 'soFar' : ''));
  let priceWin = null;
  if (whole) {
    const vals = cols.map((c) => num(c.total));
    const win = lead(vals);
    const diffs = win == null || win === 'tie' ? null : vals.map((v) => v - vals[win]);
    const near = win === 'tie' || (diffs && diffs.every((d) => d <= SAME_PRICE_SHARE * vals[win]));
    if (win != null && near) same.push({ key: 'price', about: win !== 'tie' });
    else if (win != null) {
      priceWin = win;
      says.push({ key: 'price', win, diffs, head: 1, rows: [] });
    }
  }
  // The flight and a day there: said where both places have the figure and
  // one is lower; left out when both go the price sentence's way already.
  {
    const part = (vals) => {
      const win = lead(vals);
      return win == null || win === 'tie' ? null : { win, diff: Math.max(...vals) - vals[win] };
    };
    const flight = part(cols.map((c) => num(c.flight)));
    const day = part(cols.map((c) => num(c.day)));
    const echo = priceWin != null && (!flight || flight.win === priceWin) && (!day || day.win === priceWin);
    if ((flight || day) && !echo) says.push({ key: 'flightDay', flight, day, rows: [] });
  }
  {
    const vals = cols.map((c) => num(c.high));
    if (vals.every(Number.isFinite) && vals.every((v) => v === vals[0])) same.push({ key: 'high', c: vals[0], month });
    else {
      const win = lead(vals, { high: true });
      if (win != null && win !== 'tie') says.push({ key: 'warmer', win, each: vals, month, rows: [] });
    }
  }
  {
    const vals = cols.map((c) => (Number.isFinite(c.minutes) && c.minutes > 0 ? Math.round(c.minutes) : null));
    const win = lead(vals);
    if (win != null && win !== 'tie') says.push({ key: 'there', win, diffs: vals.map((v) => v - vals[win]), rows: [] });
  }
  says.push({ key: 'votes', each: cols.map((c) => ({ for: c.forN || 0, against: c.againstN || 0 })), rows: [] });
  const sum = cols.length === 2
    ? [0, 1].map((i) => ({ i, words: says.filter((s) => s.win === i && SUM_WORD[s.key]).map((s) => SUM_WORD[s.key]).slice(0, 2) })).filter((x) => x.words.length)
    : [];
  const missing = {
    flight: cols.map((c, i) => (c.flight == null ? i : -1)).filter((i) => i >= 0),
    day: cols.map((c, i) => (c.flight != null && c.day == null ? i : -1)).filter((i) => i >= 0),
  };
  return { says, same, heldBack: !whole, units, sum, missing };
}

/**
 * Judgement trips 4: a trip of more than one place is named by its places
 * joined ("Salzburg and Hallstatt"), so its sentence takes the plural verb
 * and, where the language agrees them, plural adjectives: the catalogs
 * carry each Compare sentence and summary word twice, the plural under
 * the same key with "Pl" on the end.
 */
export const joinedName = (trip) => (trip?.places?.length || 0) > 1;
export const pluralKey = (key, many) => (many ? `${key}Pl` : key);

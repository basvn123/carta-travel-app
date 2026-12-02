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
 * guessed. A total that leaves the flight out is never set against a whole
 * one. Rain days are not in the finder's catalogue, so no sentence names
 * them. The weather sentence speaks of "the weather you asked for" only
 * when the traveller answered the weather question.
 */
import RECOMMEND from '../../../config/recommend.json' with { type: 'json' };
import { compareRows } from '../../lib/recommend/compare.js';
import { cardView } from './cardModel.js';

/** The one index whose value leads, 'tie' when two share it, null when any value is missing. */
function lead(vals, { high = false } = {}) {
  if (vals.length < 2 || vals.some((v) => !Number.isFinite(v))) return null;
  const best = high ? Math.max(...vals) : Math.min(...vals);
  const at = vals.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
  return at.length === 1 ? at[0] : 'tie';
}

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/** A slot the trip has no figure for (public transport with no fare reads as none, as on the found trip). */
const unpricedSlot = (trip, id) => {
  const s = trip.slots?.find((x) => x.id === id);
  if (!s) return false;
  return s.eurGroup == null || (id === 'local' && s.pick?.id === 'public' && s.eurGroup === 0);
};

/** The short word a won sentence gives the summary line (two trips only). */
const SUM_WORD = { price: 'cheaper', there: 'quicker', warmer: 'warmer', weatherAsked: 'weather', crowds: 'quieter', match: 'fit' };

/**
 * What Compare says.
 *   trips     the ticked trips, in tick order
 *   ctx       { destinations, settings }
 * -> {
 *   views     cardView of each trip
 *   rows      compareRows (the figures behind the sentences)
 *   says      [{ key, win?, diffs?, each?, month?, rows: [row keys] }]
 *   same      [{ key, ... }] what every trip shares
 *   notPriced { flight: [i], around: [i] } trips with that line not priced yet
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
  };

  // The price, for the group: only when every total is whole (no flight left out).
  if (!notPriced.flight.length) {
    const vals = views.map((v) => (Number.isFinite(v.total) ? Math.round(v.total) : null));
    const win = lead(vals);
    if (win === 'tie') same.push({ key: 'price' });
    else if (win != null) says.push({ key: 'price', win, diffs: vals.map((v) => v - vals[win]), head: views[win].head, rows: ['total', 'flight', 'stay', 'days'] });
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

  // The nights.
  {
    const vals = views.map((v) => v.nights);
    if (vals.every(Number.isFinite) && vals.every((v) => v === vals[0])) same.push({ key: 'nights', n: vals[0] });
    else if (vals.every(Number.isFinite)) says.push({ key: 'nights', each: vals, rows: [] });
  }

  const sum = trips.length === 2
    ? [0, 1].map((i) => ({ i, words: says.filter((s) => s.win === i && SUM_WORD[s.key]).map((s) => SUM_WORD[s.key]).slice(0, 2) })).filter((x) => x.words.length)
    : [];
  return { views, rows, says, same, notPriced, sum };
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

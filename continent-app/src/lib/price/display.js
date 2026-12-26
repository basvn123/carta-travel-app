/**
 * What a price shows, in the traveller's view (T694, plan rule 4): per
 * person, or the total for the whole group. The engine prices per person per
 * day; a view only multiplies, so the two views can never disagree.
 *
 *   per person   the day a person a day; a way there a person, return
 *   total        the day x seats; a way there x seats
 *
 * G12 (D10, Prices shown): the span multiplies on top, 'day' by 1 and 'trip'
 * by the nights. Before G12 'total' always meant seats x nights while the
 * Explore row meant seats x one day: two group rules (explore-settings.md
 * 2d). Now the span says which, and a request without one (older callers)
 * reads 'total' as the trip, as it did.
 *
 * A filter or a sort compares the number on the card in the same view (V15):
 * the shown figure and the shown threshold are the per-person ones times the
 * same factor, so the result and the order are the same in both views (V16).
 */
import { DEFAULT_PRICE_REQUEST, seatsOf } from './request.js';

const cents = (v) => Math.round(v * 100) / 100;

export const isTotalView = (req) => (req || DEFAULT_PRICE_REQUEST).view === 'total';

/** 'day' or 'trip': the request's span, else the pre-G12 reading. */
export function spanOf(req) {
  const r = req || DEFAULT_PRICE_REQUEST;
  if (r.span === 'day' || r.span === 'trip') return r.span;
  return isTotalView(r) ? 'trip' : 'day';
}

/** The day-price factor: seats for the group (else 1), times the nights
 *  for the whole trip. */
export function viewFactor(req) {
  const r = req || DEFAULT_PRICE_REQUEST;
  return (isTotalView(r) ? seatsOf(r) : 1) * (spanOf(r) === 'trip' ? r.nights : 1);
}

/** The way-there factor: 1 per person, seats for the group. */
export function wayFactor(req) {
  const r = req || DEFAULT_PRICE_REQUEST;
  return isTotalView(r) ? seatsOf(r) : 1;
}

/** A per-person day amount in the view, whole cents; null stays null. */
export function shownDay(eur, req) {
  return eur == null || !Number.isFinite(eur) ? null : cents(eur * viewFactor(req));
}

/** A per-person amount for the way there in the view. */
export function shownWay(eur, req) {
  return eur == null || !Number.isFinite(eur) ? null : cents(eur * wayFactor(req));
}

/** The unit words for a day amount in the view, through i18n. */
export function dayUnit(t, req) {
  const r = req || DEFAULT_PRICE_REQUEST;
  const trip = spanOf(r) === 'trip';
  if (!isTotalView(r) && !trip) return t('dest.priceDayUnit');
  const seats = isTotalView(r) ? seatsOf(r) : 1;
  if (!trip) return t('settingsSum.unitDayGroup', { n: seats });
  return t('price.unitTotal', {
    people: seats === 1 ? t('receipt.onePerson') : t('receipt.nPeople', { n: seats }),
    nights: r.nights === 1 ? t('receipt.oneNight') : t('receipt.nNights', { n: r.nights }),
  });
}

/**
 * Honest gaps (T1075, D10, owner rule: never a made-up number). The parts of a
 * place's price that have no figure yet, from the engine's own lines: today
 * local transport, which waits on a fare source (T714-b). A part the traveller
 * switched off is not a gap. Returns line keys, in line order.
 */
export function unmeasuredParts(row) {
  return (row?.lines || [])
    .filter((l) => l.key === 'transport' && l.quality === 'missing' && l.status !== 'excluded')
    .map((l) => l.key);
}

/** REQ-data-2: true when the bed figure is modelled, not measured: not a scrape of this town the pipeline
 *  can date (bed_rules.is_measured). The figure stays; the note sits next to it. */
export function bedIsModelled(row) {
  return (row?.lines || []).find((x) => x.key === 'bed')?.modelled === true;
}

/** E3: the tier a bed was priced at when the town lacks the one asked for, { asked, tier }, else null. */
export function bedFallback(row) {
  const x = (row?.lines || []).find((y) => y.key === 'bed');
  return x?.basis?.tierFallback && x.basis.tierAsked && x.basis.tier ? { asked: x.basis.tierAsked, tier: x.basis.tier } : null;
}

/** The tier the bed is priced at: the one asked for, or the one that stands in for it where the town lacks it. */
export const bedTier = (row, asked = 'home') => row?.standIn || bedFallback(row)?.tier || asked;

/**
 * The row a screen draws: the row itself, or the town's private room where it has no home and no hotel price
 * (`room`, lib/costIndex.js roomRow), marked `standIn: 'private'`. Only for a screen that names the room
 * beside the price; everything else keeps the row, which has no price.
 */
export const shownCost = (row) => (row?.room && row.dayEur == null && row.room.dayEur != null
  ? { ...row.room, way: row.way, standIn: 'private' } : row);

/** True when the bed price rests on few scraped properties (stay.thin_obs or fewer). */
export function bedIsThin(row) {
  return !!(row?.lines || []).find((l) => l.key === 'bed')?.thin;
}

/** True when the bed price is an estimate from the town's other kinds: no hotel of the class asked for priced
 *  it. The opened price always says so (the owner's yes of 2026-12-25). */
export function bedIsGuess(row) {
  return (row?.lines || []).find((l) => l.key === 'bed')?.guess === true;
}

/** The word beside a bed price that is no price we found in the town, as its i18n key: the site it is a price
 *  on (decision 0021), else "Estimate". With "Sub" behind it: the same word after the bed's name. */
const FROM_WORD = { airbnb: 'price.bedAirbnb' };
export const bedWord = (row) => FROM_WORD[(row?.lines || []).find((l) => l.key === 'bed')?.guessFrom] || 'price.bedGuess';

/** True when the bed price is any estimate: worked out from the town's other kinds, or resting on too few or
 *  undated prices of the town itself (`est` on the wire). The opened price says so once, at the bed; a card
 *  in a list does not (owner note 97), and it stands apart from the notes of flag E3. */
export const bedIsEstimate = (row) => bedIsGuess(row) || bedIsModelled(row);

/** The same for a trip's stop (price/stay.js quoteStay): any estimate, since a trip opens its price by itself.
 *  Never where the traveller filled in their own price. */
export const stayIsGuess = (stay) => !!stay && !stay.ownAccom && bedIsEstimate(stay.day);

// The day lines that name a part of the day sentence (lib/dayIncludes.js).
const DAY_PART_OF = { bed: 'bed', food: 'food', transport: 'transport' };

/**
 * The parts the day figure holds, from the engine's own lines (T698, B11:
 * the short line names what is in the price): every included line that has
 * an amount, in line order. Local transport joins by itself once F8 prices
 * it; a line the traveller switched off leaves the sentence.
 */
export function includedParts(row) {
  if (!row?.lines) return ['bed', 'food'];
  return row.lines
    .filter((l) => l.status === 'included' && l.eur != null && DAY_PART_OF[l.key])
    .map((l) => DAY_PART_OF[l.key]);
}

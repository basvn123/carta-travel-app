// The trip's cost in four tiles (T820, owner 2026-10-29: "four tiles"):
// Flights (or Driving), Getting around, Stay and Food. Every tile is a sum of
// quoteTrip()'s own parts, so the four always add up to grandTotal to the
// cent; no tile prices anything itself. A tile whose way there or home has
// no price yet says so (`missing`), and a tile with nothing in it says it is
// not needed rather than showing €0 as a price.

import { isOn } from '../flags.js';
import { leftOutOf } from './gaps.js';

const r2 = (n) => Math.round(n * 100) / 100;

/**
 * Whether a trip has anything to price under Getting around: a leg between
 * two stops (one without a figure counts), a day trip, a hire car, or money
 * already in it. One town by public transport has nothing: no total holds
 * the way from the airport since K1 (owner note 86), so the part is absent
 * from that trip, never "not yet". A quote that does not say (no `legs`
 * list) counts as having something, so a missing fare is never hushed up.
 */
export function aroundNeeded(priced) {
  const p = priced?.parts || {};
  if ((p.between || 0) + (p.car || 0) + (p.daytrips || 0) + (p.drive || 0) > 0) return true;
  if (!Array.isArray(priced?.legs)) return true;
  return priced.legs.length > 0 || (priced.dayTrips?.length || 0) > 0
    || Boolean(priced.tripHasCar && !priced.flight?.driving);
}

/**
 * `absent` marks a Getting around with nothing to price (aroundNeeded): the
 * screens leave the part out.
 * @param {object} priced quoteTrip() output
 * @returns {Array<{key:'travel'|'around'|'stay'|'food', eur:number, parts:string[], driving:boolean, missing:boolean, empty:boolean, absent?:boolean}>}
 */
export function costTiles(priced) {
  if (!priced?.parts) return [];
  const p = priced.parts;
  const driving = Boolean(priced.flight?.driving);
  const cf = priced.cartaFlight || {};
  const tr = priced.travelSplit || { legacy: false, out: 0, back: 0 };
  // A way there or home with no figure at all (no flight found, not typed).
  const wayMissing = (dir) => {
    // E4: a drive that cannot be priced (over 20 hours, or an island no short ferry serves) is missing, not free.
    if (driving) return isOn('E4') && !!priced.driveLegs && !priced.driveLegs.own && !priced.driveLegs[dir === 'out' ? 'out' : 'home'] && !(tr[dir] > 0);
    if (tr.legacy) return false;
    if ((tr[dir] || 0) > 0) return false;
    if (cf[dir]?.cost) return false;
    if (priced.flight?.own && (priced.flight.cost_total || 0) > 0) return false;
    return true;
  };
  // T861: the way to the home airport is part of getting there.
  const travelParts = driving ? ['travel', 'drive', 'flights', 'airport'] : ['travel', 'flights', 'airport'];
  // T843: day trips from a base are getting around too.
  const aroundParts = driving ? ['between', 'car', 'daytrips'] : ['drive', 'between', 'car', 'daytrips'];
  const sum = (keys) => r2(keys.reduce((n, k) => n + (p[k] || 0), 0));
  const tile = (key, keys, extra = {}) => {
    const eur = sum(keys);
    return { key, eur, parts: keys, driving, missing: false, empty: eur <= 0, ...extra };
  };
  const travel = tile('travel', travelParts);
  travel.missing = wayMissing('out') || wayMissing('back');
  travel.empty = travel.eur <= 0 && !travel.missing;
  // E1: the stay tile keeps its figure and names the stops with no bed price
  // (`leftOut`, city names), so a partial stay never reads as the whole stay.
  const stay = tile('stay', ['beds']);
  const noBed = isOn('E1') ? leftOutOf(priced.missing, 'bed') : [];
  stay.leftOut = noBed.map((m) => priced.stopDetails?.[m.stop]?.dest?.city).filter(Boolean);
  const tiles = [
    travel,
    tile('around', aroundParts, !driving && !aroundNeeded(priced) ? { absent: true } : {}),
    stay,
    tile('food', ['days']),
  ];
  // K1 round 4: the travel style's own extras (souvenirs, margin) are a
  // fifth tile, only when set, so every trip without them keeps its four.
  if ((p.souvenirs || 0) + (p.margin || 0) > 0) tiles.push(tile('extras', ['souvenirs', 'margin']));
  // E4 (price/ferry.js): a ferry the trip takes and nothing prices is a part of its own, "Not yet", so no total looks whole.
  if (leftOutOf(priced.missing, 'ferry').length) tiles.push(tile('ferry', [], { missing: true, empty: false }));
  return tiles;
}

/**
 * Whether a tile reads "Not yet" (K1, reel tabs v2, judgement trips 2): its
 * way there or home has no price, or Getting around is empty on a trip that
 * does not drive. Nothing in getting around there means no fare was found
 * for the buses and trains, so the trip page says what the found trip says;
 * a part with nothing to price (`absent`) misses no fare. Display only: the
 * tiles and their sums stay.
 */
export function tileNotYet(tile) {
  if (!tile) return false;
  return Boolean(tile.missing || (tile.key === 'around' && tile.empty && !tile.driving && !tile.absent));
}

/** Which tile a receipt line (tripLines' key) belongs to; null for the ferry left out, whose tile already says all there is. */
export function tileOfLine(lineKey, driving = false) {
  if (lineKey === 'out' || lineKey === 'back' || lineKey === 'travel' || lineKey === 'airport') return 'travel';
  if (lineKey === 'drive') return driving ? 'travel' : 'around';
  if (lineKey === 'beds' || lineKey === 'bedsMissing') return 'stay';
  if (lineKey === 'ferryMissing') return null;
  if (lineKey === 'days') return 'food';
  if (lineKey === 'souvenirs' || lineKey === 'margin') return 'extras';
  return 'around';
}

/**
 * The destination page's price card, as arithmetic (T429, owner decision
 * 2026-10-13: one cost truth). In the engine since T702 (plan F6, was
 * lib/destPrice.js priceFromIndex): `quoteNights` multiplies the engine's
 * day row by the nights and the party, every included line once, so the
 * total holds exactly what the day holds. The day never includes the car
 * (priceDay carLine is not_included: a hire is a trip choice quoteTrip
 * adds), so the car line here only counts if a caller marks it included.
 *
 * The page prices a stay on the SAME basis as the Explore card and the map
 * pin: the computeCosts row at the traveller's Lifestyle (lib/costIndex.js),
 * whose stayEur and foodEur are euros per person per day. The card multiplies
 * that day by the nights and the party, so Rome reads the same day figure on
 * the card, the pin and the page, and the total is that figure times the
 * stay. The first-run receipt (lib/firstRun.js) still prices the trip page
 * and the landing page on its own seasoned basis; this file does not touch it.
 *
 *   costRow   the computeCosts row: { stayEur, foodEur, dayEur, stayLevel, foodLevel }
 *   nights    whole nights, at least 1
 *   people    the party, at least 1
 *   fare      the fare the traveller typed for the whole party, or null
 *   carta     Viantra's return flight for the party near the dates, from
 *             flights/flights.js roundTripNear(), or null (T517); a typed
 *             fare wins over it
 *
 * Returns null when the row cannot price a day (no bed or no food figure),
 * else { lines, total, each, est, dayEur, nights, people }. Each line is
 * rounded to cents, and the total is the sum of the rounded lines, so the
 * receipt always adds up on screen. A line is an estimate when its figure is
 * not measured in this town; a typed fare is the traveller's own and never is.
 */

const round2 = (v) => Math.round(v * 100) / 100;

/**
 * `activities` (T715, plan F9): the things to do the traveller switched on
 * in the calculator, [{ eur }] a person for the visit (lib/price/doPrice.js);
 * off by default, so the total is the reference amount until one is on, and
 * switching one on adds exactly its price times the party (V9).
 *
 * `way` (T1026): the way there the traveller picked on the place page when it
 * is not the plane, { mode: 'train' | 'bus' | 'car', total } for the party,
 * return (browse/placeWays.js). It stands where the flight would, so the
 * total is the trip by that way; without it the flight (typed or Viantra's) is
 * the way there, as before.
 *
 * `hire` (E4c, D13): the hire car of a place that needs one, in euros for the
 * party (browse/placeWays.js cardHire, 0 with E4 at old). It stands as the
 * receipt's `car` line beside a flight, so the total holds the plane way the
 * card's own plate shows; it is a trip choice, never in the day figure.
 */
const bedOf = (row) => (row?.lines || []).find((l) => l.key === 'bed');
// E3: the tier a bed fell to when the town lacks the one asked for (the same read as display.js bedFallback, kept here so this file stays import free).
const bedFallback = (row) => { const b = bedOf(row); return b?.basis?.tierFallback && b.basis.tierAsked && b.basis.tier ? { asked: b.basis.tierAsked, tier: b.basis.tier } : null; };

export function quoteNights(costRow, nights, people, fare = null, carta = null, activities = [], way = null, hire = 0) {
  if (costRow?.stayEur == null || costRow?.foodEur == null) return null;
  const stay = Number(costRow.stayEur);
  const food = Number(costRow.foodEur);
  if (!Number.isFinite(stay) || !Number.isFinite(food)) return null;
  const n = Math.max(1, Math.round(Number(nights) || 1));
  const p = Math.max(1, Math.round(Number(people) || 1));

  // T695 (rule 9): an item switched off in the opened price leaves the
  // receipt, so the total is always the sum of the items that are on (V9).
  const off = new Set((costRow.lines || []).filter((l) => l.status === 'excluded').map((l) => l.key));
  const lines = [];
  const fareEur = Number(fare?.costTotal);
  if (way && way.mode !== 'plane' && way.total > 0) {
    lines.push({ key: 'way', mode: way.mode, eur: round2(way.total), est: true });
  } else if (Number.isFinite(fareEur) && fareEur > 0) {
    lines.push({ key: 'flight', eur: round2(fareEur), est: false });
  } else if (carta?.total > 0) {
    lines.push({ key: 'flight', eur: round2(carta.total), est: false, carta });
  }
  if (!off.has('bed')) lines.push({ key: 'stay', eur: round2(stay * n * p), est: costRow.stayLevel !== 'city', ...(bedOf(costRow)?.thin ? { thin: true } : {}), ...(bedOf(costRow)?.guess ? { guess: true } : {}),
    // REQ-data-2 and E3: a modelled bed and a bed priced at another tier say so beside the figure.
    ...(bedOf(costRow)?.modelled ? { modelled: true } : {}), ...(bedFallback(costRow) ? { fallback: bedFallback(costRow) } : {}) });
  if (!off.has('food')) lines.push({ key: 'ground', eur: round2(food * n * p), est: costRow.foodLevel !== 'city' });
  const car = (costRow.lines || []).find((l) => l.key === 'car' && l.status === 'included' && l.eur != null);
  if (car) lines.push({ key: 'car', eur: round2(car.eur * n * p), est: true });
  else if (hire > 0 && lines.some((l) => l.key === 'flight')) lines.push({ key: 'car', eur: round2(hire), est: true });
  // T714: local transport once the place has a fare (B11).
  const local = (costRow.lines || []).find((l) => l.key === 'transport' && l.status === 'included' && l.eur != null);
  if (local) lines.push({ key: 'transport', eur: round2(local.eur * n * p), est: local.quality !== 'measured' });
  const acts = (activities || []).filter((a) => Number.isFinite(a?.eur) && a.eur > 0);
  if (acts.length) lines.push({ key: 'activities', eur: round2(acts.reduce((s2, a) => s2 + a.eur, 0) * p), est: false });
  // K1 round 4: the style's own extras, the traveller's figures (never est),
  // as the day row holds them (priceDay extraLines).
  let extraDay = 0;
  for (const key of ['souvenirs', 'margin']) {
    const x = (costRow.lines || []).find((l) => l.key === key && l.status === 'included' && l.eur != null);
    if (!x) continue;
    extraDay += x.eur;
    lines.push({ key, eur: round2(x.eur * n * p), est: false });
  }

  const total = round2(lines.reduce((s, l) => s + l.eur, 0));
  return {
    lines,
    total,
    each: p > 1 ? round2(total / p) : null,
    est: lines.some((l) => l.est),
    // E1 (A-17): no flight, typed way or Viantra's line is in this total, so it does not include getting there; the receipt says so.
    noWay: !lines.some((l) => l.key === 'flight' || l.key === 'way'),
    dayEur: (off.has('bed') ? 0 : stay) + (off.has('food') ? 0 : food) + (car ? car.eur : 0) + (local ? local.eur : 0) + extraDay,
    nights: n,
    people: p,
  };
}

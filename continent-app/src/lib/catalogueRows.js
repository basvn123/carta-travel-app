/*
 * The catalogue as the app's lists and Ask read it: one row per place, the
 * other airports of a city folded into its row, no price.
 *
 *   catalogueRows(destinations, dupHeroes) -> [row]   destinations is the wire's { id: record }
 *   dedupeGateways(rows) -> [row]
 *
 * One function on purpose (ROADMAP E1): the evals once read the records of the
 * file, with fields and airports the app does not have, so a sight in Paris
 * was right in every test and wrong on the screen.
 *
 * Pure: no React, no fetch.
 */
import { isGateway } from './rating.js';

// City name without the airport parenthetical: "Rome (Fiumicino)" -> "Rome".
function baseCity(name) {
  return (name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
}

/** Multi-airport cities (Rome, Paris, London) are one card. Since T755 the
 *  pipeline decides which row is the city: the other airports carry
 *  `gateway_of` (the city row's id) and no rating, so they drop out here and
 *  the city row is relabelled to the plain city ("Rome (Fiumicino)" ->
 *  "Rome"). Flight search keeps its own cheapest-gateway choice. */
export function dedupeGateways(rows) {
  const out = [];
  for (const p of rows) {
    if (isGateway(p)) continue;
    out.push(p.tier === 'airport' ? { ...p, city: baseCity(p.city) } : p);
  }
  return out;
}

export function catalogueRows(destinations, dupHeroes = new Set()) {
  const rows = [];
  for (const [destId, d] of Object.entries(destinations || {})) {
    if (d.lat == null || d.lon == null) continue;
    rows.push({
      id: destId,
      tier: d.tier,
      gateway_of: d.gateway_of || null,
      city: d.city,
      country: d.country,
      iso2: d.iso2,
      lat: d.lat,
      lon: d.lon,
      categories: d.categories || [],
      beauty: d.beauty || null,
      rating: d.rating || null,
      place: d.place || null,
      bathing_water: d.bathing_water || null,
      crowding: d.crowding || null,
      local_transport: d.local_transport || null,
      country_rank: d.country_rank ?? null,
      country_n: d.country_n ?? null,
      country_badge: d.country_badge ?? null,
      image: dupHeroes.has(destId) ? null : (d.image?.url || null),
      // H12 (T1105): the whole record, so the card can ask for our own copy.
      photo: dupHeroes.has(destId) ? null : (d.image || null),
      climate: d.climate || null,
      // T765: the place taste profile the "For you" sort and the match read.
      taste: d.taste || null,
      cost: null,
      // The card's one line is composed from these, not shipped ready-made:
      // most of the catalogue's blurbs are category counts (placeStory.js).
      // Both are passed by reference, so the grid copies no strings.
      blurb: d.blurb || null,
      activities: d.activities || null,
      // The middle of the town, not its airport: "near Rome" is not near Fiumicino.
      city_lat: d.city_lat ?? null,
      city_lon: d.city_lon ?? null,
      // What Ask reads a name in and weighs it by (lib/ask/scope.js, nearName.js).
      geonames: d.geonames || null,
      guide: d.guide || null,
      transfer: d.transfer || null,
      nature: d.nature || null,
    });
  }
  return dedupeGateways(rows);
}

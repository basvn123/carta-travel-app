import { useMemo } from 'react';
import { matchesAnyKind } from '../lib/trip_kinds.js';
import { byRating, isFullRatingRange, isGateway } from '../lib/rating.js';
import { sortForYou } from '../lib/match.js';
import { isEmptyTaste } from '../lib/taste.js';
import { isBigPlace } from '../lib/placeSize.js';
import { priceDays, DEFAULT_PRICE_REQUEST } from '../lib/price/index.js';
import { duplicateHeroes } from '../lib/heroImage.js';

// Accent- and case-insensitive text key, so "malaga" matches "Málaga".
function normalize(s) {
  return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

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

/**
 * One destination as Explore's row, without its price. The match reads the row
 * as if it were the whole record (lib/placeFit.js), so a field it reads that is
 * missing here gives the card another percent than the place page (judgement A1;
 * tests/placeFit.test.mjs). `sharedPhoto` drops a photograph another place keeps.
 */
export function exploreRow(id, d, sharedPhoto = false) {
  return {
    id,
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
    image: sharedPhoto ? null : (d.image?.url || null),
    // H12 (T1105): the whole record, so the card can ask for our own copy.
    photo: sharedPhoto ? null : (d.image || null),
    climate: d.climate || null,
    // E5: a month filter for a family scores the year again, and a shut month never passes.
    season: d.season || null,
    // T765: the place taste profile the "For you" sort and the match read.
    taste: d.taste || null,
    // E6: a tight budget weighs what a meal costs there.
    costs: d.costs || null,
    cost: null,
    // The card's one line is composed from these, not shipped ready-made:
    // most of the catalogue's blurbs are category counts (placeStory.js).
    // Both are passed by reference, so the grid copies no strings.
    blurb: d.blurb || null,
    activities: d.activities || null,
  };
}

/**
 * The Explore page's catalogue: every destination projected once (no pricing,
 * the page's whole point is that it works without a fare), the euro-a-day
 * cost row attached, then narrowed by search, country, trip kind, rating
 * band, the highlight toggles, place size and travel time, and sorted.
 *
 * Sort keys: 'beauty' (rating, the default), 'cost' (cheapest day first),
 * 'name', 'country'. The retired 'price', 'stay' and 'food' keys all land
 * somewhere sensible rather than crashing a restored URL or a synced account:
 * 'price' on 'beauty', 'stay' and 'food' on 'cost', which is the question
 * both of them were really asking.
 */
export function useExploreCatalog({
  data, locationQuery, countryFilter, countryNot = false, tripKinds,
  ratingRange, gemOnly, unescoOnly, topBeachOnly, bigOnly, topPick,
  reachHours, reachMinutes, sortKey, showFavOnly, favorites,
  indices: providedIndices,
  searchHits = null,
  // T765: the traveller's taste, the month the list speaks about, and the
  // Strong match toggle (70% and up, a filter the traveller sets; fit alone
  // never hides a place).
  taste = null, month = null,
  // G-13: "avoid heat" counts in the order as it does on the card.
  avoidHeat = false,
}) {
  const hasTaste = !!taste && !isEmptyTaste(taste);
  const rLo = ratingRange?.[0] ?? 0;
  const rHi = ratingRange?.[1] ?? 10;
  const ratingActive = !isFullRatingRange(ratingRange);
  const reachActive = Number.isFinite(reachHours) && reachHours > 0 && reachMinutes instanceof Map;
  const reachCutoffMin = reachActive ? reachHours * 60 : Infinity;

  const indices = useMemo(
    // T663: without the app's map, the default request (B5), through the engine.
    () => providedIndices || (data ? priceDays(data.destinations, DEFAULT_PRICE_REQUEST) : new Map()),
    [providedIndices, data],
  );

  // One photograph cannot stand for two places. Where the wire hands the same
  // Commons file to several destinations, only the best-known of them keeps
  // it and the rest fall back to the typographic placeholder.
  const dupHeroes = useMemo(
    () => (data ? duplicateHeroes(data.destinations) : new Set()),
    [data],
  );

  // G12, D10 (lane 1, explore-top-2 profile): the price-free part of each
  // row is built once per catalogue; a re-price only attaches the new cost
  // row, which cost a full rebuild of about 3,000 rows before.
  const bases = useMemo(() => {
    if (!data) return [];
    const rows = [];
    for (const [destId, d] of Object.entries(data.destinations)) {
      if (d.lat == null || d.lon == null) continue;
      rows.push(exploreRow(destId, d, dupHeroes.has(destId)));
    }
    return dedupeGateways(rows);
  }, [data, dupHeroes]);
  const all = useMemo(() => bases.map((b) => ({ ...b, cost: indices.get(b.id) || {} })), [bases, indices]);

  const availableCountries = useMemo(() => {
    const map = new Map();
    for (const p of all) {
      if (!map.has(p.iso2)) map.set(p.iso2, p.country);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [all]);

  const q = useMemo(() => normalize(locationQuery), [locationQuery]);
  const favDep = showFavOnly ? favorites : null;

  const filtered = useMemo(() => {
    return all.filter((p) => {
      if (q) {
        // B2: the fold-and-alias index widens the plain substring - an
        // exonym, a folded diacritic, a member village or a region box all
        // count as a hit. Additive only: everything the substring found
        // before, it still finds.
        // G12: a label picked from the search panel (lib/search/picked.js)
        // means exactly its places, so "Porto" the place is not widened to
        // Portofino and Porto Ercole by the substring.
        const plain = !searchHits?.picked
          && (normalize(p.city).includes(q) || normalize(p.country).includes(q));
        const viaIndex = searchHits?.ids?.has(p.id) || false;
        const viaRegion = searchHits?.bbox
          ? ((p.city_lat ?? p.lat) >= searchHits.bbox[1]
            && (p.city_lat ?? p.lat) <= searchHits.bbox[3]
            && (p.city_lon ?? p.lon) >= searchHits.bbox[0]
            && (p.city_lon ?? p.lon) <= searchHits.bbox[2])
          : false;
        if (!plain && !viaIndex && !viaRegion) return false;
      }
      // T581: the list holds the countries kept, or with countryNot the ones left out.
      if (countryFilter.length && countryFilter.includes(p.iso2) === countryNot) return false;
      if (tripKinds.length > 0 && !matchesAnyKind(p.categories, tripKinds)) return false;
      if (ratingActive) {
        const s = p.rating?.score;
        if (s == null || s < rLo || s > rHi) return false;
      }
      if (gemOnly && !p.rating?.hidden_gem) return false;
      if (unescoOnly && !p.beauty?.unesco) return false;
      if (topBeachOnly && !p.beauty?.top_beach) return false;
      if (bigOnly && !isBigPlace(p)) return false;
      if (showFavOnly && favDep && !favDep.has(p.id)) return false;
      if (reachActive) {
        const m = reachMinutes.get(p.id);
        if (m == null || m > reachCutoffMin) return false;
      }
      return true;
    });
    // favorites only re-filters while the shortlist view is on (favDep).
  }, [all, q, searchHits, countryFilter, countryNot, tripKinds, ratingActive, rLo, rHi, gemOnly,
    unescoOnly, topBeachOnly, bigOnly, showFavOnly, favDep,
    reachActive, reachCutoffMin, reachMinutes]);

  const rows = useMemo(() => {
    const raw = sortKey || 'beauty';
    const key = raw === 'price' ? 'beauty' : (raw === 'stay' || raw === 'food') ? 'cost' : raw;
    // "Top rated N" trims BEFORE the sort, so the shortcut picks the set and
    // the sort chips still decide the order of what is left.
    const base = topPick?.n
      ? [...filtered].sort(byRating).slice(0, topPick.n)
      : [...filtered];
    if (key === 'name') base.sort((a, b) => a.city.localeCompare(b.city));
    else if (key === 'country') base.sort((a, b) => a.country.localeCompare(b.country) || byRating(a, b));
    else if (key === 'cost') {
      // Cheapest day first. A destination with no figure sorts last rather
      // than sorting as free, which is exactly the mistake the old
      // percentile index made with a harvested zero.
      const dayOf = (p) => (p.cost?.dayEur ?? Infinity);
      base.sort((a, b) => dayOf(a) - dayOf(b) || byRating(a, b));
    }
    // T765: "For you" (lib/match.js), Q + lambda (F - 0.5); with no taste it
    // is the rating order, so nothing changes for a traveller who set none.
    else if (key === 'foryou' && hasTaste) return sortForYou(base, taste, month, { avoidHeat });
    else base.sort(byRating); // E-6: ties by fame, then id
    return base;
  }, [filtered, sortKey, topPick, hasTaste, taste, month, avoidHeat]);

  return { all, rows, availableCountries, indices };
}

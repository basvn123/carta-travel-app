import { useEffect, useMemo, useRef, useState } from 'react';
import { priceDays, priceRequest, atDates } from '../lib/price/index.js';
import { quoteComposed } from '../lib/price/compose.js';
import { useStaysVersion } from '../lib/staysData.js';
import { groundReturn, homePoint, partyOf } from '../lib/travelWay.js';
import { matchesAnyKind } from '../lib/trip_kinds.js';
import { isFullRatingRange } from '../lib/rating.js';
import { isBigPlace } from '../lib/placeSize.js';
import { placeLinkingOn } from '../lib/linking/flag.js';
import { isOn } from '../lib/flags.js';
import { orderByTotal } from '../lib/price/gaps.js';

// E1: the rows a price range is drawn from: those with their fare, unless that leaves none (no flights loaded).
function boundsRows(rows) {
  if (!isOn('E1')) return rows;
  const priced = rows.filter((r) => !r.noFare);
  return priced.length ? priced : rows;
}

// Accent- and case-insensitive text key, so "malaga" matches "Málaga".
// The inputs of a hook that has never been enabled: nothing to price.
const NO_INPUTS = { data: null, departDate: null, returnDate: null, choices: null };

function normalize(s) {
  return (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Does a row answer the location box? The plain name and country substring,
 * widened (T1215, row T1153-h) by the place linker's hits when the place
 * linking flag is on, the same way Explore reads them (useExploreCatalog):
 * a linked id or a region box counts too. Additive only, and with no hits
 * (flag off, or still loading) it is the plain substring it always was.
 */
export function locationMatch(p, q, hits = null) {
  if (!q) return true;
  if (normalize(p.city).includes(q) || normalize(p.country).includes(q)) return true;
  if (!hits) return false;
  if (hits.ids?.has(p.id)) return true;
  const b = hits.bbox;
  return !!b && p.lat >= b[1] && p.lat <= b[3] && p.lon >= b[0] && p.lon <= b[2];
}

// City name without the airport parenthetical: "Rome (Fiumicino)" -> "Rome".
function baseCity(name) {
  return (name || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
}

// Some cities have several airport-tier entries (Rome Fiumicino/Ciampino, Paris
// CDG/Orly/Beauvais, London's four, ...). They're the same destination reached
// via different gateways, so collapse each group to its cheapest fare, keeping
// the same city in the ranked list several times over is just noise. Non-airport
// destinations are never merged (keyed by their unique id). The winning row is
// relabelled to the plain city ("Rome (Fiumicino)" -> "Rome") so the list reads
// cleanly; the detail panel still shows the specific airport (it reads by id).
function dedupeGateways(rows) {
  const winners = new Map();
  const order = [];
  for (const p of rows) {
    if (p.tier !== 'airport') {
      winners.set(p.id, p);
      order.push(p.id);
      continue;
    }
    const key = `${baseCity(p.city)}|${p.iso2}`;
    const seen = winners.get(key);
    if (!seen) {
      winners.set(key, { ...p, city: baseCity(p.city) });
      order.push(key);
    } else if (p.total < seen.total) {
      winners.set(key, { ...p, city: baseCity(p.city) });
    }
  }
  return order.map((k) => winners.get(k));
}

/** Prices every destination for the chosen dates/choices, then narrows that
 *  down through the location search, filter bar, and "top picks" shortcut.
 *  Centralizes the destination search/filter pipeline so App.jsx only wires
 *  filter state into it and renders the result.
 */
export function useDestinationSearch({
  data, departDate, returnDate, choices,
  locationQuery, countryFilter, countryNot = false, priceMode, tripKinds,
  ratingRange, gemOnly, unescoOnly, topBeachOnly, bigOnly, topPick,
  reachHours, reachMinutes,
  initialPriceRange,
  enabled = true,
}) {
  // G12, D10 (audit-perf.md cause 3): the fares are priced only while a
  // reader shows them. Disabled, the hook keeps the inputs of its last
  // enabled commit, so a settings change on Explore prices nothing here and
  // returning to the reader re-prices only if something changed meanwhile.
  const heldRef = useRef(null);
  const staysVersion = useStaysVersion();
  const live = { data, departDate, returnDate, choices, staysVersion };
  useEffect(() => { if (enabled) heldRef.current = live; });
  const priceIn = enabled ? live : (heldRef.current || NO_INPUTS);
  // Rating band as a stable [lo, hi] tuple, and whether it constrains anything.
  const rLo = ratingRange?.[0] ?? 0;
  const rHi = ratingRange?.[1] ?? 10;
  const ratingActive = !isFullRatingRange(ratingRange);
  // "Reachable within N hours": only bites when the origin actually has a
  // reach table (lib/reach.js resolves null otherwise), so a cutoff restored
  // from a shared URL degrades to "off" rather than hiding every destination.
  const reachActive = Number.isFinite(reachHours) && reachHours > 0 && reachMinutes instanceof Map;
  const reachCutoffMin = reachActive ? reachHours * 60 : Infinity;
  // Compute, in one pass, the priceable destinations (flight/drive + stay) and the
  // ones that can't be reached from home (no Ryanair route + not drivable). The
  // unreachable ones are still surfaced in the UI, just flagged, never silently
  // dropped.
  const { pricedAll, unreachableAll } = useMemo(() => {
    const { data, departDate, returnDate, choices } = priceIn;
    if (!data || !departDate || !returnDate || returnDate <= departDate) {
      return { pricedAll: [], unreachableAll: [] };
    }
    globalThis.performance?.mark?.('carta:trip-fares');
    const reach = [], unreach = [];
    // The home airport's swept flights (T518): the plane total includes the
    // return flight where the sweep has one near these dates.
    // T582: train and bus from the From point, for the party (lib/travelWay.js).
    const home = homePoint(choices, data);
    const party = partyOf(choices);
    const flightOpts = {
      flights: data.flights || null,
      ground: home ? (dest, mode) => groundReturn(dest, home, mode, party) : null,
    };
    // T702 (plan F6): every stay is the engine's day at these dates, priced
    // once for the catalogue, so a place costs here what it costs on Explore.
    const days = priceDays(data.destinations, atDates(priceRequest({ choices }), departDate, returnDate));
    for (const [destId, d] of Object.entries(data.destinations)) {
      if (d.lat == null || d.lon == null) continue;
      const row = {
        id: destId,
        // Airports use their own IATA; gems fly to their anchor airport.
        iata: d.iata || d.anchor_airport,
        tier: d.tier,
        city: d.city,
        country: d.country,
        iso2: d.iso2,
        lat: d.lat,
        lon: d.lon,
        categories: d.categories || [],
        beauty: d.beauty || null,
        // T755: a gateway airport (CIA for Rome) has no rating of its own; its
        // card shows the city's, so the cheapest gateway still reads as Rome.
        rating: d.rating || (d.gateway_of && data.destinations[d.gateway_of]?.rating) || null,
        // What size of place this is (place_layer.py). The Destinations tab
        // filters on it, so it has to survive the projection: without it every
        // size chip counts zero and the whole rail greys out.
        place: d.place || null,
        bathing_water: d.bathing_water || null,
        crowding: d.crowding || null,
        image: d.image?.url || null,     // hero thumbnail for the map hover card
      };
      const b = quoteComposed(d, departDate, returnDate, choices, data.destinations,
        { ...flightOpts, day: days.get(destId), tollFrom: data.meta?.home || null });
      if (b == null) {
        unreach.push({ ...row, total: null, pp: null, reachable: false });
      } else {
        const total = b.grand_total;
        const pp = choices.group_size > 0 ? total / choices.group_size : total;
        reach.push({
          ...row, total, pp, reachable: true,
          // Keep the mode the engine actually priced. In plane mode a destination
          // with no flight is silently priced as a drive, and without these flags
          // the map and list would label that car price as if you could fly to it.
          mode: b.transport_mode,          // 'plane' | 'car' | 'train' | 'bus' - what this price is
          planeOk: b.plane_reachable,      // is there a flight at all for these dates
          drivable: b.drivable,
          viaAirport: b.via_airport,       // set when flying into a nearby airport
          // The return flight in this total (T518), or null: in plane mode
          // without a flight near the dates the total leaves it out, and the
          // card's title says so.
          flight: b.transport_mode === 'plane' ? b.flight : null,
          // E1 (B-4): the plane total that leaves the fare out; sorted last, out of the price bounds and filter.
          noFare: b.no_fare,
        });
      }
    }
    // E1: complete totals first, cheapest first; a total without its fare after them, never the cheapest.
    const dedupedReach = orderByTotal(dedupeGateways(reach), (r) => r.total);
    // Unreachable cities (e.g. London's four airports with no Ryanair route from
    // home) collapse the same way, they have no price, so the first gateway wins.
    const dedupedUnreach = dedupeGateways(unreach);
    dedupedUnreach.sort((a, b) => a.city.localeCompare(b.city));
    return { pricedAll: dedupedReach, unreachableAll: dedupedUnreach };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the five inputs, which priceIn holds still while disabled
  }, [priceIn.data, priceIn.departDate, priceIn.returnDate, priceIn.choices, priceIn.staysVersion]);

  // Every place with a position is priced or listed as unreachable, so the
  // countries come straight from the catalogue: no pricing needed, and the
  // list keeps its identity across re-prices (it rides on the settings context).
  const availableCountries = useMemo(() => {
    const map = new Map();
    for (const d of Object.values(data?.destinations || {})) {
      if (d.lat == null || d.lon == null || !d.iso2) continue;
      if (!map.has(d.iso2)) map.set(d.iso2, d.country);
    }
    return [...map.entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  }, [data]);

  const priceBounds = useMemo(() => {
    if (pricedAll.length === 0) return null;
    // Single pass, not Math.min(...vals): spreading tens of thousands of values
    // as call arguments can overflow the argument limit and throw a RangeError.
    let mn = Infinity, mx = -Infinity;
    for (const p of boundsRows(pricedAll)) {
      const v = priceMode === 'pp' ? p.pp : p.total;
      if (v < mn) mn = v;
      if (v > mx) mx = v;
    }
    return [Math.floor(mn), Math.ceil(mx)];
  }, [pricedAll, priceMode]);

  // How the priced set is distributed across the bounds, as counts per bin.
  // The price slider draws this behind its rail, so dragging a handle shows
  // where the destinations actually sit instead of asking for a number blind.
  // One pass over the same array priceBounds already walks, memoised on the
  // same inputs, so it costs nothing extra per keystroke at 24.8k rows.
  const PRICE_BINS = 44;
  const priceHistogram = useMemo(() => {
    if (!priceBounds || pricedAll.length === 0) return null;
    const [lo, hi] = priceBounds;
    const span = hi - lo;
    if (!(span > 0)) return null;
    const bins = new Array(PRICE_BINS).fill(0);
    for (const p of boundsRows(pricedAll)) {
      const v = priceMode === 'pp' ? p.pp : p.total;
      let i = Math.floor(((v - lo) / span) * PRICE_BINS);
      if (i < 0) i = 0;
      if (i >= PRICE_BINS) i = PRICE_BINS - 1;
      bins[i] += 1;
    }
    return bins;
  }, [pricedAll, priceBounds, priceMode]);

  const [priceRange, setPriceRange] = useState(null);

  // On the first time bounds are known, honor a shared price range; afterwards
  // (e.g. when the price mode flips) snap back to the full bounds.
  const initRangeApplied = useRef(false);
  // The shared range is a seed: only its value at mount is ever honoured.
  const initialRangeRef = useRef(initialPriceRange);
  useEffect(() => {
    const seed = initialRangeRef.current;
    if (!priceBounds) return;
    if (!initRangeApplied.current && seed) {
      initRangeApplied.current = true;
      // Clamp the restored range to the CURRENT bounds. A price range persisted
      // in the URL/localStorage is a snapshot of some earlier session's prices;
      // a fares/data refresh (or a group-size/mode change baked into the link)
      // shifts every total, and a stored range that now sits entirely outside
      // the new bounds silently filters out every destination, leaving the map
      // and list empty with no visible filter to explain it, and it never
      // recovers because this init runs once. So: keep the overlap when the
      // ranges still intersect, otherwise fall back to the full bounds (show
      // everything) rather than latch a window that matches nothing.
      const [lo, hi] = seed;
      const [bLo, bHi] = priceBounds;
      const overlaps = Number.isFinite(lo) && Number.isFinite(hi) && lo <= bHi && hi >= bLo;
      setPriceRange(overlaps
        ? [Math.max(bLo, Math.min(lo, bHi)), Math.min(bHi, Math.max(hi, bLo))]
        : priceBounds);
    } else {
      setPriceRange(priceBounds);
    }
  }, [priceBounds]);

  const q = useMemo(() => normalize(locationQuery), [locationQuery]);

  // T1215 (row T1153-h): behind the place linking flag (lib/linking/flag.js),
  // the shared linker widens the substring, as on Explore. The linker, the
  // search index and the Ask lexicon load on demand, so with the flag off the
  // main bundle and the matching are what they were.
  const linkOn = useMemo(() => placeLinkingOn(), []);
  const linkCountry = !countryNot && countryFilter.length === 1 ? countryFilter[0] : null;
  const linkDest = linkOn ? data?.destinations || null : null;
  const [linkHits, setLinkHits] = useState(null);
  useEffect(() => {
    let live = true;
    if (!linkOn || !locationQuery || locationQuery.length < 3) { setLinkHits(null); return undefined; }
    Promise.all([
      import('../lib/searchIndex.js').then((m) => m.loadSearchIndex().then((ix) => [m, ix])),
      import('../lib/ask/data.js').then((m) => m.loadAskLexicon()).catch(() => null),
      import('../lib/linking/search.js'),
    ]).then(([[ixMod, ix], lex, linking]) => {
      if (!live) return;
      setLinkHits(ix ? linking.linkSearchHits(linking.linkerFor(ix, linkDest, lex), ix, locationQuery, { country: linkCountry }) : ixMod.querySearchIndex(ix, locationQuery));
    }).catch(() => { if (live) setLinkHits(null); });
    return () => { live = false; };
  }, [linkOn, locationQuery, linkDest, linkCountry]);

  const filtered = useMemo(() => {
    return pricedAll.filter((p) => {
      if (!locationMatch(p, q, linkHits)) return false;
      if (countryFilter.length && countryFilter.includes(p.iso2) === countryNot) return false;
      if (priceRange) {
        const v = priceMode === 'pp' ? p.pp : p.total;
        // E1: a total without its fare has no price to filter on; it stays while the slider is at its full width.
        const narrowed = priceBounds && (priceRange[0] > priceBounds[0] || priceRange[1] < priceBounds[1]);
        if (p.noFare && isOn('E1')) { if (narrowed) return false; } else if (v < priceRange[0] || v > priceRange[1]) return false;
      }
      if (tripKinds.length > 0) {
        if (!matchesAnyKind(p.categories, tripKinds)) return false;
      }
      if (ratingActive) {
        const s = p.rating?.score;
        if (s == null || s < rLo || s > rHi) return false;
      }
      if (gemOnly && !p.rating?.hidden_gem) return false;
      if (unescoOnly && !p.beauty?.unesco) return false;
      if (topBeachOnly && !p.beauty?.top_beach) return false;
      if (bigOnly && !isBigPlace(p)) return false;
      if (reachActive) {
        // Loader already Number.isFinite-guarded the table; a destination with
        // no entry is simply not known reachable, so the cutoff hides it.
        const m = reachMinutes.get(p.id);
        if (m == null || m > reachCutoffMin) return false;
      }
      return true;
    });
  }, [pricedAll, q, linkHits, countryFilter, countryNot, priceRange, priceBounds, priceMode, tripKinds, ratingActive, rLo, rHi, gemOnly, unescoOnly, topBeachOnly, bigOnly, reachActive, reachCutoffMin, reachMinutes]);

  // "Top picks" trims the filtered set to the N best by price or beauty. Applied
  // here (not just in the list) so the map and stats reflect the shortlist too.
  const priced = useMemo(() => {
    if (!topPick) return filtered;
    const score = topPick.by === 'beauty'
      ? (p) => -(p.rating?.score ?? p.beauty?.score ?? 0)    // best rated first
      : (p) => (priceMode === 'pp' ? p.pp : p.total);        // cheapest first
    return [...filtered].sort((a, b) => score(a) - score(b)).slice(0, topPick.n);
  }, [filtered, topPick, priceMode]);

  // Unreachable destinations to still surface (same country / trip-kind filters,
  // but no price filter, they have no price).
  const unreachable = useMemo(() => {
    return unreachableAll.filter((p) => {
      if (!locationMatch(p, q, linkHits)) return false;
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
      // Same travel-time cutoff as the priced set: these rows have no price,
      // but "under N hours" is still a fact the reach table answers.
      if (reachActive) {
        const m = reachMinutes.get(p.id);
        if (m == null || m > reachCutoffMin) return false;
      }
      return true;
    });
  }, [unreachableAll, q, linkHits, countryFilter, countryNot, tripKinds, ratingActive, rLo, rHi, gemOnly, unescoOnly, topBeachOnly, bigOnly, reachActive, reachCutoffMin, reachMinutes]);

  const dealThreshold = useMemo(() => {
    if (priced.length === 0) return null;
    const idx = Math.floor(priced.length * 0.25);
    const sorted = [...priced].sort((a, b) => a.total - b.total);
    return sorted[idx]?.total ?? null;
  }, [priced]);

  const stats = useMemo(() => {
    if (priced.length === 0) return { priced: 0, min: null };
    // Single pass, same RangeError/garbage reasoning as priceBounds above.
    let minVal = Infinity;
    for (const p of priced) {
      const v = priceMode === 'pp' ? p.pp : p.total;
      if (v < minVal) minVal = v;
    }
    return { priced: priced.length, total: pricedAll.length, min: Math.round(minVal) };
  }, [priced, pricedAll, priceMode]);

  return {
    pricedAll, unreachableAll, availableCountries, priceBounds, priceHistogram,
    priceRange, setPriceRange,
    filtered, priced, unreachable, dealThreshold, stats,
  };
}

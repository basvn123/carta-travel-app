/*
 * The Explore filters' model (G12, Explore top round 2, decision.md section
 * 2): what each option reads, how options combine, the shortcuts and the one
 * label a filter wears everywhere. Pure, so the node tests hold the rules
 * without rendering the tab.
 *
 * The pane itself is kindDefs.js and kindFilters.js (K1, the final round);
 * here is what a pick reads, the orders and the shortcuts:
 *
 *   By the sea         the `coast` category outside a landlocked country
 *   By a lake          the `lake` category, or a `coast` tag in a landlocked
 *                      country (Balaton's shore is tagged coast)
 *   Hiking bases,      the guided search's vibe scores (the same threshold a
 *   Old towns          typed "hiking" uses): proxies, named as what they are
 *   Cities, Towns,     place.class (metro and city are Cities)
 *   Villages
 *   Islands, Mountains the category tags, or the guided vibe
 *
 * Why not the guided `nb.beach` distance for "By the sea": the beach layer
 * holds lake beaches too (Switzerland has nine places within 10 km of one),
 * so it cannot claim the sea.
 */
import { vibeScore, VIBE_MIN } from '../../lib/guidedSearch.js';

// A coast tag in these countries is a lake shore.
const LANDLOCKED = new Set(['AD', 'AT', 'BY', 'CH', 'CZ', 'HU', 'LI', 'LU', 'MD', 'MK', 'RS', 'SK', 'SM', 'VA', 'XK']);
const hasCat = (p, cats) => (p.categories || []).some((c) => cats.includes(c));
const vibeOk = (p, guided, vibe) => vibeScore(guided, p.id, vibe) >= VIBE_MIN;
// A castle on its own (Neuschwanstein, Burg Eltz, Egeskov) scores high on the
// guided old-town vibe but is not an old town (flow-filters m3): a castle or
// fortress with no town, village, city or historic tag of its own is left
// out of Old towns (14 of the 634 old-town places in the 2026-11 data).
const TOWN_CATS = ['town', 'village', 'city', 'historic', 'oldtown'];
export const castleOnly = (p) => hasCat(p, ['castle', 'fortress']) && !hasCat(p, TOWN_CATS);

/** What a kind of place is read from. The filter pane's lists (kindDefs.js),
 *  the shortcuts and the map's rows ask the same tests. */
export const PICKS = Object.freeze({
  sea: { labelKey: 'filters.sea', rank: 'beach',
    test: (p) => hasCat(p, ['coast']) && !LANDLOCKED.has(p.iso2) },
  lake: { labelKey: 'filters.lake', rank: 'lake',
    test: (p) => hasCat(p, ['lake', 'lakes']) || (hasCat(p, ['coast']) && LANDLOCKED.has(p.iso2)) },
  hiking: { labelKey: 'filters.hiking', rank: 'hiking',
    test: (p, guided) => vibeOk(p, guided, 'hiking') },
  oldtown: { labelKey: 'filters.oldtown', rank: 'oldtown',
    test: (p, guided) => vibeOk(p, guided, 'oldtown') && !castleOnly(p) },
  city: { labelKey: 'filters.city',
    test: (p) => p.place?.class === 'metro' || p.place?.class === 'city' },
  town: { labelKey: 'filters.town', test: (p) => p.place?.class === 'town' },
  village: { labelKey: 'filters.village', test: (p) => p.place?.class === 'village' },
  island: { labelKey: 'filters.island', rank: 'island',
    test: (p, guided) => hasCat(p, ['island', 'islands']) || vibeOk(p, guided, 'island') },
  mountains: { labelKey: 'filters.mountains', rank: 'mountain',
    test: (p, guided) => hasCat(p, ['mountains', 'alps']) || vibeOk(p, guided, 'mountain') },
});

/** Known ids only, in a stable order, without repeats (a URL may carry
 *  anything, including an old link's trip kinds under the same key). */
export function parsePicks(list) {
  const want = new Set((list || []).filter((id) => Object.hasOwn(PICKS, id)));
  return Object.keys(PICKS).filter((id) => want.has(id));
}
/** The vibe that orders a list under "Best match" while picks are on and no
 *  typed question does: the first pick that has a vibe to rank by. */
export function rankVibe(picks) {
  for (const id of Object.keys(PICKS)) {
    if (picks?.includes(id) && PICKS[id].rank) return PICKS[id].rank;
  }
  return null;
}

/** The sort choices of the places list (decision.md). G12
 *  map view round 2 adds price high to low, distance from the From place
 *  and hidden gems first; A to Z stays last, after a rule (`rule`). The
 *  distance choice shows only while a From place is known (`needsHome`). */
export const SORT_OPTIONS = Object.freeze([
  { key: 'beauty', labelKey: 'filters.sortMatch' },
  { key: 'rating', labelKey: 'filters.sortScore' },
  { key: 'cost', labelKey: 'filters.sortPriceUp' },
  { key: 'costDesc', labelKey: 'filters.sortPriceDown' },
  { key: 'distance', labelKey: 'filters.sortDistance', needsHome: true },
  { key: 'gemsFirst', labelKey: 'filters.sortGems' },
  { key: 'name', labelKey: 'filters.sortAz', rule: true },
]);

const scoreOf = (p) => (p?.rating?.score ?? p?.beauty?.score ?? -Infinity);
const dayOf = (p) => (Number.isFinite(p?.cost?.dayEur) ? p.cost.dayEur : null);
const latOf = (p) => p?.city_lat ?? p?.lat;
const lonOf = (p) => p?.city_lon ?? p?.lon;

/** Great-circle km between two points (the same formula as lib/nearby.js). */
function km(a, b) {
  const R = 6371;
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The orders the catalogue's own sort does not know (G12 map view round 2),
 * applied to a list already in Best match order, so ties keep that order:
 *   costDesc   the dearest day first; a place with no figure last
 *   distance   nearest to `home` ({ lat, lon }) first; no position last;
 *              without a home the list is returned as it is
 *   gemsFirst  the hidden gems first, each part in the order it came
 * Any other key returns the list unchanged. Returns a new array.
 */
export function sortExtra(rows, key, { home = null } = {}) {
  const list = [...(rows || [])];
  const keyed = list.map((p, i) => ({ p, i }));
  const by = (fn) => keyed.sort((a, b) => fn(a.p, b.p) || (a.i - b.i)).map((k) => k.p);
  if (key === 'costDesc') {
    return by((a, b) => {
      const x = dayOf(a); const y = dayOf(b);
      if (x == null || y == null) return (x == null) - (y == null);
      return (y - x) || (scoreOf(b) - scoreOf(a));
    });
  }
  if (key === 'distance') {
    if (!home || !Number.isFinite(home.lat) || !Number.isFinite(home.lon)) return list;
    const d = new Map(list.map((p) => {
      const at = { lat: latOf(p), lon: lonOf(p) };
      return [p, Number.isFinite(at.lat) && Number.isFinite(at.lon) ? km(home, at) : Infinity];
    }));
    return by((a, b) => d.get(a) - d.get(b));
  }
  if (key === 'gemsFirst') return by((a, b) => (!!b.rating?.hidden_gem) - (!!a.rating?.hidden_gem));
  return list;
}

/** The keys sortExtra orders (the catalogue sorts them as Best match first). */
export const EXTRA_SORTS = Object.freeze(['costDesc', 'distance', 'gemsFirst']);

/** "For you" (T765, lib/match.js: the rating moved by the active style's
 *  explore half) leads the choices once the traveller has a taste. Best
 *  match does not read the taste while config/rating.json
 *  match.for_you_default is off, so without this the order was lost in
 *  round 2 of G12. */
export const FOR_YOU_SORT = Object.freeze({ key: 'foryou', labelKey: 'fit.sort' });
/** The choices for this traveller: For you first with a taste; Distance
 *  only with a From place (`home`, { name }), its label naming the place
 *  (`args`). */
export const sortOptionsFor = (hasTaste, home = null) => {
  const own = SORT_OPTIONS
    .filter((o) => !o.needsHome || (home && home.name))
    .map((o) => (o.needsHome ? { ...o, args: { place: home.name } } : o));
  return hasTaste ? [FOR_YOU_SORT, ...own] : own;
};
/** The sort as one of the choices: an older link's sort shows as Best match. */
export const sortShown = (key, hasTaste = false, home = null) => (sortOptionsFor(hasTaste, home).some((o) => o.key === key) ? key : 'beauty');

/**
 * The shortcuts (the search panel's Browse list and the rails' See all):
 * each sets exactly one filter in place, and the chip it leaves wears the
 * same words (labelForApplied), so "Hiking bases" never comes back as
 * "Hiking base".
 */
export const SHORTCUTS = Object.freeze([
  { id: 'top', labelKey: 'filters.topRated' },
  { id: 'hiking', labelKey: 'filters.hiking' },
  { id: 'oldtown', labelKey: 'filters.oldtown' },
  { id: 'sea', labelKey: 'filters.sea' },
  { id: 'island', labelKey: 'filters.island' },
  { id: 'lake', labelKey: 'filters.lake' },
  { id: 'gems', labelKey: 'filters.gems' },
]);

/** Top rated is the Excellent band and nothing else. */
const isTop = (verdicts) => Array.isArray(verdicts) && verdicts.length === 1 && verdicts[0] === 'excellent';

/** Whether a shortcut's filter is on, from { xf, gemOnly }. */
export function shortcutOn(id, { xf, gemOnly }) {
  if (id === 'top') return isTop(xf?.verdicts);
  if (id === 'gems') return !!gemOnly;
  return !!xf?.picks?.includes(id);
}

/**
 * The state change a shortcut makes, as { xf, gemOnly } patches (either may
 * be absent). `on` false takes it off again.
 */
export function shortcutPatch(id, on, xf) {
  if (id === 'top') return { xf: { verdicts: on ? ['excellent'] : [] } };
  if (id === 'gems') return { gemOnly: !!on };
  if (!Object.hasOwn(PICKS, id)) return {};
  const rest = (xf?.picks || []).filter((x) => x !== id);
  return { xf: { picks: parsePicks(on ? [...rest, id] : rest) } };
}

/**
 * The one label an applied filter wears: a shortcut's words when the state
 * is that shortcut's, else null (the chip keeps its own label).
 */
export function labelForApplied(key, t, { verdicts } = {}) {
  if (key === 'rating' && isTop(verdicts)) return t('filters.topRated');
  if (key === 'gem') return t('filters.gems');
  if (key.startsWith('p:') && Object.hasOwn(PICKS, key.slice(2))) return t(PICKS[key.slice(2)].labelKey);
  return null;
}

/*
 * The rows of Explore's five outdoor kinds (K1, the final round): one hook
 * for walks, beaches, lakes, mountains and rides, where each had its own.
 *
 * A kind opens on its Europe file (each country's best, one request). A
 * country the filter names adds that country's whole file; a point the list
 * is measured from adds the files of the countries around it. A row nobody
 * scored ("listed") joins only when it is asked for, or when a country has
 * nothing else, and always stands after the scored ones.
 *
 * A file that does not load is an error with a retry, never an empty list:
 * "nothing here" is a claim about the catalogue.
 */
import React from 'react';
import { loadBeachIndex, loadBeaches, loadListedBeaches, loadTopBeaches } from '../../../lib/beaches.js';
import { countryName } from '../../../lib/countryName.js';
import { pointGeo } from '../../../lib/coverageEmpty.js';
import { isLocalNetworkRow, routeTitle } from '../../../lib/cycleStory.js';
import { loadCycling, loadCyclingIndex, loadTopCycling } from '../../../lib/cycling.js';
import { pointOfOutdoor } from '../../../lib/exploreLayers.js';
import { loadLakeIndex, loadLakes, loadListedLakes, loadTopLakes } from '../../../lib/lakes.js';
import { loadListedMountains, loadMountainIndex, loadMountains, loadTopMountains } from '../../../lib/mountains.js';
import { haversineKm } from '../../../lib/nearby.js';
import { loadListedTrails, loadTopTrails, loadTrails, loadTrailsIndex } from '../../../lib/trails.js';
import { browseQueryFrom } from '../../../lib/urlState.js';
import { applyFilters, emptyState, readAddress } from '../../filters/kindFilters.js';

export const OUTDOOR = Object.freeze(['trails', 'beaches', 'lakes', 'mountains', 'cycling']);
const NEAR_COUNTRIES = 2;   // around the point's own country
const NONE = [];

// A drawn city day is a trip, not a walk of this list.
const walks = (rows) => (rows || []).filter((tr) => tr.category !== 'citytrip');
const pair = (rated, listed) => (cc) => Promise.all([rated(cc), listed(cc)]).then(([a, b]) => ({ rated: a || NONE, listed: b || NONE }));
const byN = (c) => ({ cc: c.cc, n: c.n });
const LAYER = {
  trails: {
    index: loadTrailsIndex, top: () => loadTopTrails().then((rows) => ({ rated: walks(rows) })),
    country: (cc) => pair(loadTrails, loadListedTrails)(cc).then((f) => ({ rated: walks(f.rated), listed: walks(f.listed) })),
    entry: (c) => ({ cc: c.country, n: c.counts?.hike || 0 }),
  },
  beaches: { index: loadBeachIndex, top: () => loadTopBeaches().then((rated) => ({ rated })), country: pair(loadBeaches, loadListedBeaches), entry: byN },
  lakes: { index: loadLakeIndex, top: () => loadTopLakes().then((rated) => ({ rated })), country: pair(loadLakes, loadListedLakes), entry: byN },
  mountains: { index: loadMountainIndex, top: () => loadTopMountains().then((rated) => ({ rated })), country: pair(loadMountains, loadListedMountains), entry: byN },
  cycling: {
    index: loadCyclingIndex, top: () => loadTopCycling().then((f) => ({ rated: f?.routes, tours: f?.tours })),
    country: (cc) => loadCycling(cc).then((f) => ({ rated: f?.routes, listed: f?.listed, tours: f?.tours })),
    entry: (c) => ({ cc: c.country, n: c.n_routes || 0 }),
  },
};

/** What a kind's list remembers: its filter, its name search, its order and
 *  whether the rows without a score (and the short local rides) show. */
const blank = () => ({ f: emptyState(), q: '', sort: 'rating', listed: false, local: false });

/** The five kinds' states; the one the address opens on is read from it. */
export function useOutdoorState(first) {
  const [all, setAll] = React.useState(() => {
    if (!OUTDOOR.includes(first) || typeof window === 'undefined') return {};
    const search = window.location.search;
    return { [first]: { ...blank(), f: readAddress(first, search), q: browseQueryFrom(search) } };
  });
  const patch = React.useCallback((kind, delta) => setAll((cur) => {
    const was = cur[kind] || blank();
    return { ...cur, [kind]: { ...was, ...(typeof delta === 'function' ? delta(was) : delta) } };
  }), []);
  const fresh = React.useMemo(blank, []);
  return [React.useCallback((kind) => all[kind] || fresh, [all, fresh]), patch];
}

/** One kind's files: { index, top, files }, each null until it is in. */
function useLayer(kind, ccs) {
  const [store, setStore] = React.useState({});
  const [failed, setFailed] = React.useState('');
  const [tries, setTries] = React.useState(0);
  const base = store[kind] || null;
  const fail = React.useCallback((e) => {
    // Only a file that did not load is a failure; anything else is a bug.
    if (e?.name !== 'LayerFetchError') throw e;
    setFailed(kind);
  }, [kind]);
  const hasBase = !!base;
  React.useEffect(() => {
    if (hasBase) return undefined;
    let on = true;
    const layer = LAYER[kind];
    Promise.all([layer.index(), layer.top()]).then(([index, top]) => {
      if (on) setStore((s) => ({ ...s, [kind]: { index, countries: (index?.countries || []).map(layer.entry).filter((c) => c.cc && c.n), top, files: {} } }));
    }).catch((e) => { if (on) fail(e); });
    return () => { on = false; };
  }, [kind, hasBase, tries, fail]);
  // A country the kind has no index line for has no file to ask for; every
  // country with rows without a score only is in the index too.
  const known = React.useMemo(() => new Set((base?.index?.countries || []).map((c) => c.cc || c.country)), [base?.index]);
  const want = hasBase ? ccs.filter((cc) => known.has(cc) && !base.files[cc]).join() : '';
  React.useEffect(() => {
    if (!want) return undefined;
    let on = true;
    Promise.all(want.split(',').map((cc) => LAYER[kind].country(cc).then((f) => [cc, f || {}]))).then((got) => {
      if (on) setStore((s) => ({ ...s, [kind]: { ...s[kind], files: { ...s[kind].files, ...Object.fromEntries(got) } } }));
    }).catch((e) => { if (on) fail(e); });
    return () => { on = false; };
  }, [kind, want, tries, fail]);
  const retry = React.useCallback(() => { setFailed(''); setTries((n) => n + 1); }, []);
  const error = failed === kind && (!hasBase || !!want);
  return { layer: base, loading: !error && (!hasBase || !!want), error, retry };
}

const plain = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const nameOf = (kind, row, t) => (kind === 'cycling' ? routeTitle(row, t) : row.name || '');
const scoreOf = (r) => r.v5?.score ?? -1;
const lengthOf = { trails: (r) => r.distance_m, cycling: (r) => r.km };

/** A row's distance to a point in km, or Infinity. */
export function kmTo(kind, row, p) {
  const at = pointOfOutdoor(kind, row);
  return at && p ? haversineKm(p.lat, p.lon, at.lat, at.lon) : Infinity;
}

/**
 * @param {object} a
 * @param {string} a.kind
 * @param {object} a.state     what useOutdoorState holds for the kind
 * @param {object|null} a.near { name, lat, lon, cc } the list is measured from
 * @param {object[]} a.towns   the catalogue's towns, for the countries around it
 * @param {object|null} a.home the town the traveller leaves from
 * @param {number|null} a.month the traveller's own month, for a temperature
 */
export function useOutdoorRows({ kind, state, near, towns, home, month, t, lang }) {
  const { f, q, sort, listed, local } = state;
  const around = React.useMemo(() => {
    if (!near) return NONE;
    const own = near.cc ? [near.cc] : NONE;
    return [...own, ...(pointGeo(towns, near, near.cc || null, NEAR_COUNTRIES)?.near || NONE)];
  }, [near, towns]);
  const chosen = f.not ? NONE : f.cc;
  const ccs = React.useMemo(() => [...new Set([...chosen, ...around])], [chosen, around]);
  const { layer, loading, error, retry } = useLayer(kind, ccs);

  // The one country the list stands in, and whether it holds only rows
  // nobody scored: then those are the list.
  const one = chosen.length === 1 ? chosen[0] : '';
  const oneFile = one ? layer?.files[one] : null;
  const onlyListed = !!oneFile && !oneFile.rated?.length && !!oneFile.listed?.length;
  const base = React.useMemo(() => {
    if (!layer || loading) return null;
    const seen = new Set();
    const out = [];
    const add = (rows) => { for (const r of rows || NONE) if (!seen.has(r.id)) { seen.add(r.id); out.push(r); } };
    for (const cc of ccs) add(layer.files[cc]?.rated);
    add(layer.top?.rated);
    if (listed || onlyListed) for (const cc of ccs) add((layer.files[cc]?.listed || NONE).filter((r) => local || kind !== 'cycling' || !isLocalNetworkRow(r)));
    return out;
  }, [layer, loading, ccs, listed, onlyListed, local, kind]);

  const ctx = React.useMemo(() => ({ month, countries: layer?.countries || NONE }), [month, layer?.countries]);
  const rows = React.useMemo(() => {
    if (!base) return null;
    let out = applyFilters(base, kind, f, ctx);
    const words = plain(q).trim();
    if (words) out = out.filter((r) => plain(nameOf(kind, r, t)).includes(words) || plain(r.nameLocal).includes(words) || plain(r.ref || r.f?.ref) === words);
    out = [...out];
    const len = lengthOf[kind];
    if (sort === 'near' || sort === 'distance') {
      const p = sort === 'near' ? near : home;
      const km = new Map(out.map((r) => [r, kmTo(kind, r, p)]));
      out.sort((a, b) => km.get(a) - km.get(b));
    } else if (len && sort === 'short') out.sort((a, b) => (len(a) ?? Infinity) - (len(b) ?? Infinity));
    else if (len && sort === 'long') out.sort((a, b) => (len(b) ?? -1) - (len(a) ?? -1));
    else if (sort === 'name') {
      const by = new Intl.Collator(lang);
      out.sort((a, b) => by.compare(nameOf(kind, a, t), nameOf(kind, b, t)));
    } else out.sort((a, b) => scoreOf(b) - scoreOf(a));
    return out;
  }, [base, kind, f, ctx, q, sort, near, home, lang, t]);

  // How many rows without a score, and short local rides, a door can add.
  const more = React.useMemo(() => {
    const all = ccs.flatMap((cc) => layer?.files[cc]?.listed || NONE);
    const short = kind === 'cycling' ? all.filter(isLocalNetworkRow).length : 0;
    return { listed: onlyListed ? 0 : all.length - short, local: listed || onlyListed ? short : 0 };
  }, [layer, ccs, kind, listed, onlyListed]);
  const tours = (one ? oneFile?.tours : layer?.top?.tours) || NONE;
  return { index: layer?.index || null, base, rows, ctx, loading, error, retry, one, more, tours };
}

/** The country a typed name is, among those the kind has: its code, its whole
 *  name, or the one name that starts with it. An older link carries one. */
export function countryOfText(text, countries, lang) {
  const w = plain(text).trim();
  if (w.length < 2) return '';
  const names = countries.map((c) => [c.cc, plain(countryName(c.cc, '', lang)), plain(countryName(c.cc, '', 'en'))]);
  const whole = names.find(([cc, a, b]) => plain(cc) === w || a === w || b === w);
  if (whole || w.length < 4) return whole?.[0] || '';
  const starts = names.filter(([, a, b]) => a.startsWith(w) || b.startsWith(w));
  return starts.length === 1 ? starts[0][0] : '';
}

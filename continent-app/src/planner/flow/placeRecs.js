/**
 * placeRecs.js, the places Viantra knows, offered while a name is typed on
 * Tell (K1 Plan round 1). They came with Plan home's typed sheet (K1, reel
 * tabs v2, checkpoint C), which is gone: "Zeg het in een zin" is now the
 * flow's first question, and the recommendations moved with it so nothing
 * has to be spelled (every function stays).
 *
 *   usePlaceRecs(query, { data, lang })  -> up to three search items
 *   recQuery(text, parsedPlaces)         -> the words to search for, or ''
 *   toPick(item, places)                 -> the trip's place for a pick
 */
import { useEffect, useMemo, useState } from 'react';
import { loadSearchIndex } from '../../lib/searchIndex.js';
import { cartaPlaces, cartaRegionsFrom, loadAreas, loadTownsFor, resolveIds, suggest } from '../../lib/search/index.js';

const MAX_RECS = 3;
const REC_TYPES = ['place', 'town', 'region', 'country'];
/** A name is a word or two; a longer line is a sentence for the parser, not a search. */
const MAX_WORDS = 2;

/**
 * The words to look places up for: the line while it is a name being typed
 * (two letters to two words) and the parser has not named a place in it.
 */
export function recQuery(text, parsedPlaces = []) {
  const q = String(text || '').trim();
  if (q.length < 2 || (parsedPlaces || []).length) return '';
  return q.split(/\s+/).length <= MAX_WORDS ? q : '';
}

/** A recommendation as the trip's place: a town or a region stands for the
 *  catalogue place it resolves to (lib/search resolveIds), a country for itself. */
export function toPick(item, places) {
  if (!item) return null;
  if (item.type === 'country') return item.cc ? { kind: 'country', id: item.cc, iso2: item.cc, name: item.name } : null;
  const id = item.type === 'place' ? item.id : resolveIds(item, places)[0];
  if (!id) return null;
  const p = (places || []).find((x) => x.id === id);
  return { kind: 'place', id, iso2: p?.iso2 || item.cc || '', name: item.name };
}

/** The search's own index (SearchPanel wires the same), read once the step opens. */
export function usePlaceRecs(query, { data = null, lang = 'en' } = {}) {
  const places = useMemo(() => cartaPlaces(data), [data]);
  const [areas, setAreas] = useState(null);
  const [cartaRegions, setCartaRegions] = useState([]);
  const [towns, setTowns] = useState([]);
  useEffect(() => {
    let live = true;
    loadAreas().then((a) => { if (live) setAreas(a); }).catch(() => {});
    loadSearchIndex().then((ix) => { if (live) setCartaRegions(cartaRegionsFrom(ix)); }).catch(() => {});
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (query.length < 2) { setTowns([]); return undefined; }
    let live = true;
    loadTownsFor(query).then((rows) => { if (live) setTowns(rows || []); }).catch(() => {});
    return () => { live = false; };
  }, [query]);
  const items = useMemo(() => {
    if (query.length < 2) return [];
    // noTokens: "beach" stays a word for the parser, it is not lifted as a filter here.
    return suggest(query, { places, towns, areas, cartaRegions, lang, noTokens: true }).items
      .filter((it) => REC_TYPES.includes(it.type)).slice(0, MAX_RECS);
  }, [query, places, towns, areas, cartaRegions, lang]);
  return { items, places };
}

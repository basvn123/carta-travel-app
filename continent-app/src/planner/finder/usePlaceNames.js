/**
 * The trips' place names in the app's language (K1 Plan round 2: "Lissabon",
 * not "Lisbon"), for the list cards, the swipe deck, its stamps and the
 * small rows. The catalogue names places in English; a name a pick already
 * showed is used at once (localNames.js localNameOf), else the gazetteer
 * town at the place's position (gazetteer.js loadTownsFor: the one shard a
 * name needs, cached for the session). Until a name arrives the English one
 * shows.
 *
 *   usePlaceNames(ids, destinations, lang) -> { [placeId]: name }
 *   PlaceNames                               the context the cards read
 */
import { createContext, useContext, useEffect, useState } from 'react';
import { localNameOf } from '../../lib/search/localNames.js';
import { townNameIn } from '../../lib/townNames.js';
import { loadTownsFor } from '../../lib/search/gazetteer.js';
import { foldName } from '../../lib/searchIndex.js';
import { cityPart, kmBetween } from '../../lib/search/places.js';

const NEAR_KM = 30;

/**
 * A town's name in `lang` from gazetteer rows: the most populous town of that
 * name near the place; its own name in `lang`, else its main name, which is
 * the local one ("Brugge" in Dutch, where startNames' namesFromTowns gives
 * nothing because Dutch has no name of its own). Null when none matches.
 */
export function localTownName(towns, name, lat, lon, lang) {
  const want = foldName(cityPart(name));
  let best = null;
  for (const t of towns || []) {
    if (!t.folds?.includes(want)) continue;
    if (typeof lat === 'number' && typeof lon === 'number' && kmBetween(lat, lon, t.lat, t.lon) > NEAR_KM) continue;
    if (!best || t.pop > best.pop) best = t;
  }
  if (!best) return null;
  return best.l?.[lang] || best.names?.[0] || null;
}

export const PlaceNames = createContext(null);
export const usePlaceNamesOf = () => useContext(PlaceNames);

export function usePlaceNames(ids, destinations, lang) {
  const [state, setState] = useState({ lang, names: {} });
  const want = lang && lang !== 'en' ? [...new Set(ids.filter(Boolean))].sort() : [];
  const key = `${lang}|${want.join(',')}`;
  useEffect(() => {
    if (!want.length || !destinations) return undefined;
    let live = true;
    Promise.all(want.map((id) => {
      const tabled = townNameIn(id, lang);
      if (tabled !== undefined) return [id, tabled];
      const known = localNameOf(id, lang);
      if (known) return [id, known];
      const d = destinations[id];
      if (!d?.city) return [id, null];
      const lat = d.city_lat ?? d.lat;
      const lon = d.city_lon ?? d.lon;
      return loadTownsFor(cityPart(d.city)).then((towns) => [id, localTownName(towns, d.city, lat, lon, lang)]).catch(() => [id, null]);
    })).then((pairs) => {
      if (!live) return;
      const names = {};
      for (const [id, n] of pairs) if (n) names[id] = n;
      setState({ lang, names });
    });
    return () => { live = false; };
  }, [key, destinations]); // eslint-disable-line react-hooks/exhaustive-deps -- key holds the ids and the language
  return state.lang === lang ? state.names : {};
}

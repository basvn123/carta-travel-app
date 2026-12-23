import React from 'react';
import { CATALOGUE_MODE, loadFullCatalogue } from '../../lib/appData.js';
import { useIdleMap } from './front/mapLazy.js';

const fromAddress = (key) => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(key));

/**
 * List or map, and the picked place (K1, the final round). Both ride the
 * address (xw=map, xi=), so a map link opens on the map with its pin. The map
 * mounts on its first open and stays (T441); its code is fetched at an idle
 * moment. List and map rank the whole of Europe, so a catalogue that loads by
 * country (T059) is asked for in full.
 */
export function useExploreMapView({ isActive }) {
  const [view, setView] = React.useState(() => (fromAddress('xw') === 'map' ? 'map' : 'grid'));
  const [pickedId, setPickedId] = React.useState(() => fromAddress('xi') || null);
  const [mapOpened, setMapOpened] = React.useState(view === 'map');
  if (view === 'map' && !mapOpened) setMapOpened(true);
  useIdleMap(isActive);
  React.useEffect(() => {
    if (isActive && CATALOGUE_MODE === 'viewport') loadFullCatalogue().catch(() => {});
  }, [isActive]);
  return { view, setView, pickedId, setPickedId, mapOpened };
}

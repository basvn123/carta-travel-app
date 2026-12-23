/*
 * The front's map, fetched when it is asked for (K1, the final round). It is
 * the one thing on Explore that pulls maplibre-gl (about 930 KB raw), so it
 * never rides in the entry chunk (T441). A pointer or focus on a Map button
 * starts the download, and so does an idle moment, unless the reader saves
 * data or sits on a slow line. The basemap's host is warmed with it.
 */
import React from 'react';

const load = () => import('./FrontMap.jsx');
export const FrontMap = React.lazy(() => load().then((m) => ({ default: m.FrontMap })));

const MAP_HOST = 'https://data.carta-europetravel.com';
let asked = false;

export function prefetchFrontMap() {
  if (asked) return;
  const c = typeof navigator !== 'undefined' ? navigator.connection : null;
  if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return;
  asked = true;
  const l = document.createElement('link');
  l.rel = 'preconnect';
  l.href = MAP_HOST;
  l.crossOrigin = 'anonymous';
  document.head.appendChild(l);
  load().catch(() => { asked = false; });
}

/** Fetches the map at an idle moment while `on`. */
export function useIdleMap(on) {
  React.useEffect(() => {
    if (!on) return undefined;
    const idle = window.requestIdleCallback;
    const h = idle ? idle(prefetchFrontMap, { timeout: 4000 }) : setTimeout(prefetchFrontMap, 2500);
    return () => { if (idle) window.cancelIdleCallback?.(h); else clearTimeout(h); };
  }, [on]);
}

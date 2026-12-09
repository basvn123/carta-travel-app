import { useEffect, useState } from 'react';
import { loadRegionIndex } from '../../lib/regions.js';

/**
 * The name of the region a walk lies in (K1, owner 2026-12-09: "a walk shows
 * just the area and the country, like places"). A trail carries its NUTS-2
 * code (`rg.n2`, e.g. AT31); the region index names it (Oberösterreich). The
 * index is read once and cached by lib/regions.js; until it is in, or when the
 * code is unknown, the name is empty and the card shows the country alone.
 */
export function useAreaName(code) {
  const [name, setName] = useState('');
  useEffect(() => {
    if (!code) { setName(''); return undefined; }
    let live = true;
    loadRegionIndex().then((idx) => { if (live) setName(idx?.byId.get(code)?.name || ''); }).catch(() => {});
    return () => { live = false; };
  }, [code]);
  return name;
}

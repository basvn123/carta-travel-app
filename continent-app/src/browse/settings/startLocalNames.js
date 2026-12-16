/**
 * startLocalNames.js (K1 Plan round 2, bug 11 of the 2026-12-16 audit): the
 * start search knows a town by its name in every language the gazetteer
 * holds, so "Gent" and "Antwerpen" find Ghent and Antwerp, and the row reads
 * in the reader's language ("Brussel" in Dutch). The catalogue's towns carry
 * English names only; the gazetteer (lib/search/gazetteer.js, GeoNames) has
 * the others. Pure, so node tests hold it (tests/planR2Flow.test.mjs).
 */
import { foldName } from '../../lib/searchIndex.js';

const NEAR = 0.3; // degrees: the same town in the catalogue and the gazetteer

/**
 * The gazetteer towns a query names (any of their names starts with it),
 * biggest first, as start rows { name, lat, lon, iso2, country: '' } named
 * in `lang`.
 */
export function gazetteerHits(towns, query, lang = 'en', limit = 4) {
  const q = foldName(String(query || '').trim());
  if (q.length < 2) return [];
  return (towns || [])
    .filter((x) => (x.folds || []).some((f) => f.startsWith(q)))
    .sort((a, b) => (b.pop || 0) - (a.pop || 0))
    .slice(0, limit)
    .map((x) => ({ name: (x.l && x.l[lang]) || x.names?.[0] || '', lat: x.lat, lon: x.lon, iso2: x.cc || null, country: '' }));
}

/**
 * The gazetteer's towns first (the names the reader typed), each the
 * catalogue's own row when it is the same town (its id kept, named in the
 * reader's language); then the catalogue's other hits.
 */
export function mergeTownHits(catalogue, gazetteer, limit = 8) {
  const rest = [...(catalogue || [])];
  const out = [];
  for (const g of gazetteer || []) {
    const i = rest.findIndex((c) => (!c.iso2 || !g.iso2 || c.iso2 === g.iso2) && Math.abs(c.lat - g.lat) < NEAR && Math.abs(c.lon - g.lon) < NEAR);
    if (i >= 0) { out.push({ ...rest[i], name: g.name || rest[i].name }); rest.splice(i, 1); } else out.push(g);
  }
  return [...out, ...rest].slice(0, limit);
}

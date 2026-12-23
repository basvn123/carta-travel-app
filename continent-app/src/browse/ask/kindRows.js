/*
 * The rows an outdoor answer reads (K1): the same file Explore's list reads,
 * so "46 routes" in the chat is the 46 the list shows. A country without a
 * file falls back on that country's rows in Europe's best.
 */
import { loadTopTrails, loadTrails } from '../../lib/trails.js';
import { loadBeaches, loadTopBeaches } from '../../lib/beaches.js';
import { loadLakes, loadTopLakes } from '../../lib/lakes.js';
import { loadMountains, loadTopMountains } from '../../lib/mountains.js';
import { loadCycling, loadTopCycling } from '../../lib/cycling.js';

const TOP = { trails: loadTopTrails, beaches: loadTopBeaches, lakes: loadTopLakes, mountains: loadTopMountains, cycling: loadTopCycling };
const OF = { trails: loadTrails, beaches: loadBeaches, lakes: loadLakes, mountains: loadMountains, cycling: loadCycling };
const list = (x) => (Array.isArray(x) ? x : x?.routes || null);
const ccOf = (r) => String(r.cc || r.country || '').toUpperCase();

export async function loadKindRows(kind, cc = '') {
  if (!TOP[kind]) return [];
  if (cc) {
    const own = list(await OF[kind](cc));
    if (own?.length) return own;
    return (list(await TOP[kind]()) || []).filter((r) => ccOf(r) === cc);
  }
  return list(await TOP[kind]()) || [];
}

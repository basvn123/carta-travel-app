/**
 * The ferry the app does not price (E4, ROADMAP D10, D13).
 *
 * A place across the water with no airport of its own (Hydra, Texel, Terschelling) is reached by a ferry, and the app
 * holds no island ferry fares. Before E4 such a place was priced as if the flight or the drive ended in its street; with
 * E4 it had no price at all. Now the way there is priced to the shore (the airport across the water, or the town nearest
 * the island) and carries `ferry: true`, and every total it stands in says the ferry is not in it: never a guess, never
 * a total that looks whole.
 *
 * Pure: no fetching, no React.
 */
import { haversineKm } from '../nearby.js';
import { isOn } from '../flags.js';
import { landmassOf } from '../countryTransport.js';
import { carReach } from './car.js';
import { rule } from './config.js';

const at = (p) => ({ lat: p?.city_lat ?? p?.lat, lon: p?.city_lon ?? p?.lon });
const shoreMemo = new WeakMap(); // catalogue -> { bands, found: Map("place id, the start's landmass and country" -> the shore town or null) }

/** The catalogue's places by whole degree of latitude, so a shore is looked for among the few hundred beside the island. */
function bandsOf(allDests) {
  const bands = new Map();
  for (const p of Object.values(allDests)) {
    const { lat, lon } = at(p);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const band = Math.floor(lat);
    if (!bands.has(band)) bands.set(band, []);
    bands.get(band).push({ p, lat, lon });
  }
  return bands;
}

/**
 * The town on the traveller's own shore a ferry to `dest` most likely leaves from: the nearest place in the catalogue
 * that can be driven to from `home`, within `way.choice` shore_km of the island. Null when no ferry is needed, or when
 * every shore is further: which harbour serves a far island (Corsica, Crete) is a guess, so it gets no price.
 */
export function shoreOf(dest, home, allDests) {
  if (!isOn('E4') || !allDests || !dest || !home || carReach(home, dest).ok) return null;
  const { lat, lon } = at(dest);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  let memo = shoreMemo.get(allDests);
  if (!memo) { memo = { bands: bandsOf(allDests), found: new Map() }; shoreMemo.set(allDests, memo); }
  const key = `${dest.id || `${lat},${lon}`}|${landmassOf(home)}|${home.iso2 || ''}`;
  if (!memo.found.has(key)) {
    let best = null;
    let km = rule('way.choice').shore_km;
    for (const band of [-1, 0, 1]) {
      for (const q of memo.bands.get(Math.floor(lat) + band) || []) {
        if (Math.abs(q.lon - lon) > 3) continue; // past the cap anywhere in Europe
        const far = haversineKm(lat, lon, q.lat, q.lon);
        if (far < km && carReach(home, q.p).ok) { km = far; best = q.p; }
      }
    }
    memo.found.set(key, best);
  }
  return memo.found.get(key);
}

/** Does getting from `from` (a home, an airport, a stop) to `to` take a ferry no figure holds? False when either is not known. */
export const ferryLeftOut = (from, to) => isOn('E4') && !!from && !!to && carReach(from, to).ok === false;

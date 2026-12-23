/**
 * whereabouts.js, where the traveller is, for Plan home's plate (K1, reel
 * tabs v2, checkpoint C). Pure, so node tests hold it; the hook that reads
 * Settings and asks the device is lib/useWhereabouts.js.
 *
 * Three states, in this order:
 *   here   the device's own point, snapped to the nearest town in Viantra's
 *          catalogue and accepted only when that town is near (a traveller
 *          outside Europe keeps the start, not a town a continent away)
 *   start  the start from Settings (a town, a country or the home airport)
 *   none   neither: the plate asks for a start
 *
 * It never writes Settings: the start changes only in the start picker, so a
 * price never moves because the traveller walked somewhere.
 */
import { nearestTown } from './settings/start.js';

/** The same reach as Settings' "Use my current location" (settingsModel NEAR_KM). */
export const WHERE_NEAR_KM = 250;
export const WHERE_KEY = 'carta.whereabouts.v1';

const finite = (pt) => Boolean(pt) && Number.isFinite(pt.lat) && Number.isFinite(pt.lon);

/**
 *   start    { name, point } from Settings (FromPicker fromName, fromPoint)
 *   data     the catalogue ({ destinations })
 *   located  { lat, lon } from the device, or null
 *   -> { kind, name, country, iso2, id, point }
 *      id is the catalogue town whose photo stands for the place, or null
 */
export function resolveWhere(start, data, located = null, nearKm = WHERE_NEAR_KM) {
  if (finite(located)) {
    const town = nearestTown(data, located);
    if (town && town.km <= nearKm) {
      return { kind: 'here', name: town.name, country: town.country, iso2: town.iso2, id: town.id, point: { lat: located.lat, lon: located.lon } };
    }
  }
  const name = String(start?.name || '').trim();
  if (name) {
    const point = finite(start.point) ? { lat: start.point.lat, lon: start.point.lon } : null;
    const town = point ? nearestTown(data, point) : null;
    const near = town && town.km <= nearKm ? town : null;
    return { kind: 'start', name, country: near?.country || '', iso2: near?.iso2 || null, id: near?.id || null, point };
  }
  return { kind: 'none', name: '', country: '', iso2: null, id: null, point: null };
}

/** Whether the located town is another place than the start (the start
 *  picker then offers both, "here" and the current start). */
export function whereDiffers(where, startName) {
  if (where?.kind !== 'here') return false;
  const a = String(where.name || '').trim().toLowerCase();
  const b = String(startName || '').trim().toLowerCase();
  return Boolean(a) && a !== b;
}

// ---- The located point: one module store, kept for the session ----------

let point; // undefined until first read, then { lat, lon } or null
const listeners = new Set();

function readStored() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(WHERE_KEY) || 'null');
    return finite(raw) ? { lat: raw.lat, lon: raw.lon } : null;
  } catch {
    return null;
  }
}

/** The device's last point this session, or null. */
export function locatedPoint() {
  if (point === undefined) point = readStored();
  return point;
}

export function setLocatedPoint(pt) {
  const next = finite(pt) ? { lat: pt.lat, lon: pt.lon } : null;
  const cur = locatedPoint();
  if (cur?.lat === next?.lat && cur?.lon === next?.lon) return;
  point = next;
  try {
    if (next) sessionStorage.setItem(WHERE_KEY, JSON.stringify(next));
    else sessionStorage.removeItem(WHERE_KEY);
  } catch { /* storage blocked: the point lives for this page */ }
  listeners.forEach((fn) => fn());
}

export function onLocatedPoint(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let asked = false;

/**
 * Ask the device where it is, once per page load and only when the
 * traveller already allowed it: the Permissions API must answer `granted`,
 * so Plan home never raises a prompt (the first grant happens on "Use my
 * current location" in the start picker). Where the Permissions API is
 * missing (older Safari) nothing is asked and the start stands.
 */
export function locateQuietly(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (asked || !nav?.geolocation || !nav.permissions?.query) return Promise.resolve(false);
  asked = true;
  return Promise.resolve()
    .then(() => nav.permissions.query({ name: 'geolocation' }))
    .then((status) => {
      if (status?.state !== 'granted') return false;
      // The house options (StartStep locate): ten seconds, a ten minute old fix is fine.
      nav.geolocation.getCurrentPosition(
        (pos) => setLocatedPoint({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
        () => {},
        { timeout: 10000, maximumAge: 600000 },
      );
      return true;
    })
    .catch(() => false);
}

export function _resetWhereaboutsForTest() {
  point = undefined;
  asked = false;
  listeners.clear();
}

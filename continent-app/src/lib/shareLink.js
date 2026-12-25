/**
 * shareLink.js, a trip plan as a URL anyone can open.
 *
 * The whole draft (stops, nights, dates, party, transport choices) is small,
 * so it travels inside the link itself: JSON, deflate-compressed where the
 * browser supports CompressionStream, then base64url in the URL hash. No
 * backend, no expiry, and nothing is uploaded anywhere: the link IS the trip.
 *
 * The hash is used (not the query string) so the payload never reaches the
 * server logs and never collides with useUrlSync's browse-state params. It is
 * read once at startup, before useUrlSync's first replaceState would drop it,
 * and stripped from the address bar right away. Supabase auth links also land
 * in the hash (#access_token...&type=...), so the reader only touches hashes
 * that carry our own `trip=` param.
 *
 * Payloads are versioned ("1." = deflate, "0." = plain) and every field is
 * whitelisted and clamped on decode: a tampered link can at worst open a
 * harmless trip, never inject markup or oversized state.
 */
import { STAY_TIERS } from './stayPrice.js';
import { rule } from './price/config.js';
import { PLANNER_BAG } from './price/request.js';
import { ownStayKeys } from './plan/ownStays.js';
import { shareBase, tripForShare } from './shareKeys.js';
import { settlePlaces } from './placeSettle.js';

const LIMITS = rule('party.limits');   // T691: one cap for every screen

const PARAM = 'trip';

/* ---- base64url over raw bytes ---- */

function toB64url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 ? b64 + '='.repeat(4 - (b64.length % 4)) : b64;
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/* ---- compression (best-effort; older browsers ship uncompressed) ---- */

async function deflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/* ---- encode ---- */

/** The draft as a hash payload ("1.<b64>" compressed, "0.<b64>" plain). */
export async function encodeTripShare(draft) {
  if (!draft || !Array.isArray(draft.stops) || !draft.stops.length) return null;
  try {
    // C9: only the fields the decoder keeps travel, and none that name the
    // sender's start (lib/shareKeys.js). The party counts stay: the booked
    // figures are party totals.
    const safe = tripForShare(sanitizeShared(draft));
    if (!safe) return null;
    const bytes = new TextEncoder().encode(JSON.stringify(safe));
    if (typeof CompressionStream !== 'undefined') {
      return `1.${toB64url(await deflate(bytes))}`;
    }
    return `0.${toB64url(bytes)}`;
  } catch {
    return null;
  }
}

/** The full shareable URL for a trip draft, or null when it cannot be built. */
export async function buildTripShareUrl(draft) {
  const payload = await encodeTripShare(draft);
  if (!payload || typeof window === 'undefined') return null;
  return `${shareBase()}#${PARAM}=${payload}`;
}

/* ---- decode ---- */

const clampInt = (v, min, max, dflt) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : dflt;
};
const isIsoDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const strOrNull = (v) => (typeof v === 'string' && v ? v.slice(0, 40) : null);
const oneOf = (v, opts, dflt) => (opts.includes(v) ? v : dflt);
// A stop id is looked up as a key, so a hostile link must not name one the
// object prototype already answers ("__proto__", "constructor"): the
// lookup would return a truthy non-place (T458 pen test).
const safeId = (v) => (typeof v === 'string' && v && !(v in Object.prototype) && v !== 'prototype' ? v.slice(0, 40) : '');

const LEG_MODES = new Set(['train', 'bus', 'car']);
// Hops the sender booked themselves; they travel with a price because Viantra
// cannot re-derive one at the other end.
const OWN_LEG_MODES = new Set(['fly', 'ferry', 'train', 'bus', 'car']);

/** Whitelist + clamp a decoded payload into a safe draft; null when unusable. */
function sanitizeShared(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.stops)) return null;
  const stops = d.stops.slice(0, 20).map((s) => ({
    destinationId: safeId(s?.destinationId),
    nights: clampInt(s?.nights, 1, 30, 2),
    activities: Array.isArray(s?.activities)
      ? s.activities.slice(0, 20).map((a) => String(a).slice(0, 80))
      : [],
    // T842, T843: a stop's own stay type and its day trips ride along.
    ...(STAY_TIERS.includes(s?.stayTier) ? { stayTier: s.stayTier } : {}),
    ...(Array.isArray(s?.dayTrips) && s.dayTrips.length ? {
      dayTrips: s.dayTrips.slice(0, 10)
        .map((x) => ({ destinationId: safeId(x?.destinationId), day: clampInt(x?.day, 1, 30, 1) }))
        .filter((x) => x.destinationId),
    } : {}),
  })).filter((s) => s.destinationId);
  if (!stops.length) return null;

  const legModes = {};
  if (d.legModes && typeof d.legModes === 'object') {
    for (const [k, v] of Object.entries(d.legModes)) {
      const i = Number(k);
      if (Number.isInteger(i) && i >= 0 && i < stops.length && LEG_MODES.has(v)) legModes[i] = v;
    }
  }

  const ownLegs = {};
  if (d.ownLegs && typeof d.ownLegs === 'object') {
    for (const [k, v] of Object.entries(d.ownLegs)) {
      const i = Number(k);
      if (!Number.isInteger(i) || i < 0 || i >= stops.length) continue;
      if (!v || typeof v !== 'object' || !OWN_LEG_MODES.has(v.mode)) continue;
      ownLegs[i] = { mode: v.mode, eur: clampInt(v.eur, 0, 99999, 0) };
    }
  }

  const ownFlight = d.ownFlight && typeof d.ownFlight === 'object'
    ? {
      airline: String(d.ownFlight.airline || '').slice(0, 60),
      // How they get there. Absent on links shared before the wizard could
      // ask, which is what 'fly' meant back then.
      mode: oneOf(d.ownFlight.mode, ['fly', 'train', 'bus', 'car', 'ferry'], 'fly'),
      // null is "not typed", not 0 (Number(null) is 0): the encoder runs this
      // too, so a second pass must keep it (C9, logic wave 0a).
      costTotal: d.ownFlight.costTotal != null && Number.isFinite(Number(d.ownFlight.costTotal))
        ? Math.max(0, Math.min(99999, Number(d.ownFlight.costTotal)))
        : null,
      // The way there and home apart (T432), so a shared own car keeps
      // Viantra's estimate for the direction nobody typed.
      ...(Number.isFinite(Number(d.ownFlight.costOut)) ? { costOut: Math.max(0, Math.min(99999, Number(d.ownFlight.costOut))) } : {}),
      ...(Number.isFinite(Number(d.ownFlight.costBack)) ? { costBack: Math.max(0, Math.min(99999, Number(d.ownFlight.costBack))) } : {}),
    }
    : null;

  // Beds the sender booked and typed in, by destination id (T432).
  const ownStays = {};
  if (d.ownStays && typeof d.ownStays === 'object') {
    const ids = new Set(ownStayKeys(stops.map((s) => s.destinationId)));
    for (const [k, v] of Object.entries(d.ownStays)) {
      const n = Number(v);
      if (ids.has(k) && Number.isFinite(n) && n > 0) ownStays[k] = Math.min(99999, n);
    }
  }

  return {
    tripStart: isIsoDate(d.tripStart) ? d.tripStart : '',
    stops,
    legModes,
    ownLegs,
    ownStays,
    ownFlight,
    groupSize: clampInt(d.groupSize, 1, LIMITS.max_seats, LIMITS.default_seats),
    children: clampInt(d.children, 0, LIMITS.max_seats - 1, 0),
    babies: clampInt(d.babies, 0, LIMITS.max_babies, 0),
    transportPref: oneOf(d.transportPref, ['auto', 'car', 'owncar', 'public'], 'auto'),
    pace: oneOf(d.pace, ['relaxed', 'balanced', 'packed'], 'balanced'),
    // The planner's short keys and the app's own (meta.baggage_options), since
    // a trip from the finder carries the traveller's bag (choices.baggage_key).
    baggage: oneOf(d.baggage, ['cabin', 'priority', 'checked', 'small', 'priority_10kg', 'checked_20kg'], PLANNER_BAG),
    anchorId: strOrNull(d.anchorId),
    anchorOrigin: strOrNull(d.anchorOrigin),
    returnAnchorId: strOrNull(d.returnAnchorId),
    label: String(d.label || '').slice(0, 80),
  };
}

/** Decode a raw hash payload back into a safe draft; null on any failure. */
export async function decodeTripShare(raw) {
  if (typeof raw !== 'string' || raw.length < 3 || raw.length > 20000) return null;
  const dot = raw.indexOf('.');
  if (dot !== 1) return null;
  const marker = raw[0];
  try {
    let bytes = fromB64url(raw.slice(2));
    if (marker === '1') {
      if (typeof DecompressionStream === 'undefined') return null;
      bytes = await inflate(bytes);
    } else if (marker !== '0') {
      return null;
    }
    // D15: an old link can name a page that was retired since; after the
    // whitelist, so only a clean trip is ever walked.
    return settlePlaces(sanitizeShared(JSON.parse(new TextDecoder().decode(bytes))));
  } catch {
    return null;
  }
}

/**
 * Read our share payload out of the URL hash, stripping it from the address
 * bar in the same breath (a reload should not re-prompt). Auth hashes and
 * anything else that is not ours are left untouched. Synchronous, so it can
 * run in a useState initializer before useUrlSync's first URL write.
 *
 * Idempotent: the first read is cached, because stripping the hash is a side
 * effect and React StrictMode double-invokes state initializers in dev - the
 * second call used to find an already-stripped hash and return null, silently
 * discarding every share link in development.
 */
let readResult;
export function readTripShareFromUrl() {
  if (readResult !== undefined) return readResult;
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  if (!hash.startsWith('#') || !hash.includes(`${PARAM}=`)) return (readResult = null);
  const raw = new URLSearchParams(hash.slice(1)).get(PARAM);
  if (!raw) return (readResult = null);
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch { /* the decode still works; only the address bar stays busy */ }
  return (readResult = raw);
}

/* ---- a day plan as a link (T433) ----
 *
 * The same scheme under its own param: `#day=1.<b64>`. The payload is the
 * plan's towns, days, start point and the catalogue places per day, by index,
 * nothing more: the receiver re-routes every walk itself, so no geometry and
 * no verdict is ever trusted from a link. Decoded through the same whitelist
 * and clamps as a trip, and the same refusal of prototype names as ids.
 *
 *   { v: 1, label, start: 'YYYY-MM-DD', stay: { lat, lon, label } | null,
 *     stops: [{ d: destinationId, n: days }], a: { [stopIdx]: { [dayIdx]: [poiIdx] } } }
 */
const DAY_PARAM = 'day';

export async function encodeDayShare(plan) {
  if (!plan || !Array.isArray(plan.stops) || !plan.stops.length) return null;
  try {
    const bytes = new TextEncoder().encode(JSON.stringify(plan));
    if (typeof CompressionStream !== 'undefined') return `1.${toB64url(await deflate(bytes))}`;
    return `0.${toB64url(bytes)}`;
  } catch {
    return null;
  }
}

export async function buildDayShareUrl(plan) {
  const payload = await encodeDayShare(plan);
  if (!payload || typeof window === 'undefined') return null;
  return `${window.location.origin}${window.location.pathname}#${DAY_PARAM}=${payload}`;
}

const finiteIn = (v, min, max) => (Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : null);

/** Whitelist + clamp a decoded day plan; null when unusable. Exported for tests. */
export function sanitizeDayShare(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.stops)) return null;
  const stops = d.stops.slice(0, 10)
    .map((s) => ({ destinationId: safeId(s?.d), days: clampInt(s?.n, 1, 7, 1) }))
    .filter((s) => s.destinationId);
  if (!stops.length) return null;
  const lat = finiteIn(d.stay?.lat, -90, 90);
  const lon = finiteIn(d.stay?.lon, -180, 180);
  const stay = lat != null && lon != null
    ? { lat, lon, label: strOrNull(d.stay?.label) || '', shortLabel: strOrNull(d.stay?.label) || '' }
    : null;
  const assign = {};
  const a = d.a && typeof d.a === 'object' ? d.a : {};
  stops.forEach((s, si) => {
    const days = a[String(si)];
    if (!days || typeof days !== 'object') return;
    const out = {};
    for (let di = 0; di < s.days; di += 1) {
      const list = Array.isArray(days[String(di)]) ? days[String(di)] : [];
      // An index out of range is a different place or none: dropped, never clamped.
      const idxs = [...new Set(list.slice(0, 20).map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 5000))];
      if (idxs.length) out[di] = idxs;
    }
    if (Object.keys(out).length) assign[si] = out;
  });
  return {
    label: typeof d.label === 'string' ? d.label.replace(/[<>]/g, '').slice(0, 80) : '',
    startDate: isIsoDate(d.start) ? d.start : null,
    stay,
    stops,
    assign,
  };
}

export async function decodeDayShare(raw) {
  if (typeof raw !== 'string' || raw.length < 3 || raw.length > 20000) return null;
  if (raw.indexOf('.') !== 1) return null;
  const marker = raw[0];
  try {
    let bytes = fromB64url(raw.slice(2));
    if (marker === '1') {
      if (typeof DecompressionStream === 'undefined') return null;
      bytes = await inflate(bytes);
    } else if (marker !== '0') {
      return null;
    }
    return settlePlaces(sanitizeDayShare(JSON.parse(new TextDecoder().decode(bytes))));
  } catch {
    return null;
  }
}

let dayReadResult;
export function readDayShareFromUrl() {
  if (dayReadResult !== undefined) return dayReadResult;
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  if (!hash.startsWith('#') || !hash.includes(`${DAY_PARAM}=`)) return (dayReadResult = null);
  const raw = new URLSearchParams(hash.slice(1)).get(DAY_PARAM);
  if (!raw) return (dayReadResult = null);
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch { /* the decode still works */ }
  return (dayReadResult = raw);
}

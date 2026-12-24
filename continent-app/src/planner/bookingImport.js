/**
 * bookingImport.js, the client half of the "magic import" flow.
 *
 * Reads the traveller's dropped files into the payload `parse-booking`
 * accepts, and invokes the Edge Function (the AI key never leaves the
 * server). The pure folding of the answer into booking rows and inbox items
 * lives in bookingImportLogic.js, which is Node-testable; this file adds the
 * two halves that touch the browser: FileReader and Supabase.
 *
 * Mirrors aiDayPlan.js on purpose: same typed failure codes, same "the AI is
 * an enhancer, not a dependency" posture. Nothing here ever overwrites a
 * field the traveller already typed: an import fills blanks, it does not
 * argue with people.
 */
import { authConfigured, getSupabase } from '../lib/supabaseClient.js';
import { reportEdgeFailure } from './edgeFailure.js';
import { trackAiCall } from '../lib/launchEvents.js';
import { importMime, settleEuro, MAX_IMPORT_FILES, MAX_IMPORT_BYTES, MAX_IMPORT_TOTAL_BYTES } from './bookingImportLogic.js';
import { E2E_SEAMS } from '../lib/e2eSeams.js';

/* The verify seam (?readmock, same precedent as ?coplanmock): the read answers
 * with the trip's first stay as a confirmation, so verify_plan_trips can
 * check that a read ticks its row (owner's answer 2) without a key. Never on
 * unless typed, and compiled out of the production build. */
const READ_MOCK = E2E_SEAMS && typeof window !== 'undefined'
  && new URLSearchParams(window.location.search).has('readmock');
function readMockAnswer(payload) {
  const city = payload?.context?.stops?.[0]?.city || '';
  if (!city) return { ok: false, code: 'nothing_found' };
  return { ok: true, result: { bookings: [{ kind: 'stay', city, title: `Hotel ${city}`, code: 'MOCK-1' }], activities: [] } };
}

export {
  IMPORT_MIMES, IMPORT_ACCEPT, MAX_IMPORT_FILES, MAX_IMPORT_BYTES,
  MAX_IMPORT_TOTAL_BYTES, importMime, matchBookingRow, applyParsedBookings,
  toInboxItems, readTick, handTick,
} from './bookingImportLogic.js';

/**
 * FileList -> { files: [{ mime, data, name }] } or { error, name }.
 * error: 'type' | 'size' | 'total' | 'count' | 'read'.
 */
export async function filesToPayload(fileList) {
  const list = [...fileList];
  if (list.length > MAX_IMPORT_FILES) return { error: 'count' };
  let total = 0;
  const files = [];
  for (const f of list) {
    let mime = importMime(f);
    if (!mime) return { error: 'type', name: f.name };
    // K1 (owner 2026-12-09, "it took too long"): a phone photo is 3 to 8 MB
    // and 12 megapixels; the model reads a booking just as well at 1600 px,
    // and the upload and the model's image tiles shrink about tenfold. Done
    // before the size check, so a big photo that shrinks under the cap reads.
    let blob = f;
    if (mime.startsWith('image/')) {
      const small = await shrinkImage(f);
      if (small) { blob = small; mime = 'image/jpeg'; }
    }
    if (blob.size > MAX_IMPORT_BYTES) return { error: 'size', name: f.name };
    total += blob.size;
    if (total > MAX_IMPORT_TOTAL_BYTES) return { error: 'total' };
    try {
      files.push({ mime, data: await fileToB64(blob), name: f.name || '' });
    } catch {
      return { error: 'read', name: f.name };
    }
  }
  return { files };
}

const SHRINK_EDGE = 1600;
const SHRINK_QUALITY = 0.85;

/** A JPEG of the image at most SHRINK_EDGE px on its long side, or null to
 *  send the original: one the browser cannot decode (HEIC in Chrome), one
 *  already small, or a canvas that fails. Never throws. */
async function shrinkImage(file) {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
  let bmp;
  try {
    bmp = await createImageBitmap(file);
    const long = Math.max(bmp.width, bmp.height);
    if (long <= SHRINK_EDGE && file.size <= 900 * 1024) return null;
    const k = Math.min(1, SHRINK_EDGE / long);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * k);
    canvas.height = Math.round(bmp.height * k);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // A PNG screenshot with transparency would turn black as a JPEG.
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const out = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', SHRINK_QUALITY));
    // Keep whichever is smaller: a tiny PNG screenshot can beat its JPEG.
    return out && out.size < file.size ? out : null;
  } catch {
    return null;
  } finally {
    bmp?.close?.();
  }
}

const fileToB64 = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  // readAsDataURL keeps the browser's own base64 encoder (fast, no 2x string
  // juggling); the payload wants what follows the comma.
  r.onload = () => resolve(String(r.result).slice(String(r.result).indexOf(',') + 1));
  r.onerror = () => reject(r.error);
  r.readAsDataURL(file);
});

/**
 * Log a parse-booking failure with structural metadata.
 * Never raised, fire and forget, like reportEdgeFailure.
 */
function logParseFailure(inputKind, inputSizeB, mimeType, checkFailed, appVersion = '') {
  if (!authConfigured) return;
  try {
    getSupabase()
      .then((supabase) => supabase.rpc('log_parse_failure', {
        p_input_kind: inputKind,
        p_input_size_b: inputSizeB,
        p_mime_type: mimeType,
        p_check_failed: checkFailed,
        p_app_version: appVersion,
      }))
      .then(() => {}, () => {});
  } catch {
    // Fire and forget: telemetry failures never affect the traveller.
  }
}

/**
 * Determine input kind and size from the payload.
 * Returns { kind, mimeType, sizeB } where kind is 'url' | 'pdf' | 'image' | 'text'.
 */
function analyzePayload(payload) {
  let kind = 'text';
  let mimeType = '';
  let sizeB = 0;

  if (payload.url) {
    kind = 'url';
    sizeB = (payload.url.length || 0) + (payload.text?.length || 0);
  } else if (Array.isArray(payload.files) && payload.files.length > 0) {
    // Multiple files or single file determines the kind.
    if (payload.files.length === 1) {
      const file = payload.files[0];
      mimeType = file.mime || '';
      if (mimeType.startsWith('image/')) {
        kind = 'image';
      } else if (mimeType === 'application/pdf') {
        kind = 'pdf';
      } else if (mimeType === 'text/plain') {
        kind = 'text';
      }
    }
    // Sum the base64 sizes.
    for (const f of payload.files) {
      if (typeof f.data === 'string') {
        // Estimate the binary size: base64 is 4/3 the binary size.
        sizeB += Math.ceil((f.data.length * 3) / 4);
      }
    }
    sizeB += (payload.text?.length || 0);
  } else if (payload.text) {
    kind = 'text';
    sizeB = payload.text.length || 0;
  }

  return { kind, mimeType, sizeB: Math.max(1, sizeB) };
}

/**
 * Call the Edge Function. Resolves to { ok: true, result } or
 * { ok: false, code } with the same code vocabulary as requestAiDayPlan,
 * plus 'nothing_found' / 'nothing_to_parse' from this endpoint.
 */
export async function requestBookingImport(payload) {
  if (READ_MOCK) return readMockAnswer(payload);
  // The client loads on first use; a chunk that fails to arrive is the
  // network failing, and reads as one.
  const supabase = await getSupabase().catch(() => false);
  if (supabase === false) return { ok: false, code: 'network' };
  if (!supabase) return { ok: false, code: 'no_auth_config' };
  const { kind, mimeType, sizeB } = analyzePayload(payload);

  try {
    // The denominator of the AI failures rate (048, T215-d).
    trackAiCall('parse-booking');
    const { data, error } = await supabase.functions.invoke('parse-booking', { body: payload });
    if (error) {
      let code = 'ai_error';
      let reason = null;
      let upstream = null;
      try {
        const body = await error.context?.json?.();
        // Only our own string codes: the gateway answers a missing function
        // with {code:"NOT_FOUND"} and some proxies use numbers, both of which
        // used to fall through as a retryable "hiccup". A function that is
        // not deployed is the same traveller-facing fact as one switched off.
        if (typeof body?.code === 'string') code = body.code;
        // The structural reason (json_parse, missing_key, wrong_shape) rides
        // in the same error body: a 502 from ai_bad_output is what
        // supabase-js surfaces as `error`, never `data`, so this is the only
        // place those three reasons can be read and queued.
        if (typeof body?.reason === 'string') reason = body.reason;
        // url_unreachable carries the booking site's status; a number, never the URL.
        if (typeof body?.status === 'number') upstream = body.status;
      } catch { /* non-JSON error body */ }
      if (code === 'NOT_FOUND' || error.context?.status === 404) code = 'no_ai';
      if (code === 'ai_bad_output'
        && ['json_parse', 'missing_key', 'wrong_shape', 'empty_result'].includes(reason)) {
        logParseFailure(kind, sizeB, mimeType, reason, (window?.__CARTA_VERSION || ''));
      }
      // Recorded before the caller sees the result, so before any message.
      reportEdgeFailure('parse-booking', code, { http: error.context?.status, upstream });
      return { ok: false, code };
    }
    if (data?.code === 'nothing_found') {
      logParseFailure(kind, sizeB, mimeType, 'empty_result', (window?.__CARTA_VERSION || ''));
      return { ok: false, code: 'nothing_found' };
    }
    if (!data || (!Array.isArray(data.bookings) && !Array.isArray(data.activities))) {
      logParseFailure(kind, sizeB, mimeType, 'wrong_shape', (window?.__CARTA_VERSION || ''));
      reportEdgeFailure('parse-booking', 'ai_bad_output', { origin: 'client' });
      return { ok: false, code: 'ai_bad_output' };
    }
    return { ok: true, result: Array.isArray(data.bookings) ? { ...data, bookings: data.bookings.map(settleEuro) } : data };
  } catch {
    return { ok: false, code: 'network' };
  }
}

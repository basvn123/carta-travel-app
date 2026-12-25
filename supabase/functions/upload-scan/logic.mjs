/**
 * upload-scan, the server privacy pass (T1070, register row T333-a), pure
 * rules. index.ts does the I/O; everything here runs unchanged in node, so
 * continent-app/tests/uploadScan.test.mjs tests it.
 *
 * The device strips a photo's metadata and trims a track's ends before
 * anything is sent (continent-app/src/lib/stripImageMeta.js and
 * gpxPrivacy.js, T333). Anybody with a session can call the Storage API
 * directly and skip that, so the server runs the same two modules again on
 * every pending upload before a person reviews it. The modules are copied
 * into ../_shared byte for byte (a test fails when they drift), because the
 * Edge Function bundle cannot reach into continent-app/.
 *
 *   photo  already clean            -> clean   (file kept as it is)
 *          metadata left, strippable -> cleaned (the stripped bytes replace it)
 *          not a JPEG or PNG, corrupt, or still dirty after a strip
 *                                    -> refused (the row is removed, the file
 *                                       queued for deletion)
 *   track  any GPX with two points left after the trim
 *                                    -> cleaned (always rewritten: geometry
 *                                       only, the ends hidden again)
 *          anything else             -> refused
 *
 * A second trim cannot know where the device's circles were; it guarantees
 * the stored file carries geometry only and is hidden at its own ends, which
 * is what the T333 design asks of it.
 */
import { stripImageMetadata, isMetadataFree, sniffImage } from '../_shared/stripImageMeta.js';
import { trimGpx } from '../_shared/gpxPrivacy.js';

export const BUCKET = 'user-uploads';
export const SCAN_BATCH = 20;
export const PURGE_BATCH = 200;
export const CIRCLE_BUCKET = 'circle-album';
// The paths go into one GET address (50 x about 80 characters), so a page is small.
export const CIRCLE_PAGE = 50;
export const CIRCLE_PAGES = 4;
// PostgREST cuts an answer at 1,000 rows without saying so.
export const USED_LIMIT = 1000;

const refused = (code) => ({
  result: `refused:${String(code || 'unreadable').toLowerCase().replace(/[^a-z_]/g, '_').slice(0, 40)}`,
});

/**
 * One file through the pass.
 *   scanUpload('photo' | 'track', Uint8Array, { random })
 *     -> { result: 'clean' }
 *      | { result: 'cleaned', bytes: Uint8Array, contentType }
 *      | { result: 'refused:<code>' }
 */
export function scanUpload(kind, bytes, { random } = {}) {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) return refused('empty');
  if (kind === 'photo') {
    const type = sniffImage(bytes);
    if (type !== 'jpeg' && type !== 'png') return refused('unsupported');
    if (isMetadataFree(bytes)) return { result: 'clean' };
    let out;
    try {
      out = stripImageMetadata(bytes).bytes;
    } catch (e) {
      return refused(e && e.code);
    }
    if (!isMetadataFree(out)) return refused('not_clean');
    return { result: 'cleaned', bytes: out, contentType: type === 'png' ? 'image/png' : 'image/jpeg' };
  }
  if (kind === 'track') {
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return refused('not_gpx');
    }
    try {
      const res = trimGpx(text, random ? { random } : undefined);
      return { result: 'cleaned', bytes: new TextEncoder().encode(res.gpx), contentType: 'application/gpx+xml' };
    } catch (e) {
      return refused(e && e.code);
    }
  }
  return refused('bad_kind');
}

/** Constant-time compare of the cron header with the secret. */
export async function secretOk(header, secret) {
  if (!secret || typeof header !== 'string' || header.length === 0) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([header, secret].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x[i] ^ y[i];
  return diff === 0;
}

/**
 * The queue rows as Storage API calls: single paths go out together in one
 * remove(); a folder (is_prefix) needs a list() first, done by the caller.
 */
export function splitPurge(rows) {
  const files = [];
  const folders = [];
  for (const r of rows || []) {
    if (!r || typeof r.path !== 'string' || r.path.length < 2) continue;
    if (r.is_prefix) folders.push(r);
    else files.push(r);
  }
  return { files, folders };
}

/** A missing table: PostgREST's PGRST205 or Postgres' 42P01. */
export const isMissingTable = (err) => err?.code === 'PGRST205' || err?.code === '42P01';

/**
 * The circle photos of 093's queue, as calls on a Supabase client. Each
 * answers { data, error } and never throws, so one bad call cannot stop a run.
 */
export function circlePhotoCalls(db) {
  const quiet = async (call) => {
    try { return await call(); } catch (e) { return { data: null, error: e || new Error('call') }; }
  };
  return {
    nextRows: (before, limit) => quiet(() => db.from('circle_photo_purge_queue')
      .select('id, path').lt('turn_at', before).order('turn_at').order('id').limit(limit)),
    messagesUsing: (paths) => quiet(() => db.from('circle_messages')
      .select('photo_path').in('photo_path', paths).limit(USED_LIMIT)),
    removeFiles: (paths) => quiet(() => db.storage.from(CIRCLE_BUCKET).remove(paths)),
    dropRows: (ids) => quiet(() => db.from('circle_photo_purge_queue').delete().in('id', ids)),
    moveBack: (ids, at) => quiet(() => db.from('circle_photo_purge_queue').update({ turn_at: at }).in('id', ids)),
  };
}

/**
 * Removes the files of these rows, then the rows. Just before a file goes, the
 * chat is asked once more: a photo a message uses stays. When the chat cannot
 * be read, or its answer may be cut short, nothing of the group is removed. A
 * group that fails is done again one by one, so one bad file never holds up its
 * neighbours. -> { purged, kept, failed, back }, back being the rows that stay.
 */
async function removeRows(calls, rows) {
  const ids = rows.map((r) => r.id);
  const failed = { purged: 0, kept: 0, failed: rows.length, back: ids };
  const { data: used, error: usedErr } = await calls.messagesUsing(rows.map((r) => r.path));
  const unsure = Boolean(usedErr) || !Array.isArray(used) || (rows.length > 1 && used.length >= USED_LIMIT);
  let rmErr = null;
  if (!unsure) {
    const inUse = new Set(used.map((m) => m.photo_path));
    const free = rows.filter((r) => !inUse.has(r.path));
    const stay = rows.filter((r) => inUse.has(r.path)).map((r) => r.id);
    if (free.length) ({ error: rmErr } = await calls.removeFiles(free.map((r) => r.path)));
    if (!rmErr) {
      // The row goes last: a run that stops here finds it again, and removing
      // a file that is already gone is no error.
      const { error: dropErr } = free.length ? await calls.dropRows(free.map((r) => r.id)) : {};
      if (dropErr) return { purged: 0, kept: stay.length, failed: free.length, back: ids };
      return { purged: free.length, kept: stay.length, failed: 0, back: stay };
    }
  }
  if (rows.length === 1) return failed;
  const out = { purged: 0, kept: 0, failed: 0, back: [] };
  for (const r of rows) {
    const one = await removeRows(calls, [r]);
    for (const k of ['purged', 'kept', 'failed']) out[k] += one[k];
    out.back.push(...one.back);
  }
  return out;
}

/**
 * Empties 093's queue. -> { purged, kept, failed, code? }
 *
 * The row that waits longest goes first. A row that stays (its photo is in use,
 * or a delete failed) moves to the back with the start of this run as its turn,
 * so it is not read again in this run and never blocks the rows behind it.
 * Without 093 there is no queue: code 'no_queue', and the rest of the function
 * goes on.
 */
export async function purgeCirclePhotos(calls, { page = CIRCLE_PAGE, pages = CIRCLE_PAGES, now = Date.now } = {}) {
  const out = { purged: 0, kept: 0, failed: 0 };
  const start = new Date(now()).toISOString();
  for (let i = 0; i < pages; i += 1) {
    const { data: rows, error } = await calls.nextRows(start, page);
    if (error) return { ...out, code: isMissingTable(error) ? 'no_queue' : 'queue_read' };
    if (!rows?.length) break;
    const res = await removeRows(calls, rows);
    for (const k of ['purged', 'kept', 'failed']) out[k] += res[k];
    if (res.back.length) {
      const { error: backErr } = await calls.moveBack(res.back, start);
      // They would come first again: stop, and leave the rest to the next run.
      if (backErr) return { ...out, code: 'move_back' };
    }
    if (rows.length < page) break;
  }
  return out;
}

// T1070: the server privacy pass of the upload path (supabase/functions/
// upload-scan/logic.mjs) and the copies of the two privacy modules it runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import {
  CIRCLE_BUCKET, USED_LIMIT, circlePhotoCalls, purgeCirclePhotos, scanUpload, secretOk, splitPurge,
} from '../../supabase/functions/upload-scan/logic.mjs';
import { isMetadataFree } from '../src/lib/stripImageMeta.js';
import { readGpx } from '../src/lib/gpxPrivacy.js';

const here = dirname(fileURLToPath(import.meta.url));
const app = (p) => resolve(here, '..', p);
const shared = (p) => resolve(here, '../../supabase/functions/_shared', p);

/* ---- fixtures (the shapes of uploadPrivacy.test.mjs) --------------------- */

const str = (s) => [...s].map((c) => c.charCodeAt(0));
const seg = (marker, payload) => {
  const len = payload.length + 2;
  return [0xff, marker, len >> 8, len & 0xff, ...payload];
};
const exifWithGps = [
  ...str('Exif\0\0'), ...str('II'), 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
  0x01, 0x00, 0x25, 0x88, 0x04, 0x00, 0x01, 0x00, 0x00, 0x00, 0x1a, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, ...str('GPS 50.8503 N 4.3517 E'),
];
function jpeg({ exif = true } = {}) {
  return Uint8Array.from([
    0xff, 0xd8,
    ...seg(0xe0, [...str('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...(exif ? seg(0xe1, exifWithGps) : []),
    ...seg(0xdb, [0, ...Array(64).fill(1)]),
    ...seg(0xc0, [8, 0, 16, 0, 16, 1, 1, 0x11, 0]),
    ...seg(0xc4, [0, ...Array(16).fill(0)]),
    ...seg(0xda, [1, 1, 0, 0, 63, 0]),
    0x12, 0x34, 0xff, 0xd9,
  ]);
}

// A straight 60-point track north from Brussels, about 111 m a step, with a
// time and a heart rate on every point and the owner's name in metadata.
function gpx(points = 60) {
  const pts = Array.from({ length: points }, (_, i) => `<trkpt lat="${(50.85 + i * 0.001).toFixed(4)}" lon="4.3517">`
    + `<ele>50</ele><time>2026-10-0${1}T10:${String(i).padStart(2, '0')}:00Z</time>`
    + '<extensions><hr>140</hr></extensions></trkpt>').join('');
  return `<?xml version="1.0"?><gpx version="1.1" creator="watch"><metadata><author><name>Jan Owner</name></author></metadata>`
    + `<wpt lat="50.85" lon="4.3517"><name>Home</name></wpt><trk><trkseg>${pts}</trkseg></trk></gpx>`;
}
const enc = (s) => new TextEncoder().encode(s);

/* ---- the copies stay the app's modules ------------------------------------ */

test('the Edge Function runs byte-identical copies of the device privacy modules', () => {
  for (const f of ['stripImageMeta.js', 'gpxPrivacy.js']) {
    assert.equal(readFileSync(shared(f), 'utf8'), readFileSync(app(`src/lib/${f}`), 'utf8'),
      `supabase/functions/_shared/${f} has drifted from continent-app/src/lib/${f}: copy it again`);
  }
});

/* ---- photos -------------------------------------------------------------- */

test('a photo that skipped the device pass is stripped on the server', () => {
  const dirty = jpeg();
  assert.equal(isMetadataFree(dirty), false);
  const res = scanUpload('photo', dirty);
  assert.equal(res.result, 'cleaned');
  assert.equal(res.contentType, 'image/jpeg');
  assert.equal(isMetadataFree(res.bytes), true);
  assert.ok(!Buffer.from(res.bytes).includes(Buffer.from('GPS 50.8503')), 'the GPS text is gone');
});

test('a photo the device already cleaned is kept as it is', () => {
  assert.deepEqual(scanUpload('photo', jpeg({ exif: false })), { result: 'clean' });
});

test('a file that is not a JPEG or PNG, or is empty, is refused, never passed through', () => {
  assert.equal(scanUpload('photo', enc('GIF89a not a photo')).result, 'refused:unsupported');
  assert.equal(scanUpload('photo', new Uint8Array()).result, 'refused:empty');
  assert.equal(scanUpload('photo', enc(gpx())).result, 'refused:unsupported');
  const cut = jpeg().slice(0, 12); // a JPEG that ends inside its first segment
  assert.equal(scanUpload('photo', cut).result, 'refused:corrupt');
});

/* ---- tracks -------------------------------------------------------------- */

test('a full track is rewritten as geometry only, hidden at its ends', () => {
  const res = scanUpload('track', enc(gpx()), { random: () => 0 });
  assert.equal(res.result, 'cleaned');
  assert.equal(res.contentType, 'application/gpx+xml');
  const out = new TextDecoder().decode(res.bytes);
  for (const gone of ['<time>', '<hr>', 'Jan Owner', 'Home', '<wpt']) assert.ok(!out.includes(gone), `${gone} removed`);
  const kept = readGpx(out).flat();
  assert.ok(kept.length > 0 && kept.length < 60, `${kept.length} of 60 points kept`);
  assert.ok(kept.every((p) => p.lat > 50.8545), 'nothing within 500 m of the start survives');
});

test('a track that is wholly inside the hidden circles, or not GPX, is refused', () => {
  assert.equal(scanUpload('track', enc(gpx(6)), { random: () => 0 }).result, 'refused:too_short');
  assert.match(scanUpload('track', enc('just text')).result, /^refused:/);
  assert.equal(scanUpload('track', Uint8Array.from([0xff, 0xfe, 0xfd])).result, 'refused:not_gpx');
  assert.equal(scanUpload('video', jpeg()).result, 'refused:bad_kind');
});

/* ---- the door and the queue ---------------------------------------------- */

test('the cron secret is compared whole, and nothing passes without one', async () => {
  assert.equal(await secretOk('s3cret-value', 's3cret-value'), true);
  assert.equal(await secretOk('s3cret-valuf', 's3cret-value'), false);
  assert.equal(await secretOk('', 's3cret-value'), false);
  assert.equal(await secretOk('anything', ''), false);
  assert.equal(await secretOk(undefined, 's3cret-value'), false);
});

test('the purge queue splits into files for one remove() and folders to list first', () => {
  const { files, folders } = splitPurge([
    { id: 1, path: 'u1/a.jpg', is_prefix: false },
    { id: 2, path: 'u2/', is_prefix: true },
    { id: 3, path: '', is_prefix: false },
    null,
  ]);
  assert.deepEqual(files.map((r) => r.id), [1]);
  assert.deepEqual(folders.map((r) => r.id), [2]);
});

/* ---- the photos of a circle's chat (093) ---------------------------------- */

/**
 * A stand-in for the Supabase client: the queue, the chat and the bucket as
 * plain data, answering as PostgREST and Storage do. `fail` names what errors.
 */
function fakeDb({ queue = [], messages = [], fail = {} } = {}) {
  const log = [];
  const state = { queue: queue.map((path, i) => ({ id: i + 1, path, turn_at: '2026-01-01T00:00:00.000Z' })), removed: [], log };
  let clock = Date.parse('2026-02-01T00:00:00Z');
  const table = (name) => {
    const q = { op: 'select', lt: '', in: null, limit: Infinity, set: null };
    const answer = () => {
      const key = `${name}.${q.op}`;
      log.push(key);
      if (fail[key]) return typeof fail[key] === 'function' ? fail[key](q) : { data: null, error: fail[key] };
      if (name === 'circle_messages') return { data: messages.filter((p) => q.in.includes(p)).map((p) => ({ photo_path: p })).slice(0, q.limit), error: null };
      if (q.op === 'delete') { state.queue = state.queue.filter((r) => !q.in.includes(r.id)); return { data: null, error: null }; }
      if (q.op === 'update') { state.queue.forEach((r) => q.in.includes(r.id) && Object.assign(r, q.set)); return { data: null, error: null }; }
      const byTurn = [...state.queue].sort((a, b) => a.turn_at.localeCompare(b.turn_at) || a.id - b.id);
      return { data: byTurn.filter((r) => r.turn_at < q.lt).slice(0, q.limit).map(({ id, path }) => ({ id, path })), error: null };
    };
    const chain = {
      select: () => chain,
      delete: () => { q.op = 'delete'; return chain; },
      update: (v) => { q.op = 'update'; q.set = v; return chain; },
      lt: (_, v) => { q.lt = v; return chain; },
      in: (_, v) => { q.in = v; return chain; },
      order: () => chain,
      limit: (n) => { q.limit = n; return chain; },
      then: (ok, no) => Promise.resolve().then(answer).then(ok, no),
    };
    return chain;
  };
  state.db = {
    from: table,
    storage: {
      from: (bucket) => ({
        remove: async (paths) => {
          log.push(`${bucket}.remove`);
          const res = fail.remove && fail.remove(paths);
          if (res) return res;
          state.removed.push(...paths);
          return { data: [], error: null };
        },
      }),
    },
  };
  // Each run starts a quarter of an hour after the last one, as the schedule does.
  state.run = (opts) => purgeCirclePhotos(circlePhotoCalls(state.db), { now: () => (clock += 900000), ...opts });
  return state;
}
const photo = (n) => `0c0c0c0c-0000-4000-8000-000000000001/0f0f0f0f-0000-4000-8000-${String(n).padStart(12, '0')}.jpg`;
const paths = (s) => s.queue.map((r) => r.path);

test('queued circle photos are removed from the circle bucket, the row after the file', async () => {
  const s = fakeDb({ queue: [photo(1), photo(2)] });
  assert.deepEqual(await s.run(), { purged: 2, kept: 0, failed: 0 });
  assert.deepEqual(s.removed, [photo(1), photo(2)]);
  assert.deepEqual(paths(s), []);
  assert.equal(CIRCLE_BUCKET, 'circle-album');
  assert.deepEqual(s.log, ['circle_photo_purge_queue.select', 'circle_messages.select', 'circle-album.remove', 'circle_photo_purge_queue.delete']);
});

test('a photo a message uses stays, and so does its row', async () => {
  const s = fakeDb({ queue: [photo(1), photo(2)], messages: [photo(2)] });
  assert.deepEqual(await s.run(), { purged: 1, kept: 1, failed: 0 });
  assert.deepEqual(s.removed, [photo(1)]);
  assert.deepEqual(paths(s), [photo(2)]);
});

test('when the chat cannot be read, no photo is removed', async () => {
  for (const bad of [{ code: '42P01' }, { code: '57014' }, () => { throw new Error('network'); }, () => ({ data: null, error: null })]) {
    const s = fakeDb({ queue: [photo(1), photo(2)], fail: { 'circle_messages.select': bad } });
    assert.deepEqual(await s.run(), { purged: 0, kept: 0, failed: 2 });
    assert.deepEqual(s.removed, []);
    assert.equal(s.queue.length, 2);
  }
});

test('one bad file does not take its neighbours along, and never holds up the next page', async () => {
  const s = fakeDb({
    queue: [photo(1), photo(2), photo(3)],
    fail: { remove: (p) => (p.includes(photo(1)) ? { data: null, error: new Error('storage') } : null) },
  });
  assert.deepEqual(await s.run({ page: 2 }), { purged: 2, kept: 0, failed: 1 });
  assert.deepEqual(paths(s), [photo(1)]);
  const threw = fakeDb({ queue: [photo(1)], fail: { remove: () => { throw new Error('network'); } } });
  assert.deepEqual(await threw.run(), { purged: 0, kept: 0, failed: 1 });
  assert.equal(threw.queue.length, 1);
});

test('200 rows that stay do not block the rows behind them', async () => {
  const bad = Array.from({ length: 200 }, (_, i) => photo(i + 1));
  const good = Array.from({ length: 60 }, (_, i) => photo(i + 1001));
  const broken = fakeDb({
    queue: [...bad, ...good],
    fail: { remove: (p) => (p.some((x) => bad.includes(x)) ? { data: null, error: new Error('storage') } : null) },
  });
  assert.deepEqual(await broken.run(), { purged: 0, kept: 0, failed: 200 });
  // The rows behind go first now, then the bad ones get their next try.
  assert.equal((await broken.run()).purged, 60);
  assert.deepEqual([...broken.removed].sort(), [...good].sort());
  assert.deepEqual(paths(broken), bad);

  const used = fakeDb({ queue: [...bad, ...good], messages: bad });
  assert.deepEqual(await used.run(), { purged: 0, kept: 200, failed: 0 });
  assert.equal((await used.run()).purged, 60);
  assert.deepEqual(paths(used), bad);
});

test('a photo so many messages use that the answer is cut short stays, and its neighbours still go', async () => {
  const s = fakeDb({ queue: [photo(1), photo(2)], messages: Array(USED_LIMIT + 5).fill(photo(1)) });
  assert.deepEqual(await s.run(), { purged: 1, kept: 1, failed: 0 });
  assert.deepEqual(s.removed, [photo(2)]);
});

test('when a row cannot be moved back, the run stops instead of trying it again and again', async () => {
  const s = fakeDb({
    queue: [photo(1), photo(2), photo(3)], messages: [photo(1)],
    fail: { 'circle_photo_purge_queue.update': { code: '42501' } },
  });
  assert.deepEqual(await s.run({ page: 1 }), { purged: 0, kept: 1, failed: 0, code: 'move_back' });
  assert.deepEqual(s.removed, []);
});

test('a row that could not be dropped is found again by the next run', async () => {
  const fail = { 'circle_photo_purge_queue.delete': { code: '57014' } };
  const s = fakeDb({ queue: [photo(1)], fail });
  assert.deepEqual(await s.run(), { purged: 0, kept: 0, failed: 1 });
  delete fail['circle_photo_purge_queue.delete'];
  assert.deepEqual(await s.run(), { purged: 1, kept: 0, failed: 0 });
  assert.deepEqual(paths(s), []);
});

test('without 093 the circle step answers and stops, so the rest of the function goes on', async () => {
  for (const code of ['PGRST205', '42P01']) {
    const s = fakeDb({ fail: { 'circle_photo_purge_queue.select': { code } } });
    assert.deepEqual(await s.run(), { purged: 0, kept: 0, failed: 0, code: 'no_queue' });
    assert.deepEqual(s.log, ['circle_photo_purge_queue.select']);
  }
  const s = fakeDb({ fail: { 'circle_photo_purge_queue.select': () => { throw new Error('network'); } } });
  assert.deepEqual(await s.run(), { purged: 0, kept: 0, failed: 0, code: 'queue_read' });
});

test('one run takes a few pages and leaves the rest for the next', async () => {
  const s = fakeDb({ queue: Array.from({ length: 7 }, (_, i) => photo(i + 1)) });
  assert.deepEqual(await s.run({ page: 2, pages: 3 }), { purged: 6, kept: 0, failed: 0 });
  assert.deepEqual(paths(s), [photo(7)]);
  assert.deepEqual(await fakeDb().run(), { purged: 0, kept: 0, failed: 0 });
});

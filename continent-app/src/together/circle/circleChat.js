/**
 * circleChat.js, a group's one chat (K1, Friends round 5, comp v13 board I;
 * owner note 67i: one chat per group about everything, with hearts and a
 * shared album; migration 087).
 *
 *   a message  { id, circleId, author, createdAt, kind, body, photoPath,
 *                placeId, step }
 *              kind 'text' | 'photo' | 'proposal' (a place proposed in Waar,
 *              written by the database); step is where a moved note came
 *              from ('who' ... 'done'), else null
 *   hearts     { [messageId]: { n, mine } }
 *   the album  the photo messages, newest first; photos live in the private
 *              bucket circle-album at <circleId>/<uuid>.jpg and are shown
 *              through signed URLs
 *
 * 087 is written but the owner applies it. The first read of circle_messages
 * that answers PGRST205 or 42P01 (no such table) is remembered for the
 * session, and the chat runs on 086's notes instead: the notes are its
 * messages, a new message is a note at the step the chat was opened from
 * (else 'who'), and there is no album and no heart (mode 'notes'). Without
 * 086 either, the chat has nothing to read or write (mode 'none').
 *
 * This file holds no client of its own: createCircleChat takes one
 * (`getClient`), so the app passes Supabase, the ?friendsmock seam a memory
 * client (chatMock.js) and the tests a fake. The hooks are in useCircleChat.js.
 */

export const CHAT_PAGE = 30;
export const CHAT_MAX = 2000;
export const NOTE_MAX = 1000; // 086's circle_notes body
export const ALBUM_BUCKET = 'circle-album';
export const PHOTO_EDGE = 1600;
export const PHOTO_QUALITY = 0.82;
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024; // 087's bucket cap
export const NOTE_STEPS = ['who', 'when', 'where', 'trip', 'done'];
const URL_TTL_S = 3600;
const URL_SPARE_MS = 5 * 60 * 1000;

const COLS = 'id, circle_id, author, created_at, kind, body, photo_path, place_id, step';
const NOTE_COLS = 'id, circle_id, author, created_at, body, step';

/** A missing table: PostgREST's PGRST205, Postgres' 42P01, or the words. */
export function isMissingTable(err) {
  if (!err) return false;
  if (err.code === 'PGRST205' || err.code === '42P01') return true;
  return /relation .* does not exist|could not find the table/i.test(String(err.message || ''));
}

export function fromRow(r) {
  return {
    id: r.id, circleId: r.circle_id, author: r.author, createdAt: r.created_at, kind: r.kind || 'text',
    body: r.body ?? null, photoPath: r.photo_path ?? null, placeId: r.place_id ?? null, step: r.step ?? null,
  };
}

/** A note of 086 as a chat message: a text with its step. */
export function fromNote(r) {
  return {
    id: r.id, circleId: r.circle_id, author: r.author, createdAt: r.created_at, kind: 'text',
    body: r.body, photoPath: null, placeId: null, step: r.step || null,
  };
}

/** Where a message came from, for its label: a moved note's step, a card's Waar. */
export function originOf(m) {
  if (m?.kind === 'proposal') return 'where';
  return m?.step || null;
}

const dayOf = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * The chat drawn as runs (comp v13 I): messages oldest first become
 *   { type: 'day', key, day }                 when the local day changes
 *   { type: 'run', key, author, mine, origin, messages }
 * A run is one person's messages in a row, at most `gapMs` apart and from
 * one origin, so the name (and "bij Waar") shows once over it and the face
 * once beside its last bubble. A card always stands in its own run.
 */
export function groupMessages(messages, me, { gapMs = 10 * 60 * 1000 } = {}) {
  const out = [];
  let run = null;
  let day = '';
  for (const m of messages || []) {
    const d = dayOf(m.createdAt);
    if (d !== day) {
      day = d;
      out.push({ type: 'day', key: `day-${d}`, day: d });
      run = null;
    }
    const origin = originOf(m);
    const t = Date.parse(m.createdAt);
    const joins = run && run.author === m.author && run.origin === origin && m.kind !== 'proposal'
      && run.messages[run.messages.length - 1].kind !== 'proposal'
      && Number.isFinite(t) && t - run.last <= gapMs;
    if (joins) {
      run.messages.push(m);
      run.last = t;
    } else {
      run = { type: 'run', key: `run-${m.id}`, author: m.author, mine: m.author === me, origin, messages: [m], last: t };
      out.push(run);
    }
  }
  return out.map((x) => {
    if (x.type !== 'run') return x;
    const { last, ...rest } = x; // eslint-disable-line no-unused-vars -- only for joining
    return rest;
  });
}

// ---------------------------------------------------------------- unread

export const SEEN_KEY = 'viantra.circleChat.seen.v1';

function seenAll(storage) {
  try { return JSON.parse(storage?.getItem(SEEN_KEY) || '{}') || {}; } catch { return {}; }
}

/** The last time this device saw the group's chat (a message's own time), or ''. */
export function readSeen(storage, circleId) {
  return String(seenAll(storage)[circleId] || '');
}

/** Moves the seen time forward only, so an older page never makes old news unread. */
export function writeSeen(storage, circleId, iso) {
  if (!circleId || !iso) return false;
  const all = seenAll(storage);
  if (all[circleId] && Date.parse(all[circleId]) >= Date.parse(iso)) return false;
  all[circleId] = iso;
  try { storage?.setItem(SEEN_KEY, JSON.stringify(all)); } catch { /* private mode: nothing kept */ }
  return true;
}

/** Messages from others after `seenIso` (all of them when never seen). */
export function countUnread(messages, me, seenIso) {
  const since = seenIso ? Date.parse(seenIso) : -Infinity;
  return (messages || []).filter((m) => m.author !== me && Date.parse(m.createdAt) > since).length;
}

/** The size a photo is drawn at so its long edge is at most `edge`. */
export function fitWithin(w, h, edge = PHOTO_EDGE) {
  const scale = Math.min(1, edge / Math.max(w || 1, h || 1));
  return { w: Math.max(1, Math.round((w || 1) * scale)), h: Math.max(1, Math.round((h || 1) * scale)) };
}

/**
 * A phone photo as a JPEG Blob of about 1600 px on its long edge (browser
 * only). It turns the way the camera held it, and steps down once more when
 * it would still pass the bucket's 3 MB.
 */
export async function compressPhoto(file, { edge = PHOTO_EDGE, quality = PHOTO_QUALITY } = {}) {
  const draw = async (src, e, q) => {
    const { w, h } = fitWithin(src.width, src.height, e);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(src, 0, 0, w, h);
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', q));
  };
  let src;
  if (typeof createImageBitmap === 'function') {
    src = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } else {
    src = await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }
  let blob = await draw(src, edge, quality);
  if (blob.size > PHOTO_MAX_BYTES) blob = await draw(src, Math.round(edge * 0.75), 0.72);
  src.close?.();
  if (blob.size > PHOTO_MAX_BYTES) throw new Error('too_big');
  return blob;
}

// ---------------------------------------------------------------- the data

const uuid = () => globalThis.crypto.randomUUID();

/**
 * One chat client. `getClient()` resolves a Supabase client (or a stand-in
 * with the same calls), or null when accounts are off.
 */
export function createCircleChat({ getClient, newId = uuid, now = () => Date.now() } = {}) {
  // 087 live? null until the first read answers; then true or false for the session.
  let has087 = null;
  let has086 = null;
  const urls = new Map(); // photo path -> { url, until }

  const client = async () => {
    const db = await getClient();
    if (!db) throw new Error('offline');
    return db;
  };

  const page = (q, before) => {
    let x = q;
    if (before) x = x.lt('created_at', before);
    return x.order('created_at', { ascending: false }).limit(CHAT_PAGE + 1);
  };

  async function loadNotes(db, circleId, before) {
    if (has086 === false) return { mode: 'none', messages: [], hasMore: false, hearts: {} };
    const { data, error } = await page(db.from('circle_notes').select(NOTE_COLS).eq('circle_id', circleId), before);
    if (error) {
      if (isMissingTable(error)) { has086 = false; return { mode: 'none', messages: [], hasMore: false, hearts: {} }; }
      throw error;
    }
    has086 = true;
    const rows = data || [];
    return { mode: 'notes', messages: rows.slice(0, CHAT_PAGE).map(fromNote).reverse(), hasMore: rows.length > CHAT_PAGE, hearts: {} };
  }

  async function heartsOf(db, ids, me) {
    if (!ids.length) return {};
    const { data, error } = await db.from('circle_reactions').select('message_id, user_id').in('message_id', ids);
    if (error) throw error;
    const out = {};
    for (const r of data || []) {
      const h = out[r.message_id] || (out[r.message_id] = { n: 0, mine: false });
      h.n += 1;
      if (r.user_id === me) h.mine = true;
    }
    return out;
  }

  return {
    /** 'chat' (087), 'notes' (086 only), 'none', or null before the first read. */
    mode() {
      if (has087) return 'chat';
      if (has087 === false) return has086 === false ? 'none' : (has086 ? 'notes' : null);
      return null;
    },

    /** One page, newest first from the server, handed back oldest first:
     *  -> { mode, messages, hasMore, hearts }. `before` pages back. */
    async load(circleId, { me = '', before = '' } = {}) {
      const db = await client();
      if (has087 === false) return loadNotes(db, circleId, before);
      const { data, error } = await page(db.from('circle_messages').select(COLS).eq('circle_id', circleId), before);
      if (error) {
        if (isMissingTable(error)) { has087 = false; return loadNotes(db, circleId, before); }
        throw error;
      }
      has087 = true;
      const rows = data || [];
      const messages = rows.slice(0, CHAT_PAGE).map(fromRow).reverse();
      return { mode: 'chat', messages, hasMore: rows.length > CHAT_PAGE, hearts: await heartsOf(db, messages.map((m) => m.id), me) };
    },

    /** Sends a text; in notes mode it is a note at `step` (else 'who'). -> the message. */
    async sendText(circleId, body, { step = '' } = {}) {
      const text = String(body || '').trim();
      const db = await client();
      if (has087 === null) await this.load(circleId);
      if (has087) {
        if (!text || text.length > CHAT_MAX) throw new Error('bad_body');
        const { data, error } = await db.from('circle_messages').insert({ circle_id: circleId, kind: 'text', body: text }).select(COLS).single();
        if (error) throw error;
        return fromRow(data);
      }
      if (has086 === false) throw new Error('no_chat');
      if (!text || text.length > NOTE_MAX) throw new Error('bad_body');
      const at = NOTE_STEPS.includes(step) ? step : 'who';
      const { data, error } = await db.from('circle_notes').insert({ circle_id: circleId, step: at, body: text }).select(NOTE_COLS).single();
      if (error) throw error;
      return fromNote(data);
    },

    /** Uploads a compressed JPEG into the group's folder and posts it. -> the message. */
    async sendPhoto(circleId, blob) {
      if (!has087) throw new Error('no_album');
      if (!blob || blob.size > PHOTO_MAX_BYTES) throw new Error('too_big');
      const db = await client();
      const path = `${circleId}/${newId()}.jpg`;
      const bucket = db.storage.from(ALBUM_BUCKET);
      const up = await bucket.upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '3600' });
      if (up.error) throw up.error;
      const { data, error } = await db.from('circle_messages').insert({ circle_id: circleId, kind: 'photo', photo_path: path }).select(COLS).single();
      if (error) {
        // The row did not go in: take the file back, so no photo hangs loose.
        await bucket.remove([path]).catch(() => {});
        throw error;
      }
      return fromRow(data);
    },

    async heart(messageId) {
      if (!has087) throw new Error('no_hearts');
      const db = await client();
      const { error } = await db.from('circle_reactions').insert({ message_id: messageId, kind: 'heart' });
      if (error && error.code !== '23505') throw error; // already given: the same end state
    },

    async unheart(messageId, me) {
      if (!has087) throw new Error('no_hearts');
      const db = await client();
      const { error } = await db.from('circle_reactions').delete().eq('message_id', messageId).eq('user_id', me);
      if (error) throw error;
    },

    /** Deletes your own message (a photo takes its file along; a card never goes). */
    async remove(m) {
      if (!m || m.kind === 'proposal') throw new Error('not_yours');
      const db = await client();
      if (has087) {
        const { error } = await db.from('circle_messages').delete().eq('id', m.id);
        if (error) throw error;
        if (m.kind === 'photo' && m.photoPath) {
          await db.storage.from(ALBUM_BUCKET).remove([m.photoPath]).catch(() => {});
          urls.delete(m.photoPath);
        }
        return;
      }
      const { error } = await db.from('circle_notes').delete().eq('id', m.id);
      if (error) throw error;
    },

    /** The album: -> { count, photos } (newest first), or nothing outside chat mode. */
    async album(circleId, { limit = 60 } = {}) {
      if (!has087) return { count: 0, photos: [] };
      const db = await client();
      const { data, error, count } = await db.from('circle_messages').select(COLS, { count: 'exact' })
        .eq('circle_id', circleId).eq('kind', 'photo').order('created_at', { ascending: false }).limit(limit);
      if (error) throw error;
      const photos = (data || []).map(fromRow);
      return { count: Number.isFinite(count) ? count : photos.length, photos };
    },

    /** Signed URLs for photo paths, kept until five minutes before they end. -> { [path]: url } */
    async signedUrls(paths) {
      const out = {};
      const need = [];
      for (const p of new Set((paths || []).filter(Boolean))) {
        const hit = urls.get(p);
        if (hit && hit.until - URL_SPARE_MS > now()) out[p] = hit.url;
        else need.push(p);
      }
      if (need.length) {
        const db = await client();
        const { data, error } = await db.storage.from(ALBUM_BUCKET).createSignedUrls(need, URL_TTL_S);
        if (error) throw error;
        for (const r of data || []) {
          if (!r?.signedUrl || r.error) continue;
          urls.set(r.path, { url: r.signedUrl, until: now() + URL_TTL_S * 1000 });
          out[r.path] = r.signedUrl;
        }
      }
      return out;
    },

    /** Messages (or notes) from others after `seenIso`. -> a count, 0 when there is no chat. */
    async unreadCount(circleId, me, seenIso = '') {
      if (!circleId || !me) return 0;
      const db = await client();
      const count = async (table) => {
        let q = db.from(table).select('id', { count: 'exact', head: true }).eq('circle_id', circleId).neq('author', me);
        if (seenIso) q = q.gt('created_at', seenIso);
        return q;
      };
      if (has087 !== false) {
        const { count: n, error } = await count('circle_messages');
        if (!error) { has087 = true; return n || 0; }
        if (!isMissingTable(error)) throw error;
        has087 = false;
      }
      if (has086 === false) return 0;
      const { count: n, error } = await count('circle_notes');
      if (error) {
        if (isMissingTable(error)) { has086 = false; return 0; }
        throw error;
      }
      has086 = true;
      return n || 0;
    },
  };
}

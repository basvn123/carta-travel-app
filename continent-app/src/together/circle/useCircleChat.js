/**
 * useCircleChat.js, the hooks of a group's chat (K1, Friends round 5, lane C;
 * the data is circleChat.js). The project has no Supabase realtime anywhere,
 * so an open chat reads again when the window gets focus back, when the tab
 * shows again, and after you send.
 *
 *   useCircleChat(circleId, me)  the open chat: messages (oldest first),
 *                                hearts, the album and its signed URLs, and
 *                                the actions; marks the chat seen
 *   useCircleUnread(circleId)    what came in from others since this device
 *                                last saw the chat (for lanes H and T: the
 *                                hub's Chat button and a step's chat icon)
 *   openCircleChat(onView, id, from)  opens the chat and remembers where from,
 *                                so its back returns there
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabase } from '../../lib/supabaseClient.js';
import { FRIENDS_MOCK, IS_FRIENDS_MOCK, MOCK_ME } from '../friendsMock.js';
import { useTogether } from '../useTogether.js';
import { createCircleChat, compressPhoto, readSeen, writeSeen } from './circleChat.js';
import { createMemoryClient, mockChatSeed } from './chatMock.js';

let mockClient = null;
const memory = () => {
  if (!mockClient) mockClient = createMemoryClient({ me: MOCK_ME, ...mockChatSeed(FRIENDS_MOCK, MOCK_ME) });
  return mockClient;
};

export const chatApi = createCircleChat({ getClient: IS_FRIENDS_MOCK ? async () => memory() : getSupabase });

const SEEN_EVENT = 'viantra:circle-chat-seen';
const store = () => { try { return window.localStorage; } catch { return null; } };

// Where the chat was opened from, per group: a view name ('circlehub',
// 'circlevote', ...). Kept for the session only; a reload onto the chat goes
// back to the group's page.
const cameFrom = new Map();

export function openCircleChat(onView, circleId, from = 'circlehub') {
  cameFrom.set(circleId, from || 'circlehub');
  onView('circlechat', circleId);
}

export function chatOrigin(circleId) {
  return cameFrom.get(circleId) || 'circlehub';
}

function markSeen(circleId, messages) {
  const last = messages[messages.length - 1];
  if (!last) return;
  if (writeSeen(store(), circleId, last.createdAt)) {
    window.dispatchEvent(new CustomEvent(SEEN_EVENT, { detail: { circleId } }));
  }
}

// Reads again when the window comes back (focus or the tab shows).
function useOnReturn(fn, on = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!on) return undefined;
    const go = () => { if (document.visibilityState !== 'hidden') ref.current(); };
    window.addEventListener('focus', go);
    document.addEventListener('visibilitychange', go);
    return () => {
      window.removeEventListener('focus', go);
      document.removeEventListener('visibilitychange', go);
    };
  }, [on]);
}

const EMPTY = { status: 'loading', mode: null, messages: [], hasMore: false, hearts: {}, album: { count: 0, photos: [] }, urls: {} };

export function useCircleChat(circleId, me) {
  const [st, setSt] = useState(EMPTY);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const put = useCallback((fn) => { if (live.current) setSt(fn); }, []);

  const withUrls = useCallback(async (paths) => {
    if (!paths.length) return;
    try {
      const got = await chatApi.signedUrls(paths);
      put((cur) => ({ ...cur, urls: { ...cur.urls, ...got } }));
    } catch { /* a photo without its URL draws its sand tile */ }
  }, [put]);

  const loadAlbum = useCallback(async () => {
    try {
      const album = await chatApi.album(circleId);
      put((cur) => ({ ...cur, album }));
      withUrls(album.photos.slice(0, 12).map((p) => p.photoPath));
    } catch { /* the strip stays as it was */ }
  }, [circleId, put, withUrls]);

  // The newest page; messages older than it that were already paged in stay.
  const refresh = useCallback(async () => {
    if (!circleId) return;
    try {
      const r = await chatApi.load(circleId, { me });
      put((cur) => {
        const oldest = r.messages[0]?.createdAt;
        const kept = oldest ? cur.messages.filter((m) => Date.parse(m.createdAt) < Date.parse(oldest)) : [];
        return {
          ...cur, status: 'ready', mode: r.mode, messages: [...kept, ...r.messages],
          hasMore: kept.length ? cur.hasMore : r.hasMore, hearts: { ...cur.hearts, ...r.hearts },
        };
      });
      markSeen(circleId, r.messages);
      withUrls(r.messages.filter((m) => m.kind === 'photo').map((m) => m.photoPath));
      if (r.mode === 'chat') loadAlbum();
    } catch {
      put((cur) => ({ ...cur, status: cur.status === 'ready' ? 'ready' : 'failed' }));
    }
  }, [circleId, me, put, withUrls, loadAlbum]);

  useEffect(() => { setSt(EMPTY); refresh(); }, [refresh]);
  useOnReturn(refresh, !!circleId);

  const loadOlder = useCallback(async () => {
    const first = st.messages[0];
    if (!first) return;
    const r = await chatApi.load(circleId, { me, before: first.createdAt });
    put((cur) => ({ ...cur, messages: [...r.messages, ...cur.messages], hasMore: r.hasMore, hearts: { ...cur.hearts, ...r.hearts } }));
    withUrls(r.messages.filter((m) => m.kind === 'photo').map((m) => m.photoPath));
  }, [circleId, me, st.messages, put, withUrls]);

  const sendText = useCallback(async (body, step) => {
    const m = await chatApi.sendText(circleId, body, { step });
    put((cur) => ({ ...cur, messages: [...cur.messages.filter((x) => x.id !== m.id), m] }));
    markSeen(circleId, [m]);
    refresh();
    return m;
  }, [circleId, put, refresh]);

  const sendPhoto = useCallback(async (file) => {
    const blob = await compressPhoto(file);
    const m = await chatApi.sendPhoto(circleId, blob);
    put((cur) => ({ ...cur, messages: [...cur.messages.filter((x) => x.id !== m.id), m] }));
    markSeen(circleId, [m]);
    refresh();
    return m;
  }, [circleId, put, refresh]);

  // A heart shows at once and goes back if the call fails.
  const toggleHeart = useCallback(async (m) => {
    const had = st.hearts[m.id] || { n: 0, mine: false };
    const next = had.mine ? { n: Math.max(0, had.n - 1), mine: false } : { n: had.n + 1, mine: true };
    put((cur) => ({ ...cur, hearts: { ...cur.hearts, [m.id]: next } }));
    try {
      if (had.mine) await chatApi.unheart(m.id, me);
      else await chatApi.heart(m.id);
      return !had.mine;
    } catch (err) {
      put((cur) => ({ ...cur, hearts: { ...cur.hearts, [m.id]: had } }));
      throw err;
    }
  }, [st.hearts, me, put]);

  const remove = useCallback(async (m) => {
    put((cur) => ({ ...cur, messages: cur.messages.filter((x) => x.id !== m.id) }));
    try {
      await chatApi.remove(m);
      if (m.kind === 'photo') loadAlbum();
    } catch (err) {
      put((cur) => ({ ...cur, messages: [...cur.messages, m].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)) }));
      throw err;
    }
  }, [put, loadAlbum]);

  // The whole album for its grid (the strip shows the newest few).
  const openAlbum = useCallback(async () => {
    withUrls(st.album.photos.map((p) => p.photoPath));
  }, [st.album.photos, withUrls]);

  return { ...st, refresh, loadOlder, sendText, sendPhoto, toggleHeart, remove, openAlbum };
}

/** The number of messages from others since this device last saw the group's chat. */
export function useCircleUnread(circleId) {
  const s = useTogether();
  const me = s.userId;
  const [n, setN] = useState(0);
  const count = useCallback(async () => {
    if (!circleId || !me) { setN(0); return; }
    try { setN(await chatApi.unreadCount(circleId, me, readSeen(store(), circleId))); } catch { /* keep the last count */ }
  }, [circleId, me]);
  useEffect(() => { count(); }, [count]);
  useOnReturn(count, !!circleId);
  useEffect(() => {
    const on = (e) => { if (!e.detail?.circleId || e.detail.circleId === circleId) count(); };
    window.addEventListener(SEEN_EVENT, on);
    return () => window.removeEventListener(SEEN_EVENT, on);
  }, [circleId, count]);
  return n;
}

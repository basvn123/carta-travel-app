import React from 'react';
import { useAuth } from '../../auth/AuthContext.jsx';
import { fetchAskChats, upsertAskChat, deleteAskChat, missingTable } from '../../auth/askChatCloud.js';
import { loadChats, saveChats, upsertChat, removeChat, mergeChats } from '../../lib/ask/sessions.js';

/**
 * The chats of this device and, signed in, of the account (T570, T575). On
 * the first look the two are merged (the first sign-in sends the device's
 * up); a change goes up a moment after the turn settles; a missing table
 * turns the cloud off for this visit, quietly. The thread in hand is
 * remembered for this tab, so a reload comes back to it.
 *
 *   useChats() -> { chats, chat, chatRef, setChat, keep, remove }
 */
const HERE = 'carta.ask.here';
const readHere = () => { try { return window.sessionStorage.getItem(HERE) || ''; } catch { return ''; } };
const writeHere = (id) => {
  try {
    if (id) window.sessionStorage.setItem(HERE, id);
    else window.sessionStorage.removeItem(HERE);
  } catch { /* private mode */ }
};
const lastHere = () => { const id = readHere(); return (id && loadChats().find((c) => c.id === id)) || null; };

export function useChats() {
  const [chats, setChats] = React.useState(() => loadChats());
  const [chat, setChatState] = React.useState(lastHere);
  const chatRef = React.useRef(chat);
  const setChat = React.useCallback((next) => {
    chatRef.current = next;
    writeHere(next?.id || '');
    setChatState(next);
  }, []);
  const { user } = useAuth();
  const userId = user?.id || null;
  const cloud = React.useRef({ on: false, timers: new Map() });
  const fail = React.useCallback((err) => { if (missingTable(err)) cloud.current.on = false; }, []);

  const sendUp = React.useCallback((c) => {
    if (!cloud.current.on || !userId) return;
    const { timers } = cloud.current;
    clearTimeout(timers.get(c.id)?.timer);
    timers.set(c.id, {
      chat: c,
      timer: setTimeout(() => {
        timers.delete(c.id);
        if (cloud.current.on) upsertAskChat(userId, c).catch(fail);
      }, 1500),
    });
  }, [userId, fail]);

  React.useEffect(() => {
    const state = cloud.current;
    state.on = !!userId;
    if (!userId) return undefined;
    let live = true;
    fetchAskChats(userId).then((rows) => {
      if (!live) return;
      const { list, upload } = mergeChats(loadChats(), rows);
      saveChats(list);
      setChats(list);
      for (const c of upload) upsertAskChat(userId, c).catch(fail);
    }).catch(fail);
    // Leaving sends what is still waiting, rather than dropping it. The chat
    // stays mounted now, so the page itself going away counts too.
    const flush = () => {
      state.timers.forEach(({ chat: c, timer }) => {
        clearTimeout(timer);
        if (state.on) upsertAskChat(userId, c).catch(() => {});
      });
      state.timers.clear();
    };
    window.addEventListener('pagehide', flush);
    return () => {
      live = false;
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [userId, fail]);

  // Show a chat and keep it in the list on this device (and the account).
  const keep = React.useCallback((next) => {
    setChat(next);
    const out = upsertChat(loadChats(), next);
    saveChats(out);
    setChats(out);
    sendUp(next);
  }, [setChat, sendUp]);

  const remove = React.useCallback((id) => {
    const out = removeChat(loadChats(), id);
    saveChats(out);
    setChats(out);
    if (chatRef.current?.id === id) setChat(null);
    const { timers, on } = cloud.current;
    clearTimeout(timers.get(id)?.timer);
    timers.delete(id);
    if (on && userId) deleteAskChat(userId, id).catch(fail);
  }, [setChat, userId, fail]);

  return { chats, chat, chatRef, setChat, keep, remove };
}

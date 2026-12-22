/*
 * What the traveller is looking at, for the guide (K1, Explore's final
 * round): a page says which place it shows, the front says which kind and
 * how its map stands, and the guide's button and chat read it.
 *
 *   useAskSubject({ kind, id, name, photo, cc })   on a page; cleared on leave
 *   setAskScene({ map, lifted, photo })            the front's map, a page's full photo
 *   useAskContext() -> { subject, map, lifted, photo }
 */
import React, { useSyncExternalStore } from 'react';

let state = { subject: null, map: false, lifted: false, photo: false };
const subs = new Set();
const set = (next) => { state = { ...state, ...next }; subs.forEach((f) => f()); };

export const setAskScene = (scene) => set(scene);
export const askContextState = () => state;
export function useAskContext() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}
export function useAskSubject(subject) {
  const { kind = '', id = '', name = '', photo = '', cc = '' } = subject || {};
  React.useEffect(() => {
    if (!id) return undefined;
    const mine = { kind, id, name, photo, cc };
    set({ subject: mine });
    return () => { if (state.subject === mine) set({ subject: null, photo: false }); };
  }, [kind, id, name, photo, cc]);
}

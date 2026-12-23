/*
 * What the traveller is looking at, for the guide (K1, Explore's final
 * round): a page says which place it shows, the front says which kind and
 * how its map stands, and the guide's button and chat read it.
 *
 *   useAskSubject({ kind, id, name, photo, cc, photos })   on a page; cleared on leave
 *       kind: place | trail | beach | lake | mountain | cycle | country | region
 *   setAskScene({ kind, map, lifted, photo })      the front's kind and map, a
 *       page's full photo
 *   setAskDoors({ ... })   the app's own openers, handed over once by the
 *       guide button's host (shell/AppOverlays.jsx)
 *   useAskContext() -> { subject, kind, map, lifted, photo, doors }
 */
import React, { useSyncExternalStore } from 'react';

let state = { subject: null, kind: 'places', map: false, lifted: false, photo: false, doors: {} };
const subs = new Set();
const set = (next) => {
  if (Object.keys(next).every((k) => state[k] === next[k])) return;
  state = { ...state, ...next };
  subs.forEach((f) => f());
};

export const setAskScene = (scene) => set(scene);
export const setAskDoors = (doors) => set({ doors });
export const askContextState = () => state;
export function useAskContext() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}
/** Pages can stand over each other (a place over its country): the last one
 *  to open is what the guide talks about, and leaving it hands the word back. */
const stack = [];
export function useAskSubject(subject) {
  const { kind = '', id = '', name = '', photo = '', cc = '', photos = null } = subject || {};
  const shots = (photos || []).map((p) => (typeof p === 'string' ? p : p?.url)).filter(Boolean).slice(0, 4).join('\n');
  React.useEffect(() => {
    if (!id) return undefined;
    const mine = { kind, id: String(id), name, photo, cc, photos: shots ? shots.split('\n') : [] };
    stack.push(mine);
    set({ subject: mine });
    return () => {
      stack.splice(stack.indexOf(mine), 1);
      set({ subject: stack[stack.length - 1] || null, photo: false });
    };
  }, [kind, id, name, photo, cc, shots]);
}

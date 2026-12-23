/**
 * tripStyleDoor.js (K1, reel tabs v2, checkpoint D1): while a Plan question
 * is on screen, a style picked in the Style Studio is for this trip (held,
 * with Keep and Undo), not a switch of the app's style. The question flow
 * sets the door while it shows a question and clears it when it leaves; the
 * Studio asks for it on a card tap. With no door set the Studio switches the
 * app's style, as everywhere else.
 *
 *   door   { styleId, pick(id) } | null
 */
let door = null;
const listeners = new Set();

export function setTripStyleDoor(next) {
  door = next || null;
  listeners.forEach((fn) => fn());
}

export function tripStyleDoor() {
  return door;
}

/** For useSyncExternalStore: the Studio redraws its chosen card when the door changes. */
export function subscribeTripStyleDoor(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

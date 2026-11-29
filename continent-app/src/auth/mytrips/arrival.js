// K1: My trips' one staged arrival (handoff "Motion"). It plays when the
// traveller opens My trips from its tab, once a session, and never at first
// paint or on a deep link: both verify scripts fail on an animation at first
// paint, and a page that loads straight onto My trips should simply be there.
//
// "Opened from its tab": App's openSaved (the nav tab and the doors that
// call it) marks the next mount. The boot route (a deep link, a reload)
// never marks it, so the panel is simply there.

export const ARRIVAL_KEY = 'carta.mtArrived';

let marked = false;

/** App calls this when the traveller opens My trips from its tab. */
export function markArrival() { marked = true; }

/** Decide once, at mount; consumes the mark. Pass the environment in for tests. */
export function shouldArrive(env = globalThis) {
  const fromTab = marked;
  marked = false;
  try {
    if (!fromTab) return false;
    if (env.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return false;
    const store = env.sessionStorage;
    if (!store || store.getItem(ARRIVAL_KEY)) return false;
    store.setItem(ARRIVAL_KEY, '1');
    return true;
  } catch {
    // Storage blocked (private mode, sandboxed frame): no arrival, never an error.
    return false;
  }
}

/** How long the arrival class stays on: the longest part plus its delay. */
export const ARRIVAL_MS = 1600;

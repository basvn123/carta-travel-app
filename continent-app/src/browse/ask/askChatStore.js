/*
 * One Ask Viantra chat for the whole app (T574; K1, Explore's final round).
 * Explore hosts it (it holds the catalogue the answers read, and it is
 * mounted from the start); the guide's button and any other door open it.
 *
 *   openAskChat(opener?, seed?)   open, remembering the door for focus
 *   closeAskChat({ then })        close; focus goes back to that door
 *   hideAskChat()                 step aside for a page that opens over it:
 *                                 Back returns to the chat
 *   useAskChat() -> { open, seed, n, how }   how it came or goes:
 *       grow | back | shrink | aside
 *
 * The chat is a step of its own in the history. Opening it, then pressing
 * Back, closes the chat and leaves the screen under it alone: that one step
 * is swallowed here, before App reads it, since App rebuilds the screen of
 * every step it sees. A place opened from the chat stands above the chat's
 * step, so Back from the place lands on the chat again, with its thread as
 * it was.
 */
import { useSyncExternalStore } from 'react';
import { closeSettings } from '../settings/settingsSheetStore.js';

let state = { open: false, seed: null, n: 0, how: 'grow' };
let opener = null;
/** The step this chat pushed: its id, and the screen it was opened on. */
let step = null;
let after = null;
const subs = new Set();
const emit = () => subs.forEach((f) => f());
const hasWindow = typeof window !== 'undefined' && typeof window.addEventListener === 'function';

/** Which screen a history entry shows. The search is left out: a filter
 *  rewrites it in place and the screen stays the same. */
function screenNow() {
  const rest = { ...(window.history.state || {}) };
  delete rest.cartaAsk;
  delete rest.cartaAskAt;
  return `${window.location.pathname}${window.location.hash}|${JSON.stringify(rest)}`;
}
const onOwnStep = () => {
  const s = window.history.state;
  return !!(step && s?.cartaAsk === step.id && s.cartaAskAt === screenNow());
};
/** The chat covers the screen on a phone and stands beside it from there up. */
const covers = () => window.matchMedia('(max-width: 699px)').matches;

function pushStep() {
  if (!hasWindow || onOwnStep()) return;
  try {
    const screen = screenNow();
    step = { id: `a${Date.now().toString(36)}`, screen, done: false };
    window.history.pushState({ ...(window.history.state || {}), cartaAsk: step.id, cartaAskAt: screen }, '', window.location.href);
  } catch { step = null; /* sandboxed: the chat still opens */ }
}

function shut(restoreFocus, how = 'shrink') {
  state = { ...state, open: false, how };
  emit();
  const back = opener;
  opener = null;
  if (restoreFocus && back?.isConnected) requestAnimationFrame(() => back.focus({ preventScroll: true }));
}
const runAfter = () => { const f = after; after = null; f?.(); };

if (hasWindow) {
  window.addEventListener('popstate', (e) => {
    if (!step) return;
    const has = window.history.state?.cartaAsk === step.id;
    const own = onOwnStep();
    if (state.open) {
      if (!has) {
        const same = screenNow() === step.screen;
        step = null;
        shut(true);
        if (same) { e.stopImmediatePropagation(); runAfter(); }
      } else if (!own && covers()) {
        // Forward, onto the place that was opened from the chat.
        shut(false, 'aside');
      }
      return;
    }
    if (own && !step.done) {
      state = { ...state, open: true, seed: null, how: 'back' };
      emit();
    } else if (!has && screenNow() === step.screen) {
      // The step the close button walked back over.
      step = null;
      e.stopImmediatePropagation();
      runAfter();
    }
  }, true);
}

export function openAskChat(from = null, seed = null) {
  opener = from || (typeof document !== 'undefined' ? document.activeElement : null);
  closeSettings();
  if (!state.open) {
    if (step?.done) step = null;
    pushStep();
  }
  // A seed is asked once: a door that opens the chat again carries none.
  state = { open: true, seed: seed?.text ? seed : null, n: state.n + 1, how: 'grow' };
  emit();
}

/** `restoreFocus: false` when another panel takes Ask's place and moves
 *  focus itself (Settings opening). `then` runs once the chat's own step is
 *  gone, for a door that changes the screen under it. */
export function closeAskChat({ restoreFocus = true, then = null } = {}) {
  if (!state.open) { then?.(); return; }
  if (hasWindow && onOwnStep()) {
    after = then;
    step.done = true;
    shut(restoreFocus);
    window.history.back();
    return;
  }
  // Another screen's step stands on top: leave the history alone, and let
  // the chat's step pass later without opening it again.
  if (step) step.done = true;
  shut(restoreFocus);
  then?.();
}

/** A page opens over the chat: it steps aside and keeps its step, so Back
 *  returns to it. */
export function hideAskChat() {
  if (state.open) shut(false, 'aside');
}

/** Whether the chat is open, for code outside React (tests). */
export function askChatState() {
  return state;
}

export function useAskChat() {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => subs.delete(f); },
    () => state,
    () => state,
  );
}

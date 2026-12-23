/**
 * Delayed commit for Friends' one delete pattern (K1, build plan section 3):
 * decline, remove, cancel a request, delete a cost or a payment, remove a
 * proposal. None of these calls can be reversed (the member row is deleted,
 * a cost is a hard delete), so Undo is real only if the call has not run
 * yet: the item hides at once, the dark line shows, and the call runs when
 * the line ends, when another item is held, or when the page goes away.
 * A failed call brings the item back with the failed line. In example mode
 * (`send: false`) nothing is ever sent; the item just stays hidden.
 *
 * Pure (timers injected) so node can test it; `usePending.js` is the React
 * side that flushes on pagehide, on hidden and on unmount.
 */
export const PENDING_MS = 6000;

export function createPending({
  ms = PENDING_MS,
  setTimer = (fn, t) => setTimeout(fn, t),
  clearTimer = (id) => clearTimeout(id),
  onChange = () => {},
  send = true,
} = {}) {
  let hidden = new Set();
  let line = null; // { key, text, failed }
  let held = null; // { key, run, failText }
  let timer = null;

  const emit = () => onChange({ hidden: new Set(hidden), line });
  const stop = () => { if (timer !== null) clearTimer(timer); timer = null; };

  // Runs the held call now. Resolves when it has settled, so a caller (and
  // the test) can wait for the failure path.
  function flush() {
    stop();
    const h = held;
    held = null;
    if (!h) return Promise.resolve();
    if (line && line.key === h.key && !line.failed) line = null;
    emit();
    if (!send) return Promise.resolve();
    let out;
    try { out = Promise.resolve(h.run()); } catch (e) { out = Promise.reject(e); }
    return out.then(() => {}, () => {
      hidden.delete(h.key);
      line = { key: h.key, text: h.failText, failed: true };
      emit();
    });
  }

  function hold(key, run, text, failText = '') {
    // A second hold commits the first: one line, one pending call.
    const before = held ? flush() : Promise.resolve();
    hidden = new Set(hidden).add(key);
    held = { key, run, failText };
    line = { key, text, failed: false };
    timer = setTimer(() => { flush(); }, ms);
    emit();
    return before;
  }

  function undo() {
    if (!held) return;
    stop();
    hidden.delete(held.key);
    held = null;
    line = null;
    emit();
  }

  function dismiss() {
    // The failed line closes; a pending one commits.
    if (held) return flush();
    line = null;
    emit();
    return Promise.resolve();
  }

  return {
    hold, undo, flush, dismiss,
    isHidden: (key) => hidden.has(key),
    snapshot: () => ({ hidden: new Set(hidden), line }),
  };
}

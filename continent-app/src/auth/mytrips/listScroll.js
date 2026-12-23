/**
 * Where the My trips list stood when a trip on it opened (K1, trip overview,
 * decision 2026-12-10): the trip opens as a Reizen layer, which closes the
 * list, and Back from the trip lands on the list at the same spot. Kept in
 * memory for this page load only; any other dock place forgets it, so My
 * trips opened later starts at its top as before.
 */
let kept = null;

const panelOf = () => (typeof document === 'undefined' ? null : document.querySelector('.saved-trips-panel'));

/** Note the list's scroll, just before a trip on it opens. */
export function keepListScroll() {
  try {
    const p = panelOf();
    if (!p) return;
    kept = { panel: p.scrollTop, page: (document.scrollingElement || document.documentElement).scrollTop };
  } catch { kept = null; }
}

/** Forget it (a dock place other than the trip layer was chosen). */
export function dropListScroll() { kept = null; }

/**
 * Put the list back where it stood, once, when it mounts again. The list may
 * still be filling (an account's trips load after the first paint), so it
 * tries for a short while until the page is tall enough.
 */
export function restoreListScroll() {
  const k = kept;
  kept = null;
  if (!k || typeof window === 'undefined') return;
  const want = Math.max(k.panel, k.page);
  if (!want) return;
  const until = Date.now() + 1500;
  const step = () => {
    const p = panelOf();
    const se = document.scrollingElement || document.documentElement;
    if (p && k.panel) p.scrollTop = k.panel;
    if (k.page) se.scrollTop = k.page;
    const at = Math.max(p?.scrollTop || 0, se.scrollTop || 0);
    if (Math.abs(at - want) > 2 && Date.now() < until) window.requestAnimationFrame(step);
  };
  window.requestAnimationFrame(step);
}

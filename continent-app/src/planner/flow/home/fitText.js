/**
 * fitText.js, a big word that fits its box (K1, Plan round 1): the ticket's
 * Van and Naar are boarding-pass large, and a long place ("Sint-Pieters-
 * Leeuw", "Frankfurt am Main") shrinks to fit its half of the ticket rather
 * than being cut (owner-eye: nothing is cut, words on a photo shrink to fit
 * and are measured). Under the floor it wraps between words instead.
 *
 * fitSize is pure and tested (tests/planTicket.test.mjs); useFitText
 * measures the element at its CSS size and writes the fitted size inline.
 */
import { useLayoutEffect } from 'react';

/**
 * The font size that makes a line `textW` wide at `max` px fit `boxW`:
 * `max` when it fits, else scaled down, never under `min`. `wrap` says the
 * words must wrap at `min`.
 */
export function fitSize(textW, boxW, max, min) {
  if (!(textW > 0) || !(boxW > 0) || textW <= boxW) return { size: max, wrap: false };
  const size = Math.floor((max * boxW) / textW);
  return size >= min ? { size, wrap: false } : { size: min, wrap: true };
}

/**
 * Fits `ref`'s text on one line between its CSS font size (the max) and
 * `min` px; refits when the box or the words change.
 */
export function useFitText(ref, text, min = 18) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return undefined;
    const fit = () => {
      el.style.fontSize = '';
      el.style.whiteSpace = 'nowrap';
      const max = parseFloat(getComputedStyle(el).fontSize) || 30;
      const { size, wrap } = fitSize(el.scrollWidth, el.clientWidth, max, min);
      if (size !== max) el.style.fontSize = `${size}px`;
      el.style.whiteSpace = wrap ? 'normal' : 'nowrap';
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement || el);
    // Overpass arrives after the first paint: measure again with it.
    document.fonts?.ready?.then(fit).catch(() => {});
    return () => ro.disconnect();
  }, [ref, text, min]);
}

/**
 * fitLines.js, a trip title that fits its card (K1, Plan round 1b): the
 * catalogue's English titles run to 83 characters ("Veltlínske and Furmint:
 * The Small Carpathian Wine Route and Slovakia's Secret Tokaj"). The title
 * wraps at its CSS size up to `lines` lines; past that it shrinks a pixel at
 * a time to `min`, and under the floor it keeps wrapping (nothing is cut).
 *
 * linesFit is pure and tested (tests/planSurprise.test.mjs).
 */
import { useLayoutEffect } from 'react';

/** Whether text `height` px tall at `lineH` px a line stays within `lines`. */
export function linesFit(height, lineH, lines) {
  if (!(lineH > 0)) return true;
  return Math.round(height / lineH) <= lines;
}

export function useFitLines(ref, text, { lines = 3, min = 18 } = {}) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return undefined;
    const fit = () => {
      el.style.fontSize = '';
      let size = parseFloat(getComputedStyle(el).fontSize) || 24;
      const ratio = (parseFloat(getComputedStyle(el).lineHeight) || size * 1.05) / size;
      // A long single word may not stick out of the card either.
      while (size > min && (!linesFit(el.scrollHeight, size * ratio, lines) || el.scrollWidth > el.clientWidth + 1)) {
        size -= 1;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement || el);
    document.fonts?.ready?.then(fit).catch(() => {});
    return () => ro.disconnect();
  }, [ref, text, lines, min]);
}

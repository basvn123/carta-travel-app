/**
 * photoTop.js, the status bar over a photo that runs to the top (K1,
 * Friends round 5, owner note 67 d; Plan round 1, notes 72 d and 76).
 * No React state, one effect hook.
 *
 * Below 1024 px a photo header starts at the top edge and takes the top
 * inset (env(safe-area-inset-top)), so where the page draws under the
 * status bar (a home-screen app, Android) the photo is there. In an iPhone
 * browser tab the status bar is Safari's own strip: it is painted from the
 * page, not drawn by it (iOS 26 samples the ground of the element at the
 * top edge and of the body; older iOS reads theme-color). While a photo
 * header shows, the strip takes the photo's top tone: html gets a class
 * (the page's CSS gives the panel and the body that ground), theme-color
 * the same tone, and `--photo-top` on html holds it for the CSS. Both come
 * back when the photo goes. The clock stays dark (note 70's `default`
 * status bar), so a caller that samples a photo passes a tone light enough
 * for it (planner/flow/home/photoTone.js).
 *
 *   usePhotoTop(on, { photo })                     with the photo's ref: only while it is on screen
 *   usePhotoTop(on)                                Friends: the dark forehead
 *   usePhotoTop(on, { tone: 'rgb(...)', cls })     a tone read from the photo
 *   usePhotoTop(on, { tone: '--plan-sand', cls })  a token, read at run time
 */
import { useEffect } from 'react';

const toHex = (css) => {
  const s = String(css || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  const m = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(s);
  if (!m) return '';
  return `#${m.slice(1, 4).map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
};

/**
 * The strip's colour to come back to when an overlay (My trips, Friends)
 * closes: the tone of a photo header still on screen under it (Plan home),
 * else the app's stone. Without it the overlay put stone back over Plan's
 * photo (Plan round 1, lane T's open point).
 */
export function restingThemeColor(root, meta) {
  const live = root?.style?.getPropertyValue('--photo-top')?.trim();
  return live || meta?.dataset?.app || '';
}

/** Is the photo still under the strip? Its foot has to be a clock's height below the top edge. */
export const STRIP_REACH = 44;
export function photoUnderStrip(rect, reach = STRIP_REACH) {
  return Boolean(rect) && rect.height > 0 && rect.bottom > reach && rect.top < reach;
}

/** The nearest box that scrolls `el`, else the window. */
export function scrollerOf(el) {
  for (let n = el?.parentElement; n; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if (o === 'auto' || o === 'scroll') return n;
  }
  return window;
}

/**
 * While `on`, the status bar strip wears the photo's top tone, and only while
 * the photo is there: with `photo` (a ref to the photo's box) the strip goes
 * back to the page's own ground once the photo has scrolled away, and takes
 * the tone again when it returns (owner note 86, 2026-12-22: "when I scroll,
 * the image needs to go, obviously").
 */
export function usePhotoTop(on, { tone = '--f5-forehead', cls = 'f5-photo-top', photo = null } = {}) {
  useEffect(() => {
    if (!on || typeof document === 'undefined') return undefined;
    if (window.matchMedia && !window.matchMedia('(max-width: 1023px)').matches) return undefined;
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"][data-app]');
    const hex = toHex(tone.startsWith('--') ? getComputedStyle(root).getPropertyValue(tone) : tone);
    const ground = toHex(getComputedStyle(root).getPropertyValue('--plan-sand')) || meta?.dataset?.app || '';
    let shown = null;
    const wear = (want) => {
      if (want === shown) return;
      shown = want;
      root.classList.toggle(cls, want);
      if (want && hex) root.style.setProperty('--photo-top', hex);
      else if (hex && root.style.getPropertyValue('--photo-top') === hex) root.style.removeProperty('--photo-top');
      if (meta && (want ? hex : ground)) meta.setAttribute('content', want ? hex : ground);
    };
    const el = photo?.current || null;
    if (!el) { wear(true); return () => wear(false); }
    const box = scrollerOf(el);
    let raf = 0;
    const look = () => { raf = 0; wear(photoUnderStrip(el.getBoundingClientRect())); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(look); };
    look();
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      box.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
      wear(false);
    };
  }, [on, tone, cls, photo]);
}

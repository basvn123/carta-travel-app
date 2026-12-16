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

/** While `on`, the status bar strip wears the photo's top tone. */
export function usePhotoTop(on, { tone = '--f5-forehead', cls = 'f5-photo-top' } = {}) {
  useEffect(() => {
    if (!on || typeof document === 'undefined') return undefined;
    if (window.matchMedia && !window.matchMedia('(max-width: 1023px)').matches) return undefined;
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"][data-app]');
    const before = meta?.getAttribute('content') || '';
    const hex = toHex(tone.startsWith('--') ? getComputedStyle(root).getPropertyValue(tone) : tone);
    root.classList.add(cls);
    if (hex) root.style.setProperty('--photo-top', hex);
    if (meta && hex) meta.setAttribute('content', hex);
    return () => {
      root.classList.remove(cls);
      if (hex && root.style.getPropertyValue('--photo-top') === hex) root.style.removeProperty('--photo-top');
      if (meta && hex && meta.getAttribute('content') === hex) meta.setAttribute('content', before);
    };
  }, [on, tone, cls]);
}

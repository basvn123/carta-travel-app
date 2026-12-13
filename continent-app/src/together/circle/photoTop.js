/**
 * photoTop.js, the status bar over a photo that runs to the top (K1, Friends
 * round 5, owner note 67 d). No React state, one effect hook.
 *
 * Below 1024 px the group's photo and Besloten's photo start at the top edge
 * and take the top inset (env(safe-area-inset-top)), so where the page draws
 * under the status bar (a home-screen app, Android) the photo is there.
 * In an iPhone browser tab the status bar is Safari's own strip: it is
 * painted from the page, not drawn by it (iOS 26 samples the ground of the
 * element at the top edge and of the body; older iOS reads theme-color).
 * While Friends is open that ground was its sand, the "zand strook" above
 * the photo. While a photo header shows, the strip takes the photo's dark top
 * instead: html gets `f5-photo-top` (the panel's and the body's ground,
 * 95-friends-r5-hub.css) and theme-color the same tone, read from the CSS
 * variable `--f5-forehead`. Both come back when the photo goes.
 */
import { useEffect } from 'react';

const toHex = (css) => {
  const m = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(css || '');
  if (!m) return '';
  return `#${m.slice(1, 4).map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
};

/** While `on`, the status bar strip wears the photo's dark top. */
export function usePhotoTop(on) {
  useEffect(() => {
    if (!on || typeof document === 'undefined') return undefined;
    if (window.matchMedia && !window.matchMedia('(max-width: 1023px)').matches) return undefined;
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"][data-app]');
    const before = meta?.getAttribute('content') || '';
    const tone = toHex(getComputedStyle(root).getPropertyValue('--f5-forehead'));
    root.classList.add('f5-photo-top');
    if (meta && tone) meta.setAttribute('content', tone);
    return () => {
      root.classList.remove('f5-photo-top');
      if (meta && tone && meta.getAttribute('content') === tone) meta.setAttribute('content', before);
    };
  }, [on]);
}

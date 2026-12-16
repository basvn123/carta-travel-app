/**
 * usePullStretch, the stretchy top of Plan home (K1, Plan round 1b, owner
 * note 77 a, comp v6-1): pulling the page down past its top on a phone
 * stretches the place photo from its foot, so the photo fills the room the
 * rubber band opens and the sand never shows between the clock and the
 * photo.
 *
 * The page scrolls in its own box (`.pf`, 86-plan-flow.css). iOS Safari and
 * the installed app let that box bounce and report the pull as a negative
 * scrollTop; this hook turns it into `--ptop-pull` (px) and `--ptop-stretch`
 * (the scale that grows the photo by exactly the pull, from its foot) on the
 * page root, and 96-plan-r1-top.css draws it. Chrome stretches the page by
 * itself and reports no negative scrollTop, so nothing changes there.
 * Behind the photo the area above the page wears the photo's top tone
 * (`.ptop::before`), so a frame the scroll event has not reached yet, and
 * reduced motion (no stretch at all), still show no sand gap.
 *
 *   usePullStretch(rootRef, photoSelector)
 */
import { useEffect } from 'react';
import { prefersReducedMotion } from '../../../lib/motion.js';

/** The scale that grows a photo `h` px tall by `pull` px, from its foot. */
export function stretchScale(pull, h) {
  if (!(pull > 0) || !(h > 0)) return 1;
  return Math.round(((h + pull) / h) * 1000) / 1000;
}

/** The nearest ancestor that scrolls vertically, else null. */
function scroller(el) {
  for (let n = el?.parentElement; n; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if (oy === 'auto' || oy === 'scroll') return n;
  }
  return null;
}

export function usePullStretch(rootRef, photoSelector = '.pfx-photo') {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === 'undefined') return undefined;
    const box = scroller(root);
    if (!box) return undefined;
    const phone = window.matchMedia?.('(max-width: 1023px)');
    let on = false;
    let h = 0;
    // On the scroll event itself, not a frame later: iOS sends one per frame
    // of the bounce, and a frame late is a frame of gap.
    const onScroll = () => {
      const pull = -box.scrollTop;
      if (pull > 0 && phone?.matches && !prefersReducedMotion()) {
        if (!on) h = root.querySelector(photoSelector)?.offsetHeight || 0;
        root.style.setProperty('--ptop-pull', `${Math.round(pull)}px`);
        root.style.setProperty('--ptop-stretch', String(stretchScale(pull, h)));
        on = true;
      } else if (on) {
        root.style.removeProperty('--ptop-pull');
        root.style.removeProperty('--ptop-stretch');
        on = false;
      }
    };
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      box.removeEventListener('scroll', onScroll);
      root.style.removeProperty('--ptop-pull');
      root.style.removeProperty('--ptop-stretch');
    };
  }, [rootRef, photoSelector]);
}

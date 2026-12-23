import { useCallback, useLayoutEffect, useRef } from 'react';
import { durationMs, prefersReducedMotion } from '../lib/motion.js';
import { haptic } from '../lib/haptics.js';

/**
 * Swipe between tabs like a pager (K1 round 3, owner V10, comp v7 "V10
 * Reizen"): Reizen / Bewaard / Europa, and the trip page's Reisplan / Kosten
 * / Notities / Foto's. Pair it with components/ui/TabStrip.
 *
 * A horizontal swipe on the tab's content follows the finger (damped, the
 * strip's bar fully) and snaps on release: to the next or previous tab past
 * a quarter of the width or on a flick, else back. The first and last tab
 * give a little rubber band. Only the shown tab is drawn, so the new one
 * slides in from the side it was pulled from.
 *
 * Left alone, so the page keeps working as before:
 * - a vertical scroll (the axis locks after about 10 px);
 * - a touch that starts in a horizontal scroller (carousels, the day strip),
 *   in anything that handles its own sideways drag (touch-action without
 *   pan-x: the tip deck, a map's pan and zoom, a MapLibre map), on a field,
 *   in a dialog, or on [data-swipe-ignore];
 * - the 20 px at the left screen edge, where iOS starts its back swipe.
 * Under reduced motion the swipe still switches, without the drag or slide.
 *
 *   const pane = useSwipeTabs({ ids, value: tab, onChange: setTab, stripRef });
 *   <div ref={pane}>...</div>
 */
const EDGE = 20;        // px at the left screen edge left to the system back swipe
const LOCK = 10;        // px before the axis is decided
const SHARE = 0.25;     // of the width: past this the tab changes on release
const FLICK = 0.45;     // px per ms: a flick changes the tab under the share
const FLICK_MIN = 24;   // px a flick must still travel
const FOLLOW = 0.55;    // the content's share of the finger's travel
const ENTER = 56;       // px the new tab slides in from

// The day strip is a scroller even when its days fit the width, so it is named too.
const IGNORE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"], [role="slider"], .maplibregl-map, .daystrip-wrap, [data-swipe-ignore]';

/** Does a touch at `target` belong to something inside `root` that moves sideways itself? */
export function ownsSideways(target, root) {
  if (!target || typeof target.closest !== 'function') return true;
  if (target.closest(IGNORE)) return true;
  for (let n = target; n && n !== root && n.nodeType === 1; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (n.scrollWidth > n.clientWidth + 1 && /(auto|scroll)/.test(cs.overflowX)) return true;
    const ta = cs.touchAction || 'auto';
    if (ta !== 'auto' && ta !== 'manipulation' && !ta.includes('pan-x')) return true;
  }
  return false;
}

const houseEase = () => {
  try { return getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim() || 'ease-out'; } catch { return 'ease-out'; }
};

export function useSwipeTabs({ ids, value, onChange, stripRef = null, enabled = true }) {
  // The latest props, read by the listeners attached once per element.
  const live = useRef({ ids, value, onChange, stripRef, enabled });
  live.current = { ids, value, onChange, stripRef, enabled };
  const paneRef = useRef(null);
  const detach = useRef(null);
  const pending = useRef(0);   // the side the next tab enters from: 1 from the right, -1 from the left

  const setStrip = (pos, drag) => {
    const strip = live.current.stripRef?.current;
    if (!strip) return;
    strip.style.setProperty('--ts-pos', String(pos));
    strip.classList.toggle('is-drag', drag);
  };

  const attach = useCallback((el) => {
    let g = null;          // the gesture: { x, y, t, axis, dx, idx, w, hist }
    let swallow = 0;       // a click right after a swipe is the swipe's end, not a tap

    const settle = (from) => {
      el.style.transform = '';
      el.style.opacity = '';
      const d = durationMs('--dur-3');
      if (d && from && from.transform) {
        try { el.animate([from, { transform: 'none', opacity: 1 }], { duration: d, easing: houseEase() }); } catch { /* no WAAPI: the end state stands */ }
      }
    };

    const onStart = (e) => {
      g = null;
      const { enabled: on, ids: list, value: v } = live.current;
      if (!on || e.touches.length !== 1) return;
      const p = e.touches[0];
      if (p.clientX < EDGE) return;
      if (ownsSideways(e.target, el)) return;
      const idx = list.indexOf(v);
      if (idx < 0) return;
      g = { x: p.clientX, y: p.clientY, axis: '', dx: 0, idx, w: el.getBoundingClientRect().width || window.innerWidth, hist: [[performance.now(), p.clientX]] };
    };

    const cancel = () => {
      if (!g) return;
      const was = g;
      g = null;
      if (was.axis !== 'x') return;
      setStrip(was.idx, false);
      settle({ transform: el.style.transform || 'none', opacity: Number(el.style.opacity || 1) });
    };

    const onMove = (e) => {
      if (!g || g.axis === 'y') return;
      if (e.touches.length !== 1) { cancel(); return; }
      const p = e.touches[0];
      const dx = p.clientX - g.x;
      const dy = p.clientY - g.y;
      if (!g.axis) {
        if (Math.abs(dx) < LOCK && Math.abs(dy) < LOCK) {
          // Sideways from the first pixel: keep the page from starting a scroll.
          if (Math.abs(dx) > Math.abs(dy) && e.cancelable) e.preventDefault();
          return;
        }
        g.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (g.axis === 'y') return;
      }
      if (e.cancelable) e.preventDefault();
      g.dx = dx;
      const now = performance.now();
      g.hist.push([now, p.clientX]);
      while (g.hist.length > 2 && now - g.hist[0][0] > 100) g.hist.shift();
      const { ids: list } = live.current;
      const toward = dx < 0 ? g.idx + 1 : g.idx - 1;
      const room = toward >= 0 && toward < list.length;
      // The first and last tab pull back: a rubber band, never a blank page.
      const band = (v) => (v / (1 + Math.abs(v) / (g.w * 0.5))) * 0.35;
      const shift = room ? dx * FOLLOW : band(dx);
      const pos = room ? g.idx - Math.max(-1, Math.min(1, dx / g.w)) : g.idx - band(dx) / g.w;
      setStrip(pos, true);
      if (prefersReducedMotion()) return;
      el.style.transform = `translate3d(${shift}px, 0, 0)`;
      el.style.opacity = room ? String(1 - Math.min(0.35, Math.abs(dx) / g.w * 0.6)) : '';
    };

    const onEnd = () => {
      if (!g) return;
      const was = g;
      g = null;
      if (was.axis !== 'x') return;
      swallow = performance.now() + 400;
      const { ids: list, onChange: change } = live.current;
      const [t0, x0] = was.hist[0];
      const [t1, x1] = was.hist[was.hist.length - 1];
      const v = t1 > t0 ? (x1 - x0) / (t1 - t0) : 0;
      const far = Math.abs(was.dx) > was.w * SHARE;
      const flick = Math.abs(v) > FLICK && Math.abs(was.dx) > FLICK_MIN && Math.sign(v) === Math.sign(was.dx);
      const to = was.dx < 0 ? was.idx + 1 : was.idx - 1;
      if ((far || flick) && to >= 0 && to < list.length) {
        setStrip(to, false);
        pending.current = was.dx < 0 ? 1 : -1;
        haptic('tick');
        change?.(list[to]);
        // Should the tab not move (a parent said no), put the page back.
        window.setTimeout(() => { if (pending.current) { pending.current = 0; setStrip(live.current.ids.indexOf(live.current.value), false); settle(null); } }, 600);
        return;
      }
      setStrip(was.idx, false);
      settle({ transform: el.style.transform || 'none', opacity: Number(el.style.opacity || 1) });
    };

    const onClick = (e) => {
      if (performance.now() < swallow) { e.preventDefault(); e.stopPropagation(); swallow = 0; }
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd, { passive: true });
    el.addEventListener('touchcancel', cancel, { passive: true });
    el.addEventListener('click', onClick, true);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', cancel);
      el.removeEventListener('click', onClick, true);
      el.style.transform = '';
      el.style.opacity = '';
    };
  }, []); // the listeners read the latest props through `live`

  const ref = useCallback((el) => {
    if (detach.current) { detach.current(); detach.current = null; }
    paneRef.current = el;
    if (el) detach.current = attach(el);
  }, [attach]);

  // The tab a swipe asked for is drawn: it slides in from the side it was pulled from.
  useLayoutEffect(() => {
    const el = paneRef.current;
    const dir = pending.current;
    if (!el || !dir) return;
    pending.current = 0;
    el.style.transform = '';
    el.style.opacity = '';
    const d = durationMs('--dur-3');
    if (!d) return;
    try {
      el.animate([{ transform: `translate3d(${dir * ENTER}px, 0, 0)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: d, easing: houseEase() });
    } catch { /* no WAAPI: the end state stands */ }
  }, [value]);

  return ref;
}

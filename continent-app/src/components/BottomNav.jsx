import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { SectionLink, PLACE_ITEMS, PLAN_ITEM, useWaiting } from './AppHeader.jsx';
import { prefersReducedMotion } from '../lib/motion.js';
import { haptic } from '../lib/haptics.js';

/**
 * The dock (K1; the floating tab bar from the owner's screen recording of
 * 2026-12-10, in the colour the owner picked the same day): navigation below
 * the header's width (CSS hides it where AppHeader shows). One terracotta
 * capsule that floats low over the page, five places of equal weight in it:
 * Home, Explore, Plan (the +), Friends and My trips. The place showing stands
 * on a white pill in terracotta. The pill is the one thing that moves: it
 * slides to the place tapped, follows a finger dragged along the bar, and
 * the place under it is always terracotta, even halfway between two places
 * (the pill carries a terracotta copy of the places, held still over the
 * row while the pill moves). While the page
 * scrolls on, the bar shrinks to its icons; a tap or the way back up grows
 * it. Every slot is a link to its place's address.
 */

// The left-to-right order: the two places of the left side, the +, the two
// of the right side (one list with the header, AppHeader.jsx).
const ORDER = [
  ...PLACE_ITEMS.filter((p) => p.side === 'l'),
  { ...PLAN_ITEM, dockLabelKey: 'nav.plan', plan: true },
  ...PLACE_ITEMS.filter((p) => p.side === 'r'),
];

// A tap slides the pill: it lifts a little, crosses and settles, about a
// third of a second, a touch longer for a longer way. Nothing else moves
// (owner 2026-12-10: the bar being pushed was too much movement).
const SLIDE_MS = 340;
const SLIDE_STEP_MS = 25;
const SETTLE = 'cubic-bezier(0.16, 1, 0.3, 1)';
// The lift: a pill held or crossing stands a little proud of the bar.
const LIFTED = [1.04, 1.1];

// The bar shrinks while the page scrolls on, as Instagram's does (owner,
// 2026-12-10: "when you're scrolling, the footer automatically gets smaller,
// and when you click on it, it gets larger"), and grows back on a tap, on
// the way back up, at the top of the page and on a new place. Distances in
// px of one scroller's travel in one direction, so a flick shrinks it and a
// jitter does not; a page that barely scrolls never shrinks it.
const SHRINK_AFTER = 24;
const GROW_AFTER = 16;
const TOP = 8;
const SHRINK_ROOM = 160;

// Drag between places (owner 2026-12-10: "I want to be able to drag it with
// me, not just click on the other tab ... that's how the current apps do
// it"). A press on a place that moves this far sideways lifts the pill; the
// pill follows the finger on a spring (time constants in ms: the x keeps up
// with the finger, the lift is softer), a light tick marks each place
// crossed, and on release the pill settles into the place under it and that
// place opens. The settle runs as a Web Animation, on the compositor, so it
// stays smooth while the next page renders.
const DRAG_START = 8;
const FOLLOW_MS = 45;
const LIFT_MS = 90;
const DRAG_SETTLE_MS = 280;

export function BottomNav({
  // The place on screen; it carries the pill and aria-current.
  place,
  onNavigate,
  // An unsaved trip plan is on this device: the + reads "Continue" and
  // carries a dot.
  planInProgress = false,
}) {
  const { t, lang } = useI18n();
  const navRef = useRef(null);
  const indRef = useRef(null);
  const selRef = useRef(null);
  const lastRef = useRef({ key: null, x: null });
  // The place a tap or a drag already sent the pill to, so the render that
  // follows does not slide it twice.
  const sentRef = useRef(null);
  const waiting = useWaiting();
  const [small, setSmall] = useState(false);
  const smallRef = useRef(false);
  const size = (v) => {
    if (smallRef.current === v) return;
    smallRef.current = v;
    setSmall(v);
  };

  // Where the pill stands for a place (the one showing unless named):
  // centred on its slot, as wide as the token says (CSS), only its x set
  // here. Layout offsets, not client rects: the bar is scaled while small,
  // and a rect read then would be scaled with it. The item's offset parent
  // is the row, the row's is the bar, where the pill is placed.
  const measure = (key) => {
    const nav = navRef.current;
    const ind = indRef.current;
    if (!nav || !ind) return null;
    const item = nav.querySelector(key ? `.bottom-nav-item[data-nav="${key}"]` : '.bottom-nav-item.active');
    if (!item || !nav.offsetWidth || !item.offsetWidth) return null;
    const row = item.offsetParent;
    const rowLeft = row && row !== nav ? row.offsetLeft : 0;
    // The copy inside the pill takes the row's width and padding (its own
    // percentages would read the pill's width).
    const sel = selRef.current;
    if (sel && row && row !== nav && sel.style.width !== `${row.offsetWidth}px`) {
      sel.style.width = `${row.offsetWidth}px`;
      sel.style.paddingInline = getComputedStyle(row).paddingInline;
    }
    rowLeftRef.current = rowLeft;
    return { item, x: Math.round(rowLeft + item.offsetLeft + item.offsetWidth / 2 - ind.offsetWidth / 2) };
  };

  // The terracotta copy rides inside the pill and moves the other way, so it
  // stays put over the row while the pill passes over it: both are
  // transforms, both run on the compositor.
  const rowLeftRef = useRef(0);
  const pillAt = (x, sx = 1, sy = 1) => `translateX(${x.toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  const copyAt = (x) => `translateX(${(rowLeftRef.current - x).toFixed(2)}px)`;
  const pose = (x, sx = 1, sy = 1) => {
    if (indRef.current) indRef.current.style.transform = pillAt(x, sx, sy);
    if (selRef.current) selRef.current.style.transform = copyAt(x);
  };
  const placeAt = (x, on) => {
    pose(x);
    if (indRef.current) indRef.current.dataset.on = on ? 'true' : 'false';
  };
  const stopAnimations = () => {
    for (const el of [indRef.current, selRef.current]) el?.getAnimations().forEach((a) => a.cancel());
  };

  // A slide from one x to another (the same x: a press in place): the pill
  // and the copy in it move together, as Web Animations, so the compositor
  // runs them while React renders the next page. The end state is the inline
  // pose placeAt already wrote; reduced motion never calls this.
  const slide = (x0, x1, ms) => {
    const ind = indRef.current;
    const sel = selRef.current;
    if (!ind || !sel || typeof ind.animate !== 'function') return;
    const steps = Math.max(0, Math.round(Math.abs(x1 - x0) / Math.max(1, ind.offsetWidth * 0.9)));
    const duration = ms ?? SLIDE_MS + SLIDE_STEP_MS * Math.max(0, steps - 1);
    const mid = x0 + (x1 - x0) * 0.6;
    stopAnimations();
    const opts = { duration, easing: 'linear' };
    ind.animate([
      { offset: 0, transform: pillAt(x0), easing: SETTLE },
      { offset: 0.45, transform: pillAt(mid, LIFTED[0], LIFTED[1]), easing: SETTLE },
      { offset: 1, transform: pillAt(x1) },
    ], opts);
    sel.animate([
      { offset: 0, transform: copyAt(x0), easing: SETTLE },
      { offset: 0.45, transform: copyAt(mid), easing: SETTLE },
      { offset: 1, transform: copyAt(x1) },
    ], opts);
  };

  // Placed again when the place, the words (language, badge, draft) or the
  // bar's width change. Only a change of place, with motion allowed and not
  // already sent by a tap or a drag, slides the pill (the browser's Back,
  // say); the first placement and a resize do not.
  useLayoutEffect(() => {
    const m = measure();
    const last = lastRef.current;
    if (!m) {
      placeAt(last.x ?? 0, false);
      lastRef.current = { key: null, x: last.x };
      return undefined;
    }
    placeAt(m.x, true);
    if (last.key && last.key !== place && last.x !== null && !prefersReducedMotion() && sentRef.current !== place) {
      slide(last.x, m.x);
    }
    sentRef.current = null;
    lastRef.current = { key: place, x: m.x };
    if (typeof ResizeObserver !== 'function') return undefined;
    const ro = new ResizeObserver(() => {
      const again = measure();
      if (!again) return;
      placeAt(again.x, true);
      lastRef.current = { key: place, x: again.x };
    });
    ro.observe(navRef.current);
    return () => ro.disconnect();
    // measure, placeAt and slide read refs only, so the deps are the inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, lang, waiting, planInProgress]);

  // Every page scrolls in its own box, so one listener on the document, in
  // the capture phase (scroll does not bubble), reads whichever box moved.
  // A rail that scrolls sideways changes no scrollTop and is left out.
  useEffect(() => {
    const seen = new WeakMap();
    let run = 0;
    const onScroll = (e) => {
      const el = e.target === document ? document.scrollingElement : e.target;
      if (!el || el.nodeType !== 1 || navRef.current?.contains(el)) return;
      const y = el.scrollTop;
      const prev = seen.get(el);
      seen.set(el, y);
      if (prev === undefined || y === prev) return;
      if (el.scrollHeight - el.clientHeight < SHRINK_ROOM) return;
      if (y <= TOP) { run = 0; size(false); return; }
      const dy = y - prev;
      run = Math.sign(dy) === Math.sign(run) ? run + dy : dy;
      if (run > SHRINK_AFTER) size(true);
      else if (run < -GROW_AFTER) size(false);
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', onScroll, { capture: true });
    // size reads refs only.
  }, []);

  // A new place opens with the bar at full size.
  useEffect(() => { size(false); }, [place]);

  // A touch that commits a change of place answers with one tick (owner,
  // checkpoint B). On click, never on pointerdown: a press that becomes a
  // drag ticks as it crosses places instead. The pill leaves on the tap
  // itself, not after the next page has rendered; a tap on the place already
  // showing lifts the pill where it stands, so every tap answers. On the
  // small bar a tap grows it back; a tap on another place also goes there,
  // a tap on the place showing only grows the bar. A click that opens a new
  // tab (a modifier) moves nothing here.
  const tap = (key) => (e) => {
    haptic('tick');
    const wasSmall = smallRef.current;
    size(false);
    if (prefersReducedMotion() || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const from = measure();
    if (!from) return;
    if (key === place) { if (!wasSmall) slide(from.x, from.x, SLIDE_MS); return; }
    const to = measure(key);
    if (!to) return;
    slide(from.x, to.x);
    sentRef.current = key;
  };

  // The drag's spring: one frame loop that eases the pill toward a target
  // (x and lift) and pauses when it is there. Reduced motion: the target at
  // once, the finger still moves the pill.
  const springRef = useRef(null);
  const drive = (target) => {
    let st = springRef.current;
    if (!st) st = springRef.current = { x: target.from ?? target.x, sx: 1, sy: 1, raf: 0, last: 0 };
    st.target = target;
    if (st.raf) return;
    const still = prefersReducedMotion();
    const step = (time) => {
      const dt = st.last ? Math.min(48, time - st.last) : 16;
      st.last = time;
      const k = (ms) => (still ? 1 : 1 - Math.exp(-dt / ms));
      const tg = st.target;
      st.x += (tg.x - st.x) * k(FOLLOW_MS);
      st.sx += (tg.sx - st.sx) * k(LIFT_MS);
      st.sy += (tg.sy - st.sy) * k(LIFT_MS);
      pose(st.x, st.sx, st.sy);
      if (Math.abs(tg.x - st.x) < 0.3 && Math.abs(tg.sx - st.sx) < 0.003 && Math.abs(tg.sy - st.sy) < 0.003) {
        st.raf = 0;
        st.last = 0;
        return;
      }
      st.raf = requestAnimationFrame(step);
    };
    st.raf = requestAnimationFrame(step);
  };
  const stopSpring = () => {
    const st = springRef.current;
    if (st?.raf) cancelAnimationFrame(st.raf);
    springRef.current = null;
    return st;
  };
  useEffect(() => () => { stopSpring(); }, []);

  const dragRef = useRef(null);
  // A drag ends in a click the browser may still send; it is not a tap.
  const quietUntilRef = useRef(0);
  // The finger's x in the bar's own px: the bar is scaled while small.
  const toBar = (clientX) => {
    const nav = navRef.current;
    const r = nav.getBoundingClientRect();
    return (clientX - r.left) * (nav.offsetWidth / (r.width || 1));
  };
  const follow = (d, clientX) => {
    const w = indRef.current.offsetWidth;
    const lo = d.slots[0].x;
    const hi = d.slots[d.slots.length - 1].x;
    const x = Math.max(lo, Math.min(hi, toBar(clientX) - w / 2));
    const near = d.slots.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
    if (near.key !== d.under) {
      if (d.under) haptic('tick');
      d.under = near.key;
    }
    drive({ x, sx: LIFTED[0], sy: LIFTED[1] });
  };
  const startDrag = (d, e) => {
    const nav = navRef.current;
    d.slots = ORDER.map(({ key }) => ({ key, ...(measure(key) || {}) })).filter((sl) => sl.item);
    if (!d.slots.length) return false;
    d.on = true;
    try { nav.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    size(false);
    stopAnimations();
    stopSpring();
    const from = d.slots.find((sl) => sl.key === place) || d.slots[0];
    placeAt(from.x, true);
    nav.classList.add('is-dragging');
    d.under = null;
    drive({ from: from.x, x: from.x, sx: LIFTED[0], sy: LIFTED[1] });
    follow(d, e.clientX);
    return true;
  };
  const endDrag = (d, cancel) => {
    const nav = navRef.current;
    const ind = indRef.current;
    const sel = selRef.current;
    const to = d.slots.find((sl) => sl.key === (cancel ? place : d.under)) || d.slots.find((sl) => sl.key === place);
    quietUntilRef.current = performance.now() + 600;
    nav.classList.remove('is-dragging');
    const st = stopSpring();
    if (!to) return;
    const nowX = st?.x ?? to.x;
    const nowS = [st?.sx ?? 1, st?.sy ?? 1];
    placeAt(to.x, true);
    if (!prefersReducedMotion() && typeof ind?.animate === 'function') {
      const opts = { duration: DRAG_SETTLE_MS, easing: SETTLE };
      ind.animate([{ transform: pillAt(nowX, nowS[0], nowS[1]) }, { transform: pillAt(to.x) }], opts);
      sel?.animate([{ transform: copyAt(nowX) }, { transform: copyAt(to.x) }], opts);
    }
    if (cancel) return;
    haptic('tick');
    if (to.key !== place) {
      sentRef.current = to.key;
      onNavigate(to.key);
    }
  };
  const onPointerDown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    if (!e.target.closest?.('.bottom-nav-item')) return;
    dragRef.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false };
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.id) return;
    if (d.on) { follow(d, e.clientX); return; }
    const dx = Math.abs(e.clientX - d.x0);
    if (dx < DRAG_START) return;
    if (Math.abs(e.clientY - d.y0) > dx) { dragRef.current = null; return; }
    if (!startDrag(d, e)) dragRef.current = null;
  };
  const onPointerEnd = (cancel) => (e) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.id) return;
    dragRef.current = null;
    if (d.on) endDrag(d, cancel);
  };
  const onClickCapture = (e) => {
    if (performance.now() < quietUntilRef.current) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const word = ({ dockLabelKey, plan }) => (plan ? t(planInProgress ? 'nav.continue' : 'nav.plan') : t(dockLabelKey));

  const item = ({ key, dockLabelKey, Icon, plan }) => {
    const on = place === key;
    const n = key === 'together' ? waiting : 0;
    return (
      <SectionLink
        key={key}
        tab={key}
        data-nav={key}
        className={`bottom-nav-item${plan ? ' bottom-nav-plus' : ''}${on ? ' active' : ''}`}
        current={on}
        onNavigate={onNavigate}
        onClickCapture={tap(key)}
        draggable={false}
        aria-label={n ? t('tg.doorWaiting', { n }) : undefined}
      >
        <span className="bottom-nav-glyph">
          <span className="bottom-nav-icon"><Icon size={24} /></span>
          <span className="bottom-nav-label">{word({ dockLabelKey, plan })}</span>
        </span>
        {n > 0 && <span className="bottom-nav-badge" aria-hidden="true">{n > 9 ? '9+' : n}</span>}
        {plan && planInProgress && <span className="bottom-nav-draft" aria-hidden="true" />}
        {plan && planInProgress && <span className="sr-only">{`, ${t('nav.planInProgress')}`}</span>}
      </SectionLink>
    );
  };

  return (
    <>
      {/* The light edge the page fades into under the bar, as in the
          owner's recording (2026-12-10). */}
      <div className="bottom-nav-edge" aria-hidden="true" />
      <nav
        className={`bottom-nav${small ? ' is-small' : ''}`}
        ref={navRef}
        aria-label={t('nav.sectionsLabel')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd(false)}
        onPointerCancel={onPointerEnd(true)}
        onLostPointerCapture={(e) => {
          // A touch starts captured by the link it lands on; the bar taking
          // the capture over sends that link's loss up here first. Only the
          // bar's own loss ends a drag.
          if (e.target === navRef.current) onPointerEnd(true)(e);
        }}
        onClickCapture={onClickCapture}
      >
        <div className="bottom-nav-row">
          {ORDER.map(item)}
        </div>
        {/* The pill, over the row, with the places again in terracotta in
            it: whatever it covers reads terracotta on white. */}
        <span className="bottom-nav-ind" ref={indRef} aria-hidden="true">
          <span className="bottom-nav-row bottom-nav-sel" ref={selRef}>
            {ORDER.map(({ key, dockLabelKey, Icon, plan }) => {
              const n = key === 'together' ? waiting : 0;
              return (
                <span key={key} className="bottom-nav-item">
                  <span className="bottom-nav-glyph">
                    <span className="bottom-nav-icon"><Icon size={24} /></span>
                    <span className="bottom-nav-label">{word({ dockLabelKey, plan })}</span>
                  </span>
                  {n > 0 && <span className="bottom-nav-badge">{n > 9 ? '9+' : n}</span>}
                  {plan && planInProgress && <span className="bottom-nav-draft" />}
                </span>
              );
            })}
          </span>
        </span>
      </nav>
    </>
  );
}

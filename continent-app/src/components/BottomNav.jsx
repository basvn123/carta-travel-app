import React, { useLayoutEffect, useRef } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { SectionLink, PLACE_ITEMS, PLAN_ITEM, useWaiting } from './AppHeader.jsx';
import { prefersReducedMotion } from '../lib/motion.js';
import { haptic } from '../lib/haptics.js';

/**
 * The dock (K1; the glass tab bar since the owner's screen recording of
 * 2026-12-10, "keep everything the same, only the colour"): navigation below
 * the header's width (CSS hides it where AppHeader shows). One capsule of
 * glass that floats low over the page, five places of equal weight in it:
 * Home, Explore, Plan (the +), Friends and My trips. The place showing sits
 * on a grey pill in terracotta. A change of place lifts that pill into a
 * clear lens that slides to the next place, magnifies what it lands on and
 * settles back into the pill (see `lens` below). Every slot is a link to its
 * place's address.
 */

// The left-to-right order: the two places of the left side, the +, the two
// of the right side (one list with the header, AppHeader.jsx).
const ORDER = [
  ...PLACE_ITEMS.filter((p) => p.side === 'l'),
  { ...PLAN_ITEM, dockLabelKey: 'nav.plan', plan: true },
  ...PLACE_ITEMS.filter((p) => p.side === 'r'),
];

// The lens, as the recording draws it at 60 fps: the pill lifts into a lens
// a third taller than the bar (frames 14 to 16), crosses in about 100 ms
// stretched along its way (16 to 22), holds over the new place with that
// place magnified (22 to 30) and shrinks back into the pill (30 to 36). The
// bar swells a little while the lens is up. Offsets are shares of the whole;
// a longer way adds a little time so the crossing never blurs.
const LENS_MS = 440;
const LENS_STEP_MS = 30;
const LIFT = 0.14;
const LAND = 0.42;
const HOLD = 0.7;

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
  const lensRef = useRef(null);
  const lastRef = useRef({ key: null, x: null });
  // The place a tap already sent the lens to, so the render that follows
  // does not start it twice.
  const sentRef = useRef(null);
  const waiting = useWaiting();

  // Where the pill stands for a place (the one showing unless named):
  // centred on its slot, as wide as the token says (CSS), only its x set
  // here.
  const measure = (key) => {
    const nav = navRef.current;
    const ind = indRef.current;
    if (!nav || !ind) return null;
    const item = nav.querySelector(key ? `.bottom-nav-item[data-nav="${key}"]` : '.bottom-nav-item.active');
    if (!item || !nav.offsetWidth || !item.offsetWidth) return null;
    // Layout offsets, not client rects: the bar swells while the lens is up,
    // and a rect read then would be scaled with it. The item's offset
    // parent is the row, the row's is the bar, where the pill is placed.
    const row = item.offsetParent;
    const left = (row && row !== nav ? row.offsetLeft : 0) + item.offsetLeft;
    return { item, x: Math.round(left + item.offsetWidth / 2 - ind.offsetWidth / 2) };
  };

  const placeAt = (x, on) => {
    for (const el of [indRef.current, lensRef.current]) {
      if (!el) continue;
      el.style.transform = `translateX(${x}px)`;
      if (el === indRef.current) el.dataset.on = on ? 'true' : 'false';
    }
  };

  // The lens: lift, cross, hold, settle. Web Animations, so the end state
  // is the inline transform placeAt already wrote; reduced motion never
  // calls this.
  const lens = (x0, x1, fromItem, toItem) => {
    const ind = indRef.current;
    const lensEl = lensRef.current;
    const nav = navRef.current;
    if (!ind || !lensEl || !nav || typeof ind.animate !== 'function') return;
    const steps = Math.max(0, Math.round(Math.abs(x1 - x0) / Math.max(1, ind.offsetWidth * 0.9)));
    const duration = LENS_MS + LENS_STEP_MS * Math.max(0, steps - 1);
    const mid = Math.round(x0 + (x1 - x0) * 0.55);
    const moving = x0 !== x1;
    const shape = [
      { offset: 0, transform: `translateX(${x0}px) scale(1, 1)` },
      { offset: LIFT, transform: `translateX(${x0}px) scale(1.08, 1.38)`, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' },
      { offset: (LIFT + LAND) / 2, transform: `translateX(${mid}px) scale(${moving ? 1.32 : 1.12}, ${moving ? 1.26 : 1.44})`, easing: 'cubic-bezier(0.2, 0, 0.1, 1)' },
      { offset: LAND, transform: `translateX(${x1}px) scale(1.14, 1.5)` },
      { offset: HOLD, transform: `translateX(${x1}px) scale(1.1, 1.44)`, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      { offset: 1, transform: `translateX(${x1}px) scale(1, 1)` },
    ];
    const opts = { duration, easing: 'linear' };
    ind.getAnimations().forEach((a) => a.cancel());
    lensEl.getAnimations().forEach((a) => a.cancel());
    // The grey pill clears while the lens is up; the lens fades in over it.
    ind.animate(shape.map((k, i) => ({ ...k, opacity: i === 0 || i === shape.length - 1 ? 1 : 0 })), opts);
    lensEl.animate(shape.map((k, i) => ({ ...k, opacity: i === 0 || i === shape.length - 1 ? 0 : 1 })), opts);
    // Easing per step, never on the whole: an eased timeline would pull
    // every step forward.
    const SETTLE = 'cubic-bezier(0.16, 1, 0.3, 1)';
    nav.getAnimations().forEach((a) => a.cancel());
    nav.animate([
      { transform: 'scale(1)', easing: SETTLE },
      { transform: 'scale(1.025, 1.04)', offset: LIFT + 0.06 },
      { transform: 'scale(1.025, 1.04)', offset: HOLD, easing: SETTLE },
      { transform: 'scale(1)' },
    ], opts);
    // What the lens stands over grows, as a lens would show it.
    const grow = (el, at) => el?.querySelector('.bottom-nav-glyph')?.animate([
      { transform: 'scale(1)', easing: SETTLE },
      ...at.map(([offset, s]) => ({ offset, transform: `scale(${s})`, easing: SETTLE })),
      { transform: 'scale(1)' },
    ], opts);
    if (moving) grow(fromItem, [[LIFT, 1.12], [LAND - 0.1, 1]]);
    grow(toItem, [[moving ? LAND - 0.12 : LIFT, 1], [LAND, 1.22], [HOLD, 1.18]]);
  };

  // Placed again when the place, the words (language, badge, draft) or the
  // bar's width change. Only a change of place, with motion allowed, runs
  // the lens; the first placement and a resize do not.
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
      const from = navRef.current?.querySelector(`[data-nav="${last.key}"]`);
      lens(last.x, m.x, from, m.item);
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
    // measure, placeAt and lens read refs only, so the deps are the inputs.
  }, [place, lang, waiting, planInProgress]);

  // A touch that commits a change of place answers with one tick (owner,
  // checkpoint B). On click, never on pointerdown: a scroll that starts on
  // the bar must not buzz. The lens leaves on the tap itself, as in the
  // recording, not after the next page has rendered (the compositor runs
  // it while React works); a tap on the place already showing lifts it
  // where it stands, so every tap answers. A click that opens a new tab
  // (a modifier) moves nothing here.
  const tap = (key) => (e) => {
    haptic('tick');
    if (prefersReducedMotion() || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const from = measure();
    if (!from) return;
    if (key === place) { lens(from.x, from.x, null, from.item); return; }
    const to = measure(key);
    if (!to) return;
    lens(from.x, to.x, from.item, to.item);
    sentRef.current = key;
  };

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
        aria-label={n ? t('tg.doorWaiting', { n }) : undefined}
      >
        <span className="bottom-nav-glyph">
          <span className="bottom-nav-icon"><Icon size={24} /></span>
          <span className="bottom-nav-label">{plan ? t(planInProgress ? 'nav.continue' : 'nav.plan') : t(dockLabelKey)}</span>
        </span>
        {n > 0 && <span className="bottom-nav-badge" aria-hidden="true">{n > 9 ? '9+' : n}</span>}
        {plan && planInProgress && <span className="bottom-nav-draft" aria-hidden="true" />}
        {plan && planInProgress && <span className="sr-only">{`, ${t('nav.planInProgress')}`}</span>}
      </SectionLink>
    );
  };

  return (
    <>
      {/* The frosted edge the page fades into under the bar, as in the
          owner's recording (2026-12-10): it is what makes the bar read as
          glass over the page rather than a white pill on it. */}
      <div className="bottom-nav-edge" aria-hidden="true" />
      <nav className="bottom-nav" ref={navRef} aria-label={t('nav.sectionsLabel')}>
        <span className="bottom-nav-ind" ref={indRef} aria-hidden="true" />
        <div className="bottom-nav-row">
          {ORDER.map(item)}
        </div>
        <span className="bottom-nav-lens" ref={lensRef} aria-hidden="true" />
      </nav>
    </>
  );
}

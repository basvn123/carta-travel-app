import React, { useRef } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { SectionLink, PLACE_ITEMS, PLAN_ITEM, useWaiting } from './AppHeader.jsx';
import { useNavMarker } from '../lib/motion.js';
import { haptic } from '../lib/haptics.js';

// The bar's rise around the + (checkpoint B, shape A): flat at the bar's
// top on both edges, lifting 34 px in the middle. Drawn in an 88 x 98 box,
// the middle's width and the bar's height plus the rise.
const RISE_PATH = 'M0 34 C 18 34, 20 0, 44 0 C 68 0, 70 34, 88 34 V98 H0 Z';

/**
 * The dock (K1, reel tabs v2, checkpoint B): navigation below the header's
 * width (CSS hides it where AppHeader shows). Flush on the bottom edge: Home
 * and Explore, the + that plans a trip, Friends and My trips. The place
 * showing stands in a tinted capsule that holds its icon and its word and
 * slides to the next place. Every slot is a link to its place's address.
 */
export function BottomNav({
  // The place on screen; it carries the capsule and aria-current.
  place,
  onNavigate,
  // An unsaved trip plan is on this device: the + reads "Continue" and
  // carries a dot.
  planInProgress = false,
}) {
  const { t, lang } = useI18n();
  const navRef = useRef(null);
  const indRef = useRef(null);
  const waiting = useWaiting();
  // The capsule is as wide as the place it stands behind, so it is placed
  // again when a word changes length (the language, the badge).
  useNavMarker(navRef, indRef, `${place}:${lang}:${waiting}`, {
    itemSelector: '.bottom-nav-item.active', fit: 'item',
  });

  // A touch that commits a change of place answers with one tick (owner,
  // checkpoint B). On click, never on pointerdown: a scroll that starts on
  // the bar must not buzz.
  const tick = () => haptic('tick');
  // The ripple starts under the finger; a keyboard press starts it in the
  // middle of the disc.
  const ripple = (e) => {
    tick();
    const disc = e.currentTarget.querySelector('.bottom-nav-plus-disc');
    if (!disc) return;
    const b = disc.getBoundingClientRect();
    const inside = e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom;
    disc.style.setProperty('--rx', `${inside ? e.clientX - b.left : b.width / 2}px`);
    disc.style.setProperty('--ry', `${inside ? e.clientY - b.top : b.height / 2}px`);
    disc.classList.remove('is-rip');
    void disc.offsetWidth; // restart the animation on a second press
    disc.classList.add('is-rip');
  };

  const item = ({ key, dockLabelKey, Icon }) => {
    const on = place === key;
    const n = key === 'together' ? waiting : 0;
    return (
      <SectionLink
        key={key}
        tab={key}
        data-nav={key}
        className={`bottom-nav-item ${on ? 'active' : ''}`}
        current={on}
        onNavigate={onNavigate}
        onClickCapture={tick}
        aria-label={n ? t('tg.doorWaiting', { n }) : undefined}
      >
        <span className="bottom-nav-icon"><Icon size={24} /></span>
        <span className="bottom-nav-label">{t(dockLabelKey)}</span>
        {n > 0 && <span className="bottom-nav-badge" aria-hidden="true">{n > 9 ? '9+' : n}</span>}
      </SectionLink>
    );
  };

  const planOn = place === 'plan';
  return (
    <nav className="bottom-nav" ref={navRef} aria-label={t('nav.sectionsLabel')}>
      <span className="bottom-nav-ind" ref={indRef} aria-hidden="true" />
      <div className="bottom-nav-side is-l">
        {PLACE_ITEMS.filter((p) => p.side === 'l').map(item)}
      </div>
      <div className="bottom-nav-mid">
        <svg className="bottom-nav-shape" viewBox="0 0 88 98" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d={RISE_PATH} />
        </svg>
        {/* One link holds the disc and its word, so the word is the name a
            screen reader says and the whole rise is the target. */}
        <SectionLink
          tab="plan"
          data-nav="plan"
          className={`bottom-nav-plus${planOn ? ' active' : ''}`}
          current={planOn}
          onNavigate={onNavigate}
          onClickCapture={ripple}
          title={t(PLAN_ITEM.labelKey)}
        >
          <span className="bottom-nav-plus-disc">
            <PLAN_ITEM.Icon size={28} />
            <span className="bottom-nav-rip" aria-hidden="true" />
            {planInProgress && <span className="bottom-nav-draft" aria-hidden="true" />}
          </span>
          <span className="bottom-nav-plus-label">{t(planInProgress ? 'nav.continue' : 'nav.plan')}</span>
          {planInProgress && <span className="sr-only">{`, ${t('nav.planInProgress')}`}</span>}
        </SectionLink>
      </div>
      <div className="bottom-nav-side is-r">
        {PLACE_ITEMS.filter((p) => p.side === 'r').map(item)}
      </div>
    </nav>
  );
}

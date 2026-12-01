import React, { useRef } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { SectionLink, NavCount } from './AppHeader.jsx';
import { HouseIcon } from './HouseIcons.jsx';
import { useNavMarker } from '../lib/motion.js';

// The bar's own three places until the new dock replaces it (K1, reel tabs
// v2): the header's list now holds Home and Friends and leaves Plan out.
const PLACE_ITEMS = [
  { key: 'explore', labelKey: 'nav.explore', Icon: HouseIcon.signpost },
  { key: 'plan', labelKey: 'nav.plan', Icon: HouseIcon.route },
  { key: 'trips', labelKey: 'nav.myTrips', Icon: HouseIcon.ticket },
];

// Bottom navigation, PHONE only (hidden by CSS from 769 px, where the same
// places live in AppHeader). Equal slots of --tap-main (T496, roadmap 1.3a T1
// and 1.15): Explore, Plan and My trips. T905 (owner 2026-10-30): Account
// moved to the phone's slim header, at the right of the logo's row, as on a
// desktop. No plus and no
// chooser: Plan is the way in, and with nothing in progress it opens its own
// "Plan something new" page. Every slot is a link to its place's address.
export function BottomNav({
  // The place on screen; it carries the selected pill and aria-current.
  place,
  onNavigate,
  // The shortlist's size (count chip on My trips) and whether an unsaved
  // trip plan is in progress (the state dot on Plan).
  savedCount = 0, planInProgress = false,
}) {
  const { t, lang } = useI18n();
  const navRef = useRef(null);
  const markerRef = useRef(null);
  // The bar keeps its names while a list scrolls (G12 round 2, owner O2;
  // the ROADMAP I7 fold to icons is gone).
  // The place showing is one --select-bg pill behind its icon, sliding
  // between the slots (T391, rule R5).
  useNavMarker(navRef, markerRef, `${place}:${lang}:${savedCount}:${planInProgress}`, {
    itemSelector: '.bottom-nav-item.active', fit: 'icon', iconSelector: '.bottom-nav-icon',
  });

  return (
    <nav className="bottom-nav" ref={navRef} aria-label={t('nav.sectionsLabel')}>
      <span className="nav-marker" ref={markerRef} aria-hidden="true" />
      {PLACE_ITEMS.map(({ key, labelKey, Icon }) => {
        const on = place === key;
        return (
          <SectionLink
            key={key}
            tab={key}
            data-nav={key}
            className={`bottom-nav-item ${on ? 'active' : ''}`}
            current={on}
            onNavigate={onNavigate}
          >
            <span className="bottom-nav-icon">
              <Icon size={22} />
              {key === 'plan' && planInProgress && <span className="nav-dot" aria-hidden="true" />}
            </span>
            <span className="bottom-nav-label">{t(labelKey)}</span>
            {key === 'plan' && planInProgress && <span className="sr-only">{`, ${t('nav.planInProgress')}`}</span>}
            {key === 'trips' && <NavCount n={savedCount} />}
          </SectionLink>
        );
      })}
    </nav>
  );
}


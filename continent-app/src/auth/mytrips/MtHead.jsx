import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Tabs } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { PageFace } from '../../components/PageFace.jsx';

/**
 * The head of My trips on every tab (K1, owner 2026-12-10, head comp v1 B,
 * https://claude.ai/artifact/Umo2s7b5U3kKZvATT9HMi1): one quiet row, the
 * three tabs as a small switch whose chosen side is raised in cream (no
 * paint), then Add a booking as a round icon and the way to Account (your
 * face, or Sign in). From 1024 px the face lives in the app header and Add a
 * booking shows its word. No count on a tab (owner, round 1).
 *
 * "New trip" left the head: the dock's + and the header's "Plan a trip" are
 * that door at every width. The tabs stay real tabs (role tab, one panel).
 */
export function MtHead({ tab, onTab, onAddBooking }) {
  const { t } = useI18n();
  const tabs = [
    { id: 'trips', label: t('mt.tabTrips') },
    { id: 'saved', label: t('mt.tabSaved') },
    { id: 'europe', label: t('mt.tabEurope') },
  ];
  return (
    <>
      {/* Owner 2026-12-08: no visible title; the dock marks the place. The
          page keeps its name for a screen reader. */}
      <h1 className="sr-only">{t('saved.title')}</h1>
      <div className="mte-hrow">
        <div className="mte-seg">
          <Tabs label={t('saved.title')} tabs={tabs} value={tab} onChange={onTab} panelId="mytrips-panel" className="mte-seg-row" />
        </div>
        <div className="mte-tp">
          {onAddBooking && (
            <Pressable className="mte-plate mte-book" haptic="tick" onClick={onAddBooking} data-mte="book" aria-label={t('mt.addBooking')}>
              <HouseIcon.upload size={19} />
              <span className="mte-book-l" aria-hidden="true">{t('mt.addBooking')}</span>
            </Pressable>
          )}
          <span className="mte-sp" />
          <PageFace />
        </div>
      </div>
    </>
  );
}

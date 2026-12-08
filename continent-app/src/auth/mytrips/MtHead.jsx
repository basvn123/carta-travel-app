import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Tabs } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { PageFace } from '../../components/PageFace.jsx';

/**
 * The head of My trips on every tab (K1, reel tabs v2, checkpoint E round 4,
 * `mytrips-trips.png`): "Add a booking" as a cream plate with its word, the
 * way to Account at the right (your face, or Sign in), then the three tabs as words on one
 * sunken track. No count under a tab (owner, round 1).
 *
 * "New trip" left the head: the dock's + and the header's "Plan a trip" are
 * that door at every width. The tabs stay real tabs (role tab, one panel),
 * dressed as the track.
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
      <div className="mte-tp">
        {onAddBooking && (
          <Pressable className="mte-plate" haptic="tick" onClick={onAddBooking} data-mte="book">
            <HouseIcon.upload size={20} />
            <span>{t('mt.addBooking')}</span>
          </Pressable>
        )}
        <span className="mte-sp" />
        <PageFace />
      </div>
      {/* Owner 2026-12-08: no visible title; the dock marks the place, and
          the tabs come up under the plate. The page keeps its name for a
          screen reader. */}
      <h1 className="sr-only">{t('saved.title')}</h1>
      <div className="mte-seg">
        <Tabs label={t('saved.title')} tabs={tabs} value={tab} onChange={onTab} panelId="mytrips-panel" className="mte-seg-row" />
      </div>
    </>
  );
}

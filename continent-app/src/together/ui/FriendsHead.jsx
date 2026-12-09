import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { PageFace } from '../../components/PageFace.jsx';
import { StrokeText } from '../../planner/flow/PlanStage.jsx';

/**
 * The head of Friends (K1, reel tabs v2, checkpoint E, `friends-home.png`):
 * My trips' head, not a copy of it. The cream plate (here "Invite a friend",
 * passed in as `plate`), the way to Account at the right, then "Friends"
 * with the drawn stroke. The plate, the face and the title wear My trips'
 * classes (`mte-tp`, `mte-plate`, `mte-title`; 73-mytrips-ink.css).
 */
export function FriendsHead({ headRef, plate = null, end = null }) {
  const { t } = useI18n();
  return (
    <div className="fr-head">
      <div className="mte-tp">
        {plate}
        <span className="mte-sp" />
        {end}
        <PageFace />
      </div>
      <h1 className="mte-title" ref={headRef} tabIndex={-1} data-focus-quiet=""><StrokeText text={t('tg.title')} /></h1>
    </div>
  );
}

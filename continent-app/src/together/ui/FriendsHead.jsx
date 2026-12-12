import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { PageFace } from '../../components/PageFace.jsx';
import { StrokeText } from '../../planner/flow/PlanStage.jsx';

/**
 * The head of Friends (K1, owner 2026-12-10, comp round 2 frame 3):
 * "Friends" with the drawn stroke at the very top, on one row with what
 * the page passes as `end` (Invite, a cream plate) and the way to Account
 * at the right. Wears My trips' classes (`mte-tp`, `mte-plate`,
 * `mte-title`; 73-mytrips-ink.css).
 *
 * Round 3 (comp v6 board A4): the page may pass its own `face` in place of
 * the page face; Friends passes your face with the ring of what friends see
 * (home/SeenSheet.jsx). Account stays one tap away on every other root page.
 */
export function FriendsHead({ headRef, end = null, face = null }) {
  const { t } = useI18n();
  return (
    <div className="fr-head">
      <div className="mte-tp">
        <h1 className="mte-title" ref={headRef} tabIndex={-1} data-focus-quiet=""><StrokeText text={t('tg.title')} /></h1>
        <span className="mte-sp" />
        {end}
        {face || <PageFace />}
      </div>
    </div>
  );
}

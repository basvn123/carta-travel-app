import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { NewGroupForm } from '../ui/NewGroupForm.jsx';

/** A new kring, called "New group" (G16; K1, owner 2026-12-09, comp round 1
 *  C and D): the shared new screen (ui/NewGroupForm.jsx). A name is enough
 *  to go on; friends are faces, anyone else gets the group's link (082).
 *  preselect: friends ticked from the start (round 5: from a friend's page). */
export function NewCircle({ onBack, headRef, onCreated, preselect = [] }) {
  const { t } = useI18n();
  return (
    <NewGroupForm kind="circle" title={t('vr.newCircle')} goLabel={t('ng.next')} headRef={headRef}
      onBack={onBack} onCreated={onCreated} preselect={preselect} />
  );
}

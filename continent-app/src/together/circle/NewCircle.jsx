import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { NewGroupForm } from '../ui/NewGroupForm.jsx';

/** A new kring, called "New group" (G16; K1, owner 2026-12-09, comp round 1
 *  C and D): the shared new screen (ui/NewGroupForm.jsx). A name is enough
 *  to go on; friends are faces, anyone else gets the group's link (082). */
export function NewCircle({ onBack, headRef, onCreated, onFind }) {
  const { t } = useI18n();
  return (
    <NewGroupForm kind="circle" title={t('vr.newCircle')} goLabel={t('ng.next')} headRef={headRef}
      onBack={onBack} onCreated={onCreated} onFind={onFind} />
  );
}

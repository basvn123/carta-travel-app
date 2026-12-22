import React, { Suspense, lazy, useId } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { SheetShell } from '../../../browse/SheetShell.jsx';
import { HomeChoice } from './HomeChoice.jsx';
import { PartyChoice } from './PartyChoice.jsx';
import { SleepChoice } from './SleepChoice.jsx';
import { EatChoice } from './EatChoice.jsx';
import { PassportChoice } from './PassportChoice.jsx';
import '../../../styles/99-account-b.css';

// The taxonomy behind the interests is large, so it loads with its sheet.
const InterestsChoice = lazy(() => import('./InterestsChoice.jsx').then((m) => ({ default: m.InterestsChoice })));

const BODIES = {
  home: HomeChoice, party: PartyChoice, sleep: SleepChoice, eat: EatChoice, interests: InterestsChoice, passport: PassportChoice,
};

/**
 * One sheet for every choice on Account: a title that asks, a picture grid
 * or the control the app already has, and nothing about a trip or a price.
 *
 * From 769 px it stands in the middle of the screen rather than hanging off
 * its tile: the lower tiles leave 320 px under them there, too little for two
 * rows of pictures.
 */
export function ChoiceSheet({ id, open, onClose }) {
  const { t } = useI18n();
  const labelId = `${useId()}-choice`;
  const Body = BODIES[id];
  if (!open || !Body) return null;
  return (
    <SheetShell
      title={t(`choice.${id}Ask`)}
      labelId={labelId}
      className={`cho-sheet settings-sheet is-${id}`}
      closeLabel={t('a11y.close')}
      onClose={onClose}
    >
      {(close) => (
        <Suspense fallback={<div className="cho-wait" />}>
          <Body labelId={labelId} close={close} />
        </Suspense>
      )}
    </SheetShell>
  );
}

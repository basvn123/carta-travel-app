import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { Button } from '../../components/ui/index.js';

/**
 * The one question before something that cannot be undone (K1, checkpoint
 * E, `friends-block-confirm.png`; build plan section 3: Block only; every
 * other removal is the dark line with Undo). One line of what happens, the
 * act as the go pill in ink (never red), Cancel quiet under it. The pill
 * shows the call's working, done and failed states (`state`).
 */
export function ConfirmSheet({ title, line = '', act, onAct, onClose, state = null, failLine = '', labelId = 'fr-confirm-h' }) {
  const { t } = useI18n();
  return (
    <SheetShell title={title} onClose={onClose} labelId={labelId} width={420} className="fr-confirm">
      {line && <p className="fr-confirm-l">{line}</p>}
      <Button go block variant="primary" className="fr-confirm-go" haptic="confirm" loading={state === 'working'}
        state={state === 'done' || state === 'failed' ? state : null} onClick={onAct}>
        {state === 'failed' ? t('fr.tryAgain') : act}
      </Button>
      {state === 'failed' && failLine && <p className="fr-fail" role="alert">{failLine}</p>}
      <Button variant="quiet" block className="fr-confirm-no" onClick={onClose}>{t('friends.cancel')}</Button>
    </SheetShell>
  );
}

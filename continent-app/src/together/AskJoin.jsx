import React, { useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { useTogether, togetherActions } from './useTogether.js';
import { MiniButton } from './ui/MiniButton.jsx';

/**
 * "Ask to join" a friend's trip (T939, migration 057). It sends a request
 * to the trip's owner, who answers under Waiting for you on Friends; once
 * sent the button reads "Requested" with a tick and does nothing more. Drawn
 * only for a trip that has not ended, that you are not on yet, and only once
 * 057 exists. K1 (checkpoint E): the small button with working, done and
 * failed; a failure says so on the button and in one line under it.
 */
export function AskJoin({ trip, className = '' }) {
  const { t } = useI18n();
  const s = useTogether();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const id = trip?.tripPlanId;
  if (s.joinMissing || !id) return null;
  if (trip.endDate && trip.endDate < new Date().toISOString().slice(0, 10)) return null;
  if (s.myPlans.some((p) => p.id === id)) return null;
  const asked = s.joinMine.has(id);
  const ask = () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    togetherActions.askJoin(id).catch(() => setFailed(true)).finally(() => setBusy(false));
  };
  const state = asked ? 'done' : busy ? 'working' : failed ? 'failed' : null;
  return (
    <span className={`fr-askjoin ${className}`.trim()}>
      <MiniButton state={state} doneLabel={t('tg2.requested')} onClick={ask}>{t('tg2.askJoin')}</MiniButton>
      {failed && !busy && <span className="fr-askjoin-err" role="alert">{t('fr.failLine')}</span>}
    </span>
  );
}

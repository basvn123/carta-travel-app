import React, { useState } from 'react';
import { useI18n } from '../i18n/index.jsx';
import { Pressable } from '../components/ui/Pressable.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { useTogether, togetherActions } from './useTogether.js';
import { MiniButton } from './ui/MiniButton.jsx';

/**
 * "Ask to join" a friend's trip (T939, migration 057). It sends a request
 * to the trip's owner, who answers under Waiting for you on Friends; once
 * sent the button reads "Requested" with a tick and does nothing more. Drawn
 * only for a trip that has not ended, that you are not on yet, and only once
 * 057 exists. K1 (checkpoint E): the small button with working, done and
 * failed; a failure says so on the button and in one line under it.
 *
 * Round 5 (comp v13 A2): `icon` draws it as the 44 px cream disc with a
 * person and a plus at the end of a trip row; its name carries the trip
 * ("Vraag om mee te gaan: Split en Dubrovnik", from `label`).
 */
export function AskJoin({ trip, className = '', icon = false, label = '' }) {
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
  if (icon) {
    const name = label ? `${t('tg2.askJoin')}: ${label}` : t('tg2.askJoin');
    return (
      <span className={`fr-askjoin fp-ask ${className}`.trim()}>
        {state === 'done' ? (
          <span className="fp-ask-b is-done" role="img" aria-label={label ? `${t('tg2.requested')}: ${label}` : t('tg2.requested')}>
            <HouseIcon.check size={20} />
          </span>
        ) : (
          <Pressable className={`fp-ask-b${state ? ` is-${state}` : ''}`} haptic={state === 'failed' ? 'warn' : 'confirm'}
            aria-label={state === 'failed' ? `${t('fr.tryAgain')}: ${name}` : name}
            aria-busy={state === 'working' || undefined} aria-disabled={state === 'working' || undefined} onClick={ask}>
            {state === 'working' ? <span className="fr-mini-spin" aria-hidden="true" />
              : state === 'failed' ? <HouseIcon.retry size={20} /> : <HouseIcon.invite size={21} />}
          </Pressable>
        )}
        {failed && !busy && <span className="fr-askjoin-err" role="alert">{t('fr.failLine')}</span>}
      </span>
    );
  }
  return (
    <span className={`fr-askjoin ${className}`.trim()}>
      <MiniButton state={state} doneLabel={t('tg2.requested')} onClick={ask}>{t('tg2.askJoin')}</MiniButton>
      {failed && !busy && <span className="fr-askjoin-err" role="alert">{t('fr.failLine')}</span>}
    </span>
  );
}

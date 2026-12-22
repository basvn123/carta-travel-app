import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { tabHref } from '../../lib/urlState.js';
import trunk from '../../assets/clay/trunk.webp';
import cards from '../../assets/clay/cards.webp';
import table from '../../assets/clay/table.webp';
import { ApIcon } from './icons.jsx';
import { StepLink } from './parts.jsx';

/**
 * Where to go next: Reizen, Bewaard and Vrienden, each with its picture and
 * how many there are. A count that is still coming holds its place; a zero or
 * a count that could not be read is left out, and the door still opens.
 */
export function Doors({ facts, onTrips, onSaved, onFriends }) {
  const { t } = useI18n();
  const doors = [
    { id: 'trips', picture: trunk, n: facts.trips, wait: !facts.loaded, label: t('ac.nTrips'), href: tabHref('trips'), go: onTrips },
    { id: 'saved', picture: cards, n: facts.saves, wait: false, label: t('ac.nSaves'), href: tabHref('trips'), go: onSaved },
    { id: 'friends', picture: table, n: facts.friends, wait: !facts.loaded, label: t('ac.nFriends'), href: tabHref('together'), go: onFriends },
  ];
  return (
    <div className="ap-doors">
      {doors.map((d) => (
        <StepLink key={d.id} className={`ap-door is-${d.id}`} href={d.href} onStep={d.go}>
          <img src={d.picture} alt="" />
          <b>{d.n || (d.n == null && d.wait ? <i className="ap-wait" aria-hidden="true" /> : null)}</b>
          <span>{d.label}</span>
        </StepLink>
      ))}
    </div>
  );
}

/** The first steps of a new account; each goes once it is done. */
export function FirstSteps({ facts, onPlanTrip, onAddFriend }) {
  const { t } = useI18n();
  const steps = [
    facts.trips === 0 && { id: 'trip', picture: trunk, label: t('acp.firstTrip'), href: tabHref('planstart'), go: onPlanTrip },
    facts.friends === 0 && { id: 'friend', picture: table, label: t('acp.addFriend'), href: tabHref('together', undefined, { view: 'add' }), go: onAddFriend },
  ].filter(Boolean);
  if (!steps.length) return null;
  return (
    <section className="ap-steps" aria-labelledby="ap-steps-h">
      <h2 className="ap-h2" id="ap-steps-h">{t('acp.start')}</h2>
      <div className="ap-steps-card">
        {steps.map((s) => (
          <StepLink key={s.id} className="ap-step" href={s.href} onStep={s.go}>
            <span className="ap-step-im"><img src={s.picture} alt="" /></span>
            <b>{s.label}</b>
            <ApIcon.chev size={20} stroke={2.4} />
          </StepLink>
        ))}
      </div>
    </section>
  );
}

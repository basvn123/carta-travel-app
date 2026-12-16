import React from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { Postcard } from './Postcard.jsx';

/** Two blank tickets waiting for a date. */
function Tickets() {
  return (
    <>
      <span className="ptr-e-tkt is-back"><i /><i /></span>
      <span className="ptr-e-tkt is-front"><i /><i /><HouseIcon.calendar size={18} /></span>
    </>
  );
}

/** A postcard with a route and nothing on it yet. */
function Card() {
  return <span className="ptr-e-card"><Postcard seed="planning" stops={3} small /></span>;
}

/** A postcard of a trip gone by, and a blank one with a plus: add yours. */
function Past() {
  return (
    <>
      <span className="ptr-e-old"><Postcard seed="past" stops={2} small /></span>
      <span className="ptr-e-add"><HouseIcon.plus size={34} /></span>
    </>
  );
}

const PICTURE = { upcoming: Tickets, planning: Card, past: Past };
const ICON = { upcoming: 'calendar', planning: 'plus', past: 'plus' };

/**
 * An empty segment (K1, Plan round 1, owner notes 71d and 73a, comp v5
 * states): no card behind it, a drawing that floats on the ground with its
 * soft shadow, one line and one button. Upcoming and planning start a new
 * trip; past adds a trip already made, so that door is always reachable.
 */
export function EmptyTab({ tab, onGo }) {
  const { t } = useI18n();
  const Picture = PICTURE[tab];
  const Icon = HouseIcon[ICON[tab]];
  return (
    <div className={`ptr-empty is-${tab}`}>
      <span className="ptr-e-pic" aria-hidden="true"><Picture /></span>
      <p className="ptr-e-line">{t(`pf.home.empty.${tab}`)}</p>
      {onGo && (
        <Pressable className="ptr-e-go" haptic="tick" onClick={onGo}>
          <Icon size={18} />
          <span>{t(`pf.home.emptyGo.${tab}`)}</span>
        </Pressable>
      )}
    </div>
  );
}

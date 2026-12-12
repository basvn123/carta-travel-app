import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Face } from '../ui/Face.jsx';
import { dateLocale } from '../parts.jsx';

/**
 * NextDock (K1, Friends round 4, comp v7 V7Groep and V7Leeg; decision.md
 * "The group page at 390" item 5): one line above the dock with your next
 * move ("Geef je data", "Stem voor zondag 20:00"), on a terracotta disc. When
 * the group waits on others it is quiet: their faces and "Wacht op Ana en
 * Sam", no paint. With nothing waiting it is not there at all. A tap opens
 * the step the line names.
 *
 *   move        nextMove() (nextStep.js), or null
 *   me          your id, for the faces' tones
 *   person(id)  { id, name, emoji } of a member
 *   listNames(names)  the names joined in the reader's language
 *   onOpen(view)
 *   className   where it stands (the sticky line on a phone, the Kosten column on a desktop)
 */
const ICON = { invite: 'invite', dates: 'calendar', propose: 'pin', vote: 'heartSolid', airport: 'flight', make: 'check' };

/* "zondag 20:00" within a week, else "4 april 20:00": a deadline as a time, never "nog 1d 6u" (critic). */
function when(iso, lang) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const loc = dateLocale(lang);
  const soon = d.getTime() - Date.now() < 6 * 86400000;
  const day = soon
    ? new Intl.DateTimeFormat(loc, { weekday: 'long' }).format(d)
    : new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long' }).format(d);
  const time = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit' }).format(d);
  return `${day} ${time}`;
}

export function NextDock({ move, me, person, listNames, onOpen, className = '' }) {
  const { t, lang } = useI18n();
  if (!move) return null;
  const people = (move.people || []).map(person).filter(Boolean);
  let text = '';
  switch (move.kind) {
    case 'invite': text = t('f4.nInvite'); break;
    case 'dates': text = t('f4.nDates'); break;
    case 'propose': text = t('f4.nPropose'); break;
    case 'vote': text = move.at ? t('f4.nVoteBy', { when: when(move.at, lang) }) : t('f4.nVote'); break;
    case 'airport': text = t('f4.nAirport'); break;
    case 'make': text = t('f4.tMake'); break;
    default: text = t('f4.nWait', { names: listNames(people.map((p) => p.name)) });
  }
  const Icon = HouseIcon[ICON[move.kind]] || null;
  return (
    <div className={`f4-next${move.mine ? ' is-mine' : ' is-quiet'}${className ? ` ${className}` : ''}`} data-kind={move.kind}>
      <Pressable className="f4-next-go" haptic="tick" onClick={() => onOpen(move.view)}>
        {move.mine && Icon ? (
          <span className="f4-next-disc" aria-hidden="true"><Icon size={20} /></span>
        ) : (
          <span className="f4-next-faces" aria-hidden="true">
            {people.slice(0, 3).map((p) => <Face key={p.id} id={p.id} me={me} name={p.name} emoji={p.emoji} size="xs" />)}
          </span>
        )}
        <b className="f4-next-t">{text}</b>
        <HouseIcon.arrow size={20} aria-hidden="true" className="f4-next-arrow" />
      </Pressable>
    </div>
  );
}

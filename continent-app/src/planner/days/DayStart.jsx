import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, Money } from '../../components/ui/index.js';
import { BedIcon, ClockIcon, PlusIcon, TicketIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { fmtClockLoose } from '../daySchedule.js';
import { fmtKm } from '../dayFormat.js';

/**
 * Start your day (T898; K1, judgement trips 3): one row of sand pills under
 * the day's name, as the comp's "4 stops, 6.4 km on foot": the stops, the
 * walking, when to leave, the tickets the day holds and the bed it ends at.
 * Only facts Viantra has; no white card and no day price (owner, stage 7).
 * A walk too long to walk shows as a pill only while one is flagged. An
 * empty day says so and offers the two ways to fill it.
 *
 *   stops, walkKm, flagged, leaveMin, tickets { known, perPerson },
 *   stayLabel, onPlan, onAdd
 */
export function DayStart({ stops = 0, walkKm = 0, flagged = 0, leaveMin = null, tickets = null, stayLabel = '', onPlan = null, onAdd = null }) {
  const { t, lang } = useI18n();
  if (!stops) {
    return (
      <section className="dst is-empty" aria-labelledby="dst-h">
        <h2 className="dst-h" id="dst-h">{t('dst.empty')}</h2>
        <div className="dst-acts">
          {onPlan && <Button variant="primary" size="sm" iconStart={<HouseIcon.fillDays size={16} />} onClick={onPlan}>{t('dst.plan')}</Button>}
          {onAdd && <Button variant="secondary" size="sm" iconStart={<PlusIcon size={16} />} onClick={onAdd}>{t('dst.add')}</Button>}
        </div>
      </section>
    );
  }
  const chips = [
    { k: 'stops', Icon: HouseIcon.pin, text: t(stops === 1 ? 'day.statStop' : 'day.statStops', { n: stops }) },
    walkKm > 0 && { k: 'walk', Icon: HouseIcon.walk, text: t('dayws.kmOnFoot', { km: fmtKm(walkKm, lang) }) },
    leaveMin != null && { k: 'leave', Icon: ClockIcon, text: t('dst.leave', { time: fmtClockLoose(leaveMin) }) },
    tickets?.known > 0 && {
      k: 'tickets', Icon: TicketIcon, sr: t('dst.tickets'),
      text: tickets.perPerson > 0 ? <Money value={tickets.perPerson} precision="whole" /> : t('dst.ticketsN', { n: tickets.known }),
    },
    stayLabel && { k: 'bed', Icon: BedIcon, sr: t('dst.bed'), text: stayLabel },
    flagged > 0 && { k: 'flag', Icon: HouseIcon.walk, text: t(flagged === 1 ? 'day.chipLongWalk' : 'day.chipLongWalks', { n: flagged }), warn: true },
  ].filter(Boolean);
  return (
    <ul className="dst-chips" aria-label={t('dayws.summaryAria')}>
      {chips.map(({ k, Icon, text, sr, warn }) => (
        <li key={k} className={`dst-chip${warn ? ' is-warn' : ''}`} data-k={k}>
          <Icon size={16} aria-hidden="true" />
          {sr && <span className="sr-only">{sr} </span>}
          <span className="dst-chip-t">{text}</span>
        </li>
      ))}
    </ul>
  );
}

import React, { useId, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { BedIcon, CheckIcon, ClockIcon, PlusIcon, ShoeIcon, SunIcon, TicketIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { fmtClockLoose } from '../daySchedule.js';
import { fmtKm } from '../dayFormat.js';
import { formatSteps, kmToSteps } from '../../lib/steps.js';
import { formatMoney } from '../../lib/money.js';

/**
 * Start your day (T898; K1, judgement trips 3): one row of sand pills under
 * the day's name, as the comp's "22° sunny, 6.4 km on foot": the stops, the
 * walking and its steps, the hours, the town's usual high that month, the
 * tickets the day holds and the bed it ends at. Only facts Viantra has; no
 * white card and no day price (owner, stage 7). Judgement trips 4: the
 * usual high, "about n steps", the day's end and the walk check's state
 * came back from the old card and summary. A checked walk carries a tick; a
 * walk too long shows as a pill while flagged; checking and offline say so
 * on a quiet line, so an unchecked day never looks like a checked one. An
 * empty day says so and offers the two ways to fill it.
 *
 *   stops, walkKm, flagged, route ('checking' | 'checked' | 'flagged' |
 *   'offline'), leaveMin, endMin, highC, tickets { known, unknown, perPerson },
 *   stayLabel, onPlan, onAdd
 */
export function DayStart({
  stops = 0, walkKm = 0, flagged = 0, route = null, leaveMin = null, endMin = null, highC = null,
  tickets = null, stayLabel = '', onPlan = null, weekday = '',
  // K1 trip overview 5b: a trip's empty day as the comp's drawing.
  drawn = false,
}) {
  const { t, lang } = useI18n();
  const [more, setMore] = useState(false);
  const restId = useId();
  if (!stops && drawn) {
    // K1 trip overview 5b (comp v4 section 5): a small line drawing, the
    // house, a dotted path and a flag, over "Nothing planned yet"; the one
    // Add a stop and the ideas follow (DayPlanPanel, DayIdeas).
    return (
      <section className="dst is-empty is-drawn" aria-labelledby="dst-h">
        <svg className="dst-draw" viewBox="0 0 190 86" aria-hidden="true" focusable="false">
          <path d="M18 74h22M22 74V58l7-6 7 6v16M27 74v-7h4v7" />
          <path className="dst-draw-path" d="M44 70 C 70 70, 70 46, 96 48 S 130 64, 150 40" />
          <path className="dst-draw-flag" d="M152 38V8l20 7-20 7" />
          <circle className="dst-draw-dot" cx="152" cy="40" r="3" />
        </svg>
        <h2 className="dst-h" id="dst-h">{t('dst.empty')}</h2>
      </section>
    );
  }
  if (!stops) {
    // Judgement plan B (the approved "An empty day"): the picture and one
    // line; "Add a stop" ends the dashed stops under it (DayPlanPanel) and
    // Ask Viantra is the pinned door.
    return (
      <section className="dst is-empty" aria-labelledby="dst-h">
        {/* Judgement plan B2 days 7: the comp's small scene, a tinted blob
            with a dashed arc, a dot and a leaf, the building as a solid
            mark and the plus on its own paper disc. */}
        <span className="dst-scene" aria-hidden="true">
          <span className="dst-scene-blob" />
          <svg className="dst-scene-arc" viewBox="0 0 196 150" focusable="false">
            <path d="M18 124 C 44 62, 118 22, 182 40" fill="none" stroke="currentColor" strokeOpacity=".26" strokeWidth="2" strokeDasharray="3 6" strokeLinecap="round" />
          </svg>
          <b className="dst-scene-dot" />
          <b className="dst-scene-leaf" />
          <span className="dst-scene-mark"><HouseIcon.goalCulture size={60} /></span>
          <i><PlusIcon size={18} /></i>
        </span>
        <h2 className="dst-h" id="dst-h">{weekday ? t('day.emptyFor', { weekday }) : t('dst.empty')}</h2>
        {onPlan && (
          <div className="dst-acts">
            <Button variant="quiet" size="sm" iconStart={<HouseIcon.fillDays size={16} />} haptic="tick" onClick={onPlan}>{t('dst.plan')}</Button>
          </div>
        )}
      </section>
    );
  }
  // The walk check only speaks for a day with a walk between two stops (as
  // the old summary did).
  const walkState = stops > 1 ? route : null;
  const steps = walkKm > 0 ? kmToSteps(walkKm) : 0;
  const chips = [
    { k: 'stops', Icon: HouseIcon.pin, text: t(stops === 1 ? 'day.statStop' : 'day.statStops', { n: stops }) },
    walkKm > 0 && {
      // The walker leads, as the picture draws it; a checked walk keeps its small tick after the words.
      k: 'walk', Icon: HouseIcon.walker, text: t('dayws.kmOnFoot', { km: fmtKm(walkKm, lang) }),
      tick: walkState === 'checked',
      srAfter: walkState === 'checked' ? t('dayws.routeChecked') : '',
    },
    steps > 0 && { k: 'steps', Icon: ShoeIcon, text: t('dayws.aboutSteps', { n: formatSteps(steps, lang) }) },
    leaveMin != null && {
      k: 'leave', Icon: ClockIcon,
      // The span says when the day starts and when it ends, as the old
      // summary's "09:30 to 17:00"; "Leave" alone lost the end.
      text: endMin != null ? t('dayws.timeSpan', { from: fmtClockLoose(leaveMin), to: fmtClockLoose(endMin) }) : t('dst.leave', { time: fmtClockLoose(leaveMin) }),
    },
    highC != null && { k: 'high', Icon: SunIcon, sr: t('dst.high'), text: t('dst.highC', { n: Math.round(highC) }) },
    // Judgement trips 4: with some tickets "Not yet" the known sum is not
    // the day's tickets; it says "so far" and how many are not priced.
    (tickets?.known > 0 || tickets?.unknown > 0) && {
      k: 'tickets', Icon: TicketIcon, sr: t('dst.tickets'),
      // The bar's third cell only when every ticket is priced (the comp's
      // "planned"); with one "Not yet" the longer honest line sits below.
      bar: !(tickets.unknown > 0) && tickets.perPerson > 0,
      text: tickets.unknown > 0
        ? (tickets.perPerson > 0
          ? t('dst.ticketsSoFar', { price: formatMoney(tickets.perPerson, { locale: lang }), n: tickets.unknown })
          : t('dst.ticketsNotYet', { n: tickets.unknown }))
        : tickets.perPerson > 0 ? t('dst.planned', { price: formatMoney(tickets.perPerson, { locale: lang }) }) : t('dst.ticketsN', { n: tickets.known }),
    },
    stayLabel && { k: 'bed', Icon: BedIcon, sr: t('dst.bed'), text: stayLabel },
    flagged > 0 && { k: 'flag', Icon: HouseIcon.walker, text: t(flagged === 1 ? 'day.chipLongWalk' : 'day.chipLongWalks', { n: flagged }), warn: true },
  ].filter(Boolean);
  const note = walkState === 'offline' ? t('dayws.routeOffline') : walkState === 'checking' ? t('dayws.routeChecking') : '';
  // Judgement plan B (the comp's facts row): one cream bar of three cells
  // (the stops, the walking, then the priced tickets or the day's hours);
  // every other fact the day holds follows as one quiet line under it.
  const third = chips.find((c) => c.bar) || chips.find((c) => c.k === 'leave');
  const bar = chips.filter((c) => c.k === 'stops' || c.k === 'walk' || c === third);
  const rest = chips.filter((c) => !bar.includes(c));
  const cell = ({ k, Icon, text, sr, srAfter, warn, tick }) => (
    <li key={k} className={`dst-chip${warn ? ' is-warn' : ''}`} data-k={k}>
      <Icon size={16} aria-hidden="true" />
      {sr && <span className="sr-only">{sr} </span>}
      <span className="dst-chip-t">{text}</span>
      {tick && <CheckIcon size={12} className="dst-chip-tick" aria-hidden="true" />}
      {srAfter && <span className="sr-only">, {srAfter}</span>}
    </li>
  );
  return (
    <div className="dst-facts-row">
      {/* Judgement plan B2: one facts row as the picture. A tap on it shows
          the day's other facts (the steps, the usual high, the tickets, the
          bed, a long walk) on the quiet line under it. */}
      <div className="dst-bar-wrap">
        <ul className="dst-chips is-bar" aria-label={t('dayws.summaryAria')}>{bar.map(cell)}</ul>
        {rest.length > 0 && (
          <Pressable type="button" className="dst-bar-more" haptic="tick" aria-expanded={more} aria-controls={restId}
            aria-label={`${t('dayws.summaryAria')}, ${t(more ? 'detail.showLess' : 'budget.showMore')}`} onClick={() => setMore((v) => !v)} />
        )}
      </div>
      {rest.length > 0 && <ul className="dst-chips is-rest" id={restId} hidden={!more}>{rest.map(cell)}</ul>}
      {note && <p className={`dst-note is-${walkState}`} role="status">{note}</p>}
    </div>
  );
}

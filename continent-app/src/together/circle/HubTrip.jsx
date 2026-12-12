import React from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { formatMoney } from '../../lib/money.js';
import { DayStrip } from '../../planner/trip/DayStrip.jsx';
import { EmptyPass } from '../../planner/trip/EmptyPass.jsx';
import { Face } from '../ui/Face.jsx';
import { fmtShort } from '../parts.jsx';
// The day strip's own look lives with the trip page (as DayBody.jsx imports it).
import '../../planner/TripSummary.css';

/**
 * "Jullie reis" (K1, Friends round 4, comp v7 V7Groep, V7Leeg, V7Desktop;
 * owner note 62 i): the group's trip in the making, drawn with Reizen's own
 * parts. Once a place leads: the best window's days (DayStrip), your way
 * there as Reizen's boarding pass (EmptyPass, nothing booked) and one figure,
 * your trip all in. Before a place: a drawn map and "Stel een plek voor".
 * The days and the pass open Reis; the figure too.
 *
 *   lead, leadName   the leading proposal and its name, or null
 *   win              the best window ({ start, end, nights }) or null
 *   codes            { from, to } your airport and the place's, either may be missing
 *   figure           your trip all in (hubFacts.tripFigure, lane G's seam), or null: "Not yet"
 *   faces            the joined members, for the faces beside the figure
 *   me, onOpen(view)
 */
export function HubTrip({ lead, leadName, win, codes, figure, faces, me, onOpen }) {
  const { t, lang } = useI18n();
  if (!lead) {
    return (
      <section className="f3-hub-sec f4-trip is-empty" aria-labelledby="f4-trip-h">
        <div className="f3-hub-lbl"><h2 id="f4-trip-h">{t('f4.trip')}</h2></div>
        <svg className="f4-trip-map" viewBox="0 0 340 240" aria-hidden="true" focusable="false">
          <ellipse className="is-shade" cx="170" cy="226" rx="120" ry="8" />
          <path className="is-p1" d="M58 38l96-18v188l-96 16z" />
          <path className="is-p2" d="M154 20l96 22v188l-96-22z" />
          <path className="is-p3" d="M250 42l70-14v188l-70 14z" />
          <path className="is-route" d="M90 160c40-8 70-6 96-30s40-48 86-44" />
          <circle className="is-start" cx="90" cy="160" r="9" />
          <path className="is-pin" d="M274 106s-17-15-17-27a17 17 0 0 1 34 0c0 12-17 27-17 27z" />
          <circle className="is-pin-dot" cx="274" cy="79" r="6" />
        </svg>
        <Pressable className="f4-trip-propose" haptic="tick" onClick={() => onOpen('circlevote')}>
          <HouseIcon.pin size={20} /><span>{t('f4.nPropose')}</span>
        </Pressable>
      </section>
    );
  }
  const j = t('friends.dateJoin');
  const stops = win?.nights ? [{ nights: win.nights, dest: { city: leadName } }] : null;
  return (
    <section className="f3-hub-sec f4-trip" aria-labelledby="f4-trip-h">
      <div className="f3-hub-lbl f4-trip-lbl">
        <h2 id="f4-trip-h">{t('f4.trip')}</h2>
        {win && <span className="f3-hub-sub f4-trip-when">{fmtShort(win.start, win.end, lang, j)}</span>}
      </div>
      <div className="f4-trip-body">
        {stops && (
          <div className="f4-trip-days">
            <DayStrip stopDetails={stops} tripStart={win.start} chosen={0} />
          </div>
        )}
        {codes?.from && codes?.to && (
          <div className="f4-trip-pass">
            <EmptyPass dir="out" from={codes.from} to={codes.to} cityOf={{ [codes.to]: leadName }} date={win?.start || ''} />
            {/* The whole pass opens Reis; its own foot (Book, More) lives there. */}
            <Pressable className="f4-trip-hit" haptic="tick" aria-label={`${t('fr.stepTravel')}: ${t('itin.flightOut')} ${codes.from} ${codes.to}`}
              onClick={() => onOpen('circleflights')} />
          </div>
        )}
        <div className="f4-trip-fig">
          <Pressable className="f4-trip-total" haptic="tick" onClick={() => onOpen('circleflights')}>
            {figure != null
              ? <span className="f4-trip-num num">{formatMoney(figure, { precision: 'whole', locale: lang })}</span>
              : <span className="f4-trip-num is-not">{t('f4.notYet')}</span>}
            <span className="f3-hub-sub">{t('f4.tripEach')}</span>
          </Pressable>
          <span className="f4-trip-faces" aria-hidden="true">
            {faces.slice(0, 3).map((p) => <Face key={p.id} id={p.id} me={me} name={p.name} emoji={p.emoji} size="s" />)}
          </span>
        </div>
      </div>
    </section>
  );
}

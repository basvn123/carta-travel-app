import React, { useMemo, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { tabHref } from '../../../lib/urlState.js';
import { HeroImage } from '../../../components/HeroImage.jsx';
import { Segmented } from '../../../components/ui/index.js';
import { countdownText } from '../../trip/tripHead.js';
import { useBcp47 } from '../flowHooks.js';
import { Scene, TripCover } from './Scene.jsx';
import { TripMore } from './TripMore.jsx';
import { DraftCard } from './DraftCard.jsx';
import { EmptyTab } from './EmptyTab.jsx';
import { TABS, dayBar, firstTab, tripsByState } from './tripsModel.js';
import { nightsText, whenLine } from './tripText.js';
import { door } from './door.js';
import '../../../styles/96-plan-r1-trips.css';

/** The days of a trip under way: one segment a day, the days gone filled, today ringed. */
function DayBar({ bar }) {
  if (bar.cells) {
    return (
      <span className="ptr-days" aria-hidden="true">
        {Array.from({ length: bar.days }, (_, i) => (
          <i key={i} className={i < bar.at - 1 ? 'is-done' : i === bar.at - 1 ? 'is-now' : ''} />
        ))}
      </span>
    );
  }
  return (
    <span className="ptr-days is-bar" aria-hidden="true">
      <i style={{ '--ptr-fill': bar.at / bar.days }} />
    </span>
  );
}

/**
 * The next trip (T903; Plan round 1, comp v1 phone A): the nearest dated
 * trip as one tall photo card, the countdown a cream chip on it, the name
 * and its dates on the fade, and while the trip is under way one segment
 * per day under them, today marked. A trip with no photo stands on
 * Viantra's packed trunk (Scene). More sits beside the link, never inside it.
 */
function NextCard({ trip, onOpen, onDelete }) {
  const { t } = useI18n();
  const bcp47 = useBcp47();
  const cd = trip.start ? countdownText(t, trip.start, trip.end) : '';
  const bar = dayBar(trip.start, trip.end);
  const facts = [whenLine(t, trip, bcp47), nightsText(t, trip)].filter(Boolean).join(', ');
  return (
    <div className="ptr-next">
      <a className="ptr-next-hit" href={tabHref('trip')} onClick={door(onOpen)}>
        <span className="ptr-next-media" aria-hidden="true">
          {trip.cover
            ? <HeroImage url={trip.cover} city={trip.name} className="ptr-img" maxWidth={1280} ratio={[4, 3]} sizes="(min-width: 1024px) 640px, 100vw" />
            : <Scene />}
        </span>
        {cd && <span className="ptr-next-cd">{cd}</span>}
        <span className="ptr-next-txt">
          <span className="ptr-next-name">{trip.name}</span>
          <span className="ptr-next-facts">{facts}</span>
          {bar && <DayBar bar={bar} />}
        </span>
      </a>
      {onDelete && (
        <span className="ptr-next-more">
          <TripMore trip={trip} sub={facts} onOpen={onOpen} onDelete={onDelete} />
        </span>
      )}
    </div>
  );
}

/**
 * A dated trip (upcoming or past) as a square tile on the rail (T988): the
 * photo, or the packed trunk with its nights on it, the name and the dates
 * under it.
 */
function RailCard({ trip, onOpen, onDelete, openKey }) {
  const { t } = useI18n();
  const bcp47 = useBcp47();
  const when = whenLine(t, trip, bcp47);
  const nights = trip.cover ? '' : nightsText(t, trip);
  return (
    <li className="ptr-tile">
      <a className="ptr-tile-hit" href={tabHref('trip')} onClick={door(onOpen)}>
        <span className="ptr-tile-media">
          <TripCover trip={trip} sizes="(min-width: 769px) 200px, 50vw" />
          {nights && <span className="ptr-tile-chip">{nights}</span>}
        </span>
        <span className="ptr-tile-name">{trip.name}</span>
        <span className="ptr-tile-when">{when}</span>
      </a>
      {onDelete && (
        <span className="ptr-tile-more">
          <TripMore trip={trip} sub={when} onOpen={onOpen} openKey={openKey} onDelete={onDelete} />
        </span>
      )}
    </li>
  );
}

/**
 * Your trips on Plan home (K1, Plan round 1, lane R; owner notes 71c and
 * 71d, comp v5): the title, the three segments on a sand track with a
 * terracotta thumb that springs between them (no counts), and the segment's
 * own panel. Upcoming: the next trip and a rail of the rest. Planning: one
 * card per draft. Past: a rail. An empty segment is a drawing, one line and
 * one button. It shows with or without trips, so a past trip can always be
 * added.
 *
 *   trips              [{ id, name, cover, start, end, months, nights,
 *                        stopCount, updatedAt, account, where? }]
 *   onOpenTrip(trip)   that trip, in the trip planner
 *   onDeleteTrip(trip) after its confirm
 *   onStart({})        a new trip (the upcoming and planning empty states)
 *   onAddPast()        the past-trip form (the past empty state)
 */
export function TripsSection({ trips = [], onOpenTrip, onDeleteTrip, onStart, onAddPast = null }) {
  const { t } = useI18n();
  const byState = useMemo(() => tripsByState(trips), [trips]);
  const [picked, setPicked] = useState(null);
  const on = picked || firstTab(byState);
  const list = byState[on];
  const at = TABS.indexOf(on);
  const empties = byState.planning.filter((x) => !x.account && !x.stopCount && !x.start);
  const del = (trip) => (onDeleteTrip ? () => onDeleteTrip(trip) : null);
  const open = (trip) => () => onOpenTrip(trip);
  const rail = on === 'upcoming' ? list.slice(1) : list;
  const go = on === 'past' ? onAddPast : onStart ? () => onStart({}) : null;
  // The drafts' More clears every empty draft at once, after its row asks (T904).
  const clear = onDeleteTrip && empties.length ? () => empties.forEach(onDeleteTrip) : null;
  // A past trip opens to look back; an upcoming one goes on being planned.
  const openKey = on === 'past' ? 'pf.home.more.open' : 'pf.home.next.go';

  return (
    <section className="pfh-mine pfa ptr" style={{ '--t': 320 }} aria-labelledby="ptr-h">
      <h2 className="pfx-h ptr-h" id="ptr-h">{t('pf.home.tripsTitle')}</h2>
      <div className="ptr-seg" style={{ '--ptr-at': at }}>
        <Segmented block label={t('pf.home.tripsTitle')} value={on}
          onChange={setPicked}
          options={TABS.map((k) => ({ value: k, label: t(`pf.home.tab.${k}`) }))} />
      </div>
      <div className="ptr-panel" role="region" aria-label={t(`pf.home.tab.${on}`)} key={on}>
        {list.length === 0 && <EmptyTab tab={on} onGo={go} />}
        {on === 'planning' && list.length > 0 && (
          <ul className="ptr-drafts">
            {list.map((trip) => (
              <DraftCard key={trip.id} trip={trip} onOpen={open(trip)} onDelete={del(trip)}
                clearCount={empties.length} onClear={clear} />
            ))}
          </ul>
        )}
        {on !== 'planning' && list.length > 0 && (
          <>
            {on === 'upcoming' && <NextCard trip={list[0]} onOpen={open(list[0])} onDelete={del(list[0])} />}
            {rail.length > 0 && (
              <ul className="ptr-rail">
                {rail.map((trip) => <RailCard key={trip.id} trip={trip} onOpen={open(trip)} onDelete={del(trip)} openKey={openKey} />)}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}

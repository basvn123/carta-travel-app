import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n/index.jsx';
import { Button, Segmented } from '../components/ui/index.js';
import { Pressable } from '../components/ui/Pressable.jsx';
import { HouseIcon } from '../components/HouseIcons.jsx';
import { HeroImage } from '../components/HeroImage.jsx';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import { listTripCoplanners } from '../auth/coplanners.js';
import { IS_FRIENDS_MOCK } from './friendsMock.js';
import { useTogether } from './useTogether.js';
import { dateLocale, fmtShort } from './dates.js';
import { nameOf } from './parts.jsx';
import { usePlaceNames, joinNames } from './PlaceName.jsx';
import { Face } from './ui/Face.jsx';
import { AskJoin } from './AskJoin.jsx';
import { nightsOf, daysUntil, emptyOf } from './friendTrips.js';
import '../styles/95-friends-r5-people.css';

/**
 * The parts of a friend's page that show her trips (K1, Friends round 5,
 * comp v13 boards A to A4; owner notes 67a, 68d, 68e and 69): your trip
 * together as a photo card with "Plan samen een dag" under it, her trips as
 * one sand card with a fan of photos that opens them in a full screen sheet
 * (Komend and Geweest, each trip a sand card with a calendar leaf), and the
 * empty state of two blank postcards with its one way on.
 */

/** The ids of your own plans this friend is an accepted co-planner on. */
// eslint-disable-next-line react-refresh/only-export-components -- a hook beside the parts that read it
export function useWithFriend(friendId) {
  const s = useTogether();
  const own = s.myPlans
    .filter((p) => !p.coplan && p.id && !String(p.id).startsWith('local'))
    .sort((a, b) => String(b.start_date || '').localeCompare(String(a.start_date || '')))
    .slice(0, 12)
    .map((p) => p.id);
  const key = own.join(',');
  const [found, setFound] = useState(() => new Set());
  useEffect(() => {
    if (IS_FRIENDS_MOCK || !friendId || !s.signedIn || !key) return undefined;
    let live = true;
    // The same read as My trips' "Sam joins" (JoinsLine), once per plan.
    Promise.all(key.split(',').map((id) => listTripCoplanners(id)
      .then((rows) => (rows.some((r) => r.userId === friendId && r.status === 'accepted') ? id : null))
      .catch(() => null)))
      .then((hits) => { if (live) setFound(new Set(hits.filter(Boolean))); });
    return () => { live = false; };
  }, [friendId, key, s.signedIn]);
  const mock = useMemo(() => new Set(Object.entries(s.coplannersByPlan || {})
    .filter(([, co]) => co.some((c) => c.userId === friendId)).map(([pid]) => pid)), [s.coplannersByPlan, friendId]);
  return IS_FRIENDS_MOCK ? mock : found;
}

/** A trip's name in the reader's language: its label, else its places. */
// eslint-disable-next-line react-refresh/only-export-components -- a hook beside the parts that read it
export function useTripNames(destinations, trips) {
  const { lang } = useI18n();
  const placeName = usePlaceNames(destinations, trips.flatMap((tr) => tr.destinationIds));
  return (tr) => tr.label || (tr.destinationIds.length
    ? joinNames(tr.destinationIds.map((id, i) => placeName(id, tr.cities[i] || '')), lang)
    : joinNames(tr.cities, lang));
}

const photoOf = (tr, destinations) => tr.destinationIds.map((id) => destinations?.[id]).find((d) => d?.image?.url) || null;

/** Two blank postcards, drawn (comp v13 A3, POSTCARDS); colours from the tokens. */
export function Postcards() {
  return (
    <svg className="fp-cards" viewBox="0 0 132 96" aria-hidden="true" focusable="false">
      <g transform="rotate(-8 46 52)">
        <rect className="fp-card is-back" x="8" y="18" width="76" height="54" rx="9" />
        <path className="fp-card-line" d="M18 34h26M18 44h20M18 54h24" />
        <rect className="fp-card-stamp" x="58" y="28" width="16" height="19" rx="3" />
      </g>
      <g transform="rotate(7 86 46)">
        <rect className="fp-card" x="46" y="12" width="78" height="56" rx="9" />
        <path className="fp-card-line" d="M56 28h28M56 38h20M56 48h26" />
        <rect className="fp-card-stamp is-on" x="98" y="21" width="17" height="20" rx="3" />
        <path className="fp-card-mark" d="M101 33l3.4-4 3 3 3.6-5" />
      </g>
    </svg>
  );
}

/** Nothing to show yet: the postcards, a title, one line and at most one way on. */
export function NoTrips({ title, line, action = null }) {
  return (
    <div className="fp-none">
      <Postcards />
      <p className="fp-none-t">{title}</p>
      <p className="fp-none-l">{line}</p>
      {action && (
        <Button variant="primary" block className="fp-go fp-none-go" haptic="tick" iconStart={action.icon} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

/** A calendar leaf: the month on a terracotta band, the day big (the Wanneer step's leaf). */
export function CalLeaf({ iso, lang }) {
  if (!iso) {
    return (
      <span className="fp-leaf" aria-hidden="true">
        <span className="fp-leaf-m" /><b className="fp-leaf-d"><HouseIcon.calendar size={18} /></b>
      </span>
    );
  }
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  const loc = dateLocale(lang);
  const mon = new Intl.DateTimeFormat(loc, { month: 'short', timeZone: 'UTC' }).format(d).replace('.', '');
  const day = new Intl.DateTimeFormat(loc, { day: 'numeric', timeZone: 'UTC' }).format(d);
  return (
    <span className="fp-leaf" aria-hidden="true">
      <span className="fp-leaf-m">{mon}</span><b className="fp-leaf-d num">{day}</b>
    </span>
  );
}

/** You and the friend, two faces overlapping. */
function Duo({ me, meName, meEmoji, friend, className = '' }) {
  return (
    <span className={`fp-duo ${className}`.trim()} aria-hidden="true">
      <Face id={me} me={me} name={meName} emoji={meEmoji} size="s" />
      <Face id={friend.userId} me={me} name={friend.name} emoji={friend.emoji} size="s" />
    </span>
  );
}

/**
 * Samen op reis (A): your next trip together as a photo with the days to go,
 * its name, dates and both faces, and "Plan samen een dag" under it. The
 * photo opens the trip when it is one of your plans.
 */
export function SharedTrip({ trip, name, destinations, today, friend, onOpen, onPlanDay }) {
  const { t, lang } = useI18n();
  const s = useTogether();
  const d = photoOf(trip, destinations);
  const n = daysUntil(trip.start, today);
  const chip = n == null ? '' : n > 1 ? t('fp.inDays', { n }) : n === 1 ? t('fp.tomorrow') : n === 0 ? t('fp.today') : t('fp.underway');
  const dates = trip.start ? fmtShort(trip.start, trip.end, lang, t('friends.dateJoin')) : '';
  const inner = (
    <>
      <HeroImage url={d?.image?.url || null} city={d?.city || trip.cities[0]} iso2={d?.iso2} className="fp-shared-img"
        maxWidth={1280} sizes="(min-width: 768px) 600px, calc(100vw - 40px)" ratio={[16, 9]} />
      {chip && <span className="fp-chip fp-shared-chip"><HouseIcon.calendar size={15} />{chip}</span>}
      <span className="fp-shared-tx"><b>{name}</b>{dates && <span>{dates}</span>}</span>
      <Duo me={s.userId} meName={nameOf(s.me) || t('tg.you')} meEmoji={s.me?.avatarEmoji} friend={friend} className="fp-shared-duo" />
    </>
  );
  return (
    <div className="fp-shared">
      {onOpen
        ? <Pressable className="fp-shared-ph" haptic="tick" onClick={onOpen}>{inner}</Pressable>
        : <div className="fp-shared-ph">{inner}</div>}
      {onPlanDay && (
        <Button variant="primary" block className="fp-go" haptic="tick" iconStart={<HouseIcon.calendar size={20} />} onClick={onPlanDay}>
          {t('tg.planDayTogether')}
        </Button>
      )}
    </div>
  );
}

/**
 * Reizen van <naam> (A): one sand card, the whole card the button (note 68d:
 * no tinted pill with a chevron), with a fan of up to three of her trips'
 * photos, how many, and how many coming and been.
 */
export const TripsStack = React.forwardRef(function TripsStack({ trips, upcoming, past, destinations, open, onOpen }, ref) {
  const { t } = useI18n();
  const seen = new Set();
  const pics = [];
  for (const tr of trips) {
    const d = photoOf(tr, destinations);
    if (d && !seen.has(d.id)) { seen.add(d.id); pics.push(d); }
    if (pics.length === 3) break;
  }
  const up = upcoming.length ? t(upcoming.length === 1 ? 'fp.up1' : 'fp.upN', { n: upcoming.length }) : '';
  const been = past.length ? t(past.length === 1 ? 'fp.past1' : 'fp.pastN', { n: past.length }) : '';
  return (
    <Pressable ref={ref} className="fp-stack" haptic="tick" aria-haspopup="dialog" aria-expanded={open} onClick={onOpen}>
      <span className={`fp-fan is-${pics.length}`} aria-hidden="true">
        {/* The soonest trip lies on top, the next two fan out under it. */}
        {pics.map((d, i) => (
          <span key={d.id} className={`fp-fan-i is-${i}`}>
            <HeroImage url={d.image.url} city={d.city} iso2={d.iso2} maxWidth={160} sizes="48px" ratio={[1, 1]} />
          </span>
        ))}
      </span>
      <span className="fp-stack-tx">
        <b>{t(trips.length === 1 ? 'fp.trips1' : 'fp.tripsN', { n: trips.length })}</b>
        <small>{up && been ? t('fp.split', { up, past: been }) : up || been}</small>
      </span>
      <span className="fp-stack-go" aria-hidden="true"><HouseIcon.next size={22} /></span>
    </Pressable>
  );
});

/** One trip in her sheet (A2): leaf, photo, name and nights; your faces or Vraag mee. */
function TripRow({ trip, name, destinations, friend, onOpen }) {
  const { t, lang } = useI18n();
  const s = useTogether();
  const d = photoOf(trip, destinations);
  const n = nightsOf(trip.start, trip.end);
  const dates = trip.start ? fmtShort(trip.start, trip.end, lang, t('friends.dateJoin')) : '';
  const body = (
    <>
      <CalLeaf iso={trip.start} lang={lang} />
      <span className="fp-trip-ph">
        <HeroImage url={d?.image?.url || null} city={d?.city || trip.cities[0]} iso2={d?.iso2} maxWidth={200} sizes="64px" ratio={[1, 1]} />
      </span>
      <span className="fp-trip-tx">
        <b>{name}</b>
        {n > 0 && <small>{t(n === 1 ? 'fp.night1' : 'fp.nightsN', { n })}</small>}
        {dates && <span className="sr-only">{dates}</span>}
      </span>
    </>
  );
  if (trip.shared) {
    const end = (
      <>
        <Duo me={s.userId} meName={nameOf(s.me) || t('tg.you')} meEmoji={s.me?.avatarEmoji} friend={friend} className="fp-trip-duo" />
        <span className="sr-only">{t('fp.youAnd', { who: friend.first })}</span>
      </>
    );
    return onOpen
      ? <Pressable className="fp-trip is-ours" haptic="tick" onClick={onOpen}>{body}{end}</Pressable>
      : <div className="fp-trip is-ours">{body}{end}</div>;
  }
  return (
    <div className="fp-trip">
      {body}
      <AskJoin icon trip={{ tripPlanId: trip.tripPlanId, endDate: trip.end }} label={name} />
    </div>
  );
}

/**
 * Her trips, a full screen sheet (A2, A4): close, "Reizen van <naam>",
 * "gedeeld met jou", Komend and Geweest, and each trip on its own sand card.
 * No month headings and no privacy line (note 69). An empty tab is the
 * postcards with its own line and next step.
 */
export function TripsSheet({ friend, list, destinations, onClose, onOpenTrip, emptyAction }) {
  const { t } = useI18n();
  const [tab, setTab] = useState(() => (list.upcoming.length || !list.past.length ? 'up' : 'past'));
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  useFocusTrap(panelRef, onClose, { initialFocusRef: closeRef });
  const name = useTripNames(destinations, list.trips);
  const rows = tab === 'up' ? list.upcoming : list.past;
  const empty = emptyOf(tab, { sharedNext: list.sharedNext, canNewTrip: Boolean(emptyAction?.planTrip) });
  const action = empty.action ? emptyAction?.[empty.action] || null : null;
  return createPortal(
    <div className="fp-sheet" role="dialog" aria-modal="true" aria-labelledby="fp-sheet-h" ref={panelRef}>
      <div className="fp-sheet-in">
        <div className="fp-sheet-head">
          <Pressable ref={closeRef} className="fp-disc" haptic="tick" aria-label={t('fp.close')} onClick={onClose}>
            <HouseIcon.close size={22} />
          </Pressable>
          <div className="fp-sheet-ttl">
            <h2 id="fp-sheet-h">{t('fp.tripsOf', { who: friend.first })}</h2>
            <p>{t('fp.sharedWithYou')}</p>
          </div>
          <span className="fp-sheet-gap" aria-hidden="true" />
        </div>
        <Segmented label={t('fp.tripsOf', { who: friend.first })} block className="fp-seg" value={tab} onChange={setTab}
          options={[{ value: 'up', label: t('fp.upcoming') }, { value: 'past', label: t('fp.past') }]} />
        {rows.length ? (
          <ul className="fp-trips">
            {rows.map((tr) => (
              <li key={tr.key}>
                <TripRow trip={tr} name={name(tr)} destinations={destinations} friend={friend}
                  onOpen={tr.planId && onOpenTrip ? () => onOpenTrip(tr) : null} />
              </li>
            ))}
          </ul>
        ) : (
          <NoTrips title={t(empty.title)} line={t(empty.line)} action={action} />
        )}
      </div>
    </div>,
    document.body,
  );
}

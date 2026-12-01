import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { tabHref } from '../../lib/urlState.js';
import { loadJourneyIndex, typeLabel } from '../../lib/journeys.js';
import { HeroImage } from '../../components/HeroImage.jsx';
import { TripArt } from '../../components/TripArt.jsx';
import { Button, IconButton, Segmented } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { StyleTab } from '../../components/StyleTab.jsx';
import { countdownText } from '../trip/tripHead.js';
import { CloudIcon, MoreIcon, TrashIcon } from '../../components/Icons.jsx';
import { useBcp47 } from './flowHooks.js';
import { useKept, useKeptDrops } from '../../lib/recommend/keptStore.js';
import { loadFlightFile } from '../../lib/flights/flightData.js';
import { pastAgainSeed } from '../../lib/plan/seedWriters.js';
import { doorGroups } from '../../lib/plan/doorGroup.js';
import { useTogether } from '../../together/useTogether.js';
import { planGroupTrip } from '../../together/signals.jsx';
import { openVrienden } from '../../together/openVrienden.js';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { useWhereabouts } from '../../lib/useWhereabouts.js';
import { openSettings } from '../../browse/settings/settingsSheetStore.js';
import { haptic } from '../../lib/haptics.js';
import { CardMenu } from '../../auth/mytrips/parts.jsx';
import { PlaceTop } from './PlaceTop.jsx';
import { QuickStarts } from './QuickStarts.jsx';
import { KindFlow } from './KindFlow.jsx';
import { TypeSheet } from './TypeSheet.jsx';
import { PhotoCredits } from './PhotoCredits.jsx';
import { kindsFrom, startIndex } from './kindFlowModel.js';

/** A plain click stays in the app (with its tick); a modified click opens the address. */
function door(go) {
  return (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    haptic('tick');
    go();
  };
}

// The season's kind, by month: what a week in Europe is for then. It opens
// the cover-flow, and its photo stands at the top of the page when Viantra
// has no photo of the traveller's own place.
const SEASON = {
  1: 'winter-sports', 2: 'winter-sports', 3: 'city', 4: 'hiking', 5: 'hiking', 6: 'hiking',
  7: 'water-sports', 8: 'water-sports', 9: 'hiking', 10: 'hiking', 11: 'city', 12: 'winter-sports',
};

/**
 * Plan home's staged arrival (K1 step D, decision 0019): once per session,
 * when the traveller opens Plan, never when Plan is the first thing the app
 * painted (a reload with Plan open). CSS draws it from `.is-arriving`, and
 * reduced motion shows the end state there.
 */
const ARRIVED = 'carta.planArrived.v1';
const FIRST_PAINT_MS = 2500;
function useArrival() {
  const [on] = useState(() => {
    try {
      if (sessionStorage.getItem(ARRIVED)) return false;
      if (typeof performance !== 'undefined' && performance.now() < FIRST_PAINT_MS) return false;
      sessionStorage.setItem(ARRIVED, '1');
      return true;
    } catch {
      return false;
    }
  });
  return on;
}

/**
 * The question, with the brush stroke under one named word (the page's one
 * hand-made element, decision 0019). The word comes from its own key, so the
 * stroke sits under "next" and its like in every language, not under
 * whatever happens to be last.
 */
function Question({ text, word }) {
  const at = word ? text.lastIndexOf(word) : -1;
  return (
    <h2 className="pfx-q pfa" id="pfx-q" style={{ '--t': 160 }}>
      {at < 0 ? text : (
        <>
          {text.slice(0, at)}
          <span className="pfx-stroke">
            {word}
            <svg viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path d="M2 7 C 28 2, 74 2, 118 5 C 119 6, 118 7, 116 7 C 80 6, 40 8, 5 11 C 2 11, 1 8, 2 7 Z" />
            </svg>
          </span>
          {text.slice(at + word.length)}
        </>
      )}
    </h2>
  );
}

/** The trip's dates, its months, or nothing yet. */
function whenLine(t, trip, bcp47) {
  const day = (iso) => new Intl.DateTimeFormat(bcp47, { day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00`));
  if (trip.start && trip.end) return t('pf.home.tripDates', { start: day(trip.start), end: day(trip.end) });
  if (trip.start) return day(trip.start);
  if (trip.months?.length) {
    const fmt = new Intl.DateTimeFormat(bcp47, { month: 'long' });
    return trip.months.map((m) => fmt.format(new Date(2026, m - 1, 1))).join(', ');
  }
  return t('pf.home.noDates');
}

/**
 * The trip's "More" (T809): one Delete, which asks once in place (the
 * owner asked for a confirm: a trip on this device has no Undo to hold).
 * Escape, a tap outside or tabbing out closes it; Escape returns focus.
 * T989: a blur with no next focus (Safari does not focus a tapped button)
 * no longer closes it, so the tap on Delete lands; a tap outside still does.
 * An account trip's ask says it leaves the account, not this device.
 */
function TripMore({ name, onDelete, tone = 'photo', account = false }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const boxRef = useRef(null);
  const btnRef = useRef(null);
  const close = (refocus = true) => {
    setOpen(false);
    setAsking(false);
    if (refocus) btnRef.current?.focus();
  };
  useEffect(() => {
    if (!open) return undefined;
    boxRef.current?.querySelector(asking ? '.pf-trip-keep' : '[role="menuitem"]')?.focus();
    const onDown = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) close(false); };
    // Capture phase, and the key stops here: App keeps its own Escape stack.
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open, asking]);
  const label = t('pf.home.tripMore', { name });
  return (
    <div className="pf-trip-more" ref={boxRef}
      onBlur={(e) => { if (open && e.relatedTarget && !boxRef.current?.contains(e.relatedTarget)) close(false); }}>
      <IconButton ref={btnRef} tone={tone} label={label} haptic="tick"
        aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <MoreIcon size={18} />
      </IconButton>
      {open && !asking && (
        <div className="pf-trip-pop" role="menu" aria-label={label}>
          <Button variant="quiet" role="menuitem" className="pf-trip-item is-danger"
            iconStart={<TrashIcon size={16} />} onClick={() => setAsking(true)}>
            {t('pf.home.delete')}
          </Button>
        </div>
      )}
      {open && asking && (
        <div className="pf-trip-pop pf-trip-ask" role="group" aria-label={t(account ? 'pf.home.deleteAskAccount' : 'pf.home.deleteAsk')}>
          <p className="pf-trip-ask-text">{t(account ? 'pf.home.deleteAskAccount' : 'pf.home.deleteAsk')}</p>
          <div className="pf-trip-ask-row">
            <Button variant="secondary" size="sm" className="pf-trip-keep" onClick={() => close()}>{t('pf.cancel')}</Button>
            <Button variant="danger" size="sm" haptic="confirm" onClick={() => { close(false); onDelete(); }}>{t('pf.home.delete')}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Today as YYYY-MM-DD, the device's own date. */
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** A trip's place on the home (T903): past, upcoming (dated) or planning. */
// eslint-disable-next-line react-refresh/only-export-components -- T1163 baseline: a non-component export kept here
export function tripState(trip, today = todayISO()) {
  const end = trip.end || trip.start;
  if (end && end < today) return 'past';
  if (trip.start) return 'upcoming';
  return 'planning';
}

/** "Edited 2 days ago" from a time in ms, or ''. */
function editedText(t, ms, lang) {
  if (!ms) return '';
  const days = Math.floor((Date.now() - ms) / 86400000);
  if (days < 1) return t('pf.home.editedToday');
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const text = days < 7 ? rtf.format(-days, 'day') : days < 30 ? rtf.format(-Math.round(days / 7), 'week') : rtf.format(-Math.round(days / 30), 'month');
  return t('pf.home.edited', { when: text });
}

/** The trip's cover: its photo, else TripArt (T990) on the trip's own ground. */
function Cover({ trip, className, sizes, ratio, compact = false }) {
  if (trip.cover) return <HeroImage url={trip.cover} city={trip.name} className={className} maxWidth={720} ratio={ratio} sizes={sizes} />;
  return <TripArt seed={trip.id} compact={compact} className={`${className} pfh-art`} />;
}

/**
 * The next trip (T903; K1 reel tabs v2 moved it inside the Upcoming
 * segment): the nearest dated trip as one photo card, the countdown a chip
 * on it, the name and the facts on the dark fade, More at full size beside
 * the link (a menu never inside a link). A trip with no photo yet stands on
 * TripArt (T990), its own ground. No day figure: the card adds no number.
 */
function NextCard({ trip, onOpen, onDelete }) {
  const { t } = useI18n();
  const bcp47 = useBcp47();
  const cd = trip.start ? countdownText(t, trip.start, trip.end) : '';
  // T1044: the dates and, when the trip has them, its nights.
  const nights = trip.nights > 0 ? t(trip.nights === 1 ? 'saved.nights1' : 'saved.nightsN', { n: trip.nights }) : '';
  // House style: the nights once; a trip named "New trip, 7 nights" does not say it again.
  const facts = [
    whenLine(t, trip, bcp47),
    nights && !String(trip.name || '').includes(nights) ? nights : '',
  ].filter(Boolean).join(', ');
  return (
    <div className={`pfx-next${trip.cover ? '' : ' is-blank'}`}>
      <a className="pfx-next-hit" href={tabHref('trip')} onClick={door(onOpen)}>
        <span className="pfx-next-media" aria-hidden="true">
          {trip.cover
            ? <HeroImage url={trip.cover} city={trip.name} className="pfx-img" maxWidth={1280} ratio={[4, 3]} sizes="(min-width: 1024px) 480px, 100vw" />
            : <TripArt seed={trip.id} className="pfx-img pfx-art" />}
        </span>
        {cd && <span className="pfx-next-cd">{cd}</span>}
        <span className="pfx-next-txt">
          <span className="pfh-next-name pfx-next-name" id={`pfh-next-${trip.id}`}>{trip.name}</span>
          <span className="pfx-next-facts">{facts}</span>
        </span>
      </a>
      {onDelete && <span className="pfx-next-more"><TripMore name={trip.name} onDelete={onDelete} account={trip.account} /></span>}
    </div>
  );
}

/**
 * A dated trip (upcoming or past) as a square tile on a rail (T988, K1 step
 * D): the photograph, the name and the dates on the page under it. Nights
 * and places stay on the trip itself.
 */
function OwnCard({ trip, onOpen, onDelete }) {
  const { t } = useI18n();
  const bcp47 = useBcp47();
  return (
    <li className="pfh-card">
      <a className="pfh-card-hit" href={tabHref('trip')} onClick={door(onOpen)}>
        <span className="pfh-card-media">
          <Cover trip={trip} className="pfh-card-img" ratio={[1, 1]} sizes="150px" />
        </span>
        <span className="pfh-card-name">{trip.name}</span>
        <span className="pfh-card-when">{whenLine(t, trip, bcp47)}</span>
      </a>
      {onDelete && <span className="pfh-card-more"><TripMore name={trip.name} onDelete={onDelete} account={trip.account} /></span>}
    </li>
  );
}

/** A trip being planned: one row on the ground, newest first (lists suit what is managed). */
function DraftRow({ trip, onOpen, onDelete }) {
  const { t, lang } = useI18n();
  const bcp47 = useBcp47();
  const sub = [whenLine(t, trip, bcp47), editedText(t, trip.updatedAt, lang)].filter(Boolean).join(', ');
  return (
    <li className="pfh-row">
      <a className="pfh-row-hit" href={tabHref('trip')} onClick={door(onOpen)}>
        <Cover trip={trip} className="pfh-row-img" ratio={[1, 1]} sizes="56px" compact />
        <span className="pfh-row-txt">
          <span className="pfh-row-name">
            {trip.name}
            {trip.account && <CloudIcon size={14} className="pfh-row-cloud" />}
          </span>
          <span className="pfh-row-meta">{sub}</span>
        </span>
      </a>
      {onDelete && <TripMore name={trip.name} onDelete={onDelete} tone="plain" account={trip.account} />}
    </li>
  );
}

const TABS = ['upcoming', 'planning', 'past'];

/**
 * T904: the drafts with nothing in them (no places, no dates, on this
 * device) can go in one step. K1 (reel tabs v2): the way in is the Planning
 * list's own "More"; this is the one small card that asks, Cancel and Delete
 * side by side (T989).
 */
function ClearEmpty({ trips, onDelete, onClose }) {
  const { t } = useI18n();
  const cardRef = useRef(null);
  useEffect(() => { cardRef.current?.querySelector('.pfh-clear-keep')?.focus(); }, []);
  if (!trips.length) return null;
  const n = trips.length;
  return (
    <div className="pfh-clear-card" role="group" aria-labelledby="pfh-clear-q" ref={cardRef}>
      <span className="pfh-clear-icon" aria-hidden="true"><TrashIcon size={20} /></span>
      <p className="pfh-clear-q" id="pfh-clear-q">{t(n === 1 ? 'pf.home.clearAskOne' : 'pf.home.clearAsk', { n })}</p>
      <div className="pfh-clear-acts">
        <Button variant="secondary" className="pfh-clear-keep" onClick={onClose}>{t('pf.cancel')}</Button>
        <Button variant="danger" haptic="confirm" onClick={() => { onClose(); trips.forEach(onDelete); }}>{t('pf.home.clearGo')}</Button>
      </div>
    </div>
  );
}

/**
 * PlanHome (T743 to T747, T809; K1 reel tabs v2, checkpoint C approved
 * 2026-12-01), the Plan place's first page. One layout, with or without
 * trips: a photo of the traveller's place melting into a sand ground, the
 * plate that says where that is, the question, one loud action ("Plan with
 * Viantra" starts the questions), the quiet typed line that opens a sheet,
 * and the quick starts in one even row. Then "Your trips" (only with trips):
 * one segmented control with counts over the list, the next trip inside
 * Upcoming. Then "Viantra's Custom Trips" as a cover-flow, and the photo
 * credits as a link at the foot. The Style tab stands on the right edge, as
 * high as it goes under the page face; the question starts below it. One
 * staged arrival when the traveller opens Plan (useArrival).
 *
 *   trips                [{ id, name, cover, start, end, months, nights,
 *                          stopCount, status, account }], ready to draw
 *   onStart(door)        a new trip: {} asks the questions, { fast } goes
 *                        straight to priced trips, { text, seed, tell } is
 *                        the typed sheet's hand-off
 *   onOpenTrip(trip)     that trip, in the trip planner
 *   onDeleteTrip(trip)   a device trip, after its confirm
 *   onOpenTrips(slug?)   Viantra's own trips (T752), on one kind when named
 *   onOpenKept()         My trips on the kept trips (T807)
 */
export function PlanHome({ titleTag = 'h1', trips = [], onStart, onOpenTrip, onDeleteTrip, onOpenTrips, onOpenKept = null }) {
  const { t } = useI18n();
  const kept = useKept();
  const drops = useKeptDrops(kept, loadFlightFile);
  // T807: kept trips whose flight got cheaper since, as a mark on "From saved".
  const cheaper = kept.filter((r) => drops[r.id]).length;
  const Title = titleTag;
  const arriving = useArrival();
  const [typing, setTyping] = useState(false);
  const [clearing, setClearing] = useState(false);
  const lineRef = useRef(null);

  // The kinds of ready-made trips: every one the index lists with a photo.
  const [index, setIndex] = useState(null);
  useEffect(() => {
    let live = true;
    loadJourneyIndex().then((ix) => { if (live) setIndex(ix); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const kinds = useMemo(() => kindsFrom(index).map((k) => ({ ...k, name: typeLabel(k.slug, t, k.name) })), [index, t]);
  const seasonAt = startIndex(kinds, SEASON[new Date().getMonth() + 1]);

  // Where the traveller is, and the photo that stands for it: the place's
  // own, else the season's kind; until either arrives the sand ground shows.
  const where = useWhereabouts();
  const destinations = useFirstRun()?.data?.destinations || null;
  const placeImg = where.id ? destinations?.[where.id]?.image : null;
  const seasonKind = kinds[seasonAt] || null;
  const photo = useMemo(() => {
    if (placeImg?.url) return { url: placeImg.url, label: where.name, page: placeImg.page || '' };
    if (seasonKind) return { url: seasonKind.hero.url, label: seasonKind.name, author: seasonKind.hero.author, licence: seasonKind.hero.licence, page: seasonKind.hero.page };
    return null;
  }, [placeImg, where.name, seasonKind]);
  const credits = useMemo(() => [
    photo,
    ...kinds.map((k) => ({ url: k.hero.url, label: k.name, author: k.hero.author, licence: k.hero.licence, page: k.hero.page })),
  ].filter(Boolean), [photo, kinds]);

  const byState = useMemo(() => {
    const today = todayISO();
    const out = { upcoming: [], planning: [], past: [] };
    for (const trip of trips) out[tripState(trip, today)].push(trip);
    out.upcoming.sort((a, b) => a.start.localeCompare(b.start));
    out.past.sort((a, b) => (b.end || b.start).localeCompare(a.end || a.start));
    out.planning.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return out;
  }, [trips]);
  // The segment showing: the traveller's pick, else the first with a trip.
  const [picked, setPicked] = useState(null);
  const on = picked || TABS.find((k) => byState[k].length) || 'upcoming';
  const list = byState[on];
  const lastPast = byState.past[0] || null;
  // G12 L12 (decision §3.2 S10): "Like {past trip}" plans again somewhere
  // new: that trip's month, length and own logged spend (a reference line
  // only, decision 0013) and every country of a past trip after the new
  // ones. The spend store loads on the tap only, so Plan's first load does
  // not carry it.
  const planAgain = async (past) => {
    const been = [...new Set(byState.past.flatMap((x) => x.iso2s || []))];
    let spendPP = null;
    if (past.planId) {
      try {
        const m = await import('../../auth/pastTripMemory.js');
        spendPP = m.tripSpendPerPerson(past.planId, m.loadMemory(past.planId));
      } catch { spendPP = null; }
    }
    onStart({ seed: pastAgainSeed({ id: past.planId, name: past.name, start: past.start, nights: past.nights, stops: past.stopCount, spendPP }, { been }) });
  };
  // G12 follow-up: "With friends" reads the Together store the header door
  // already loads at start, so it adds no fetch and never waits on it. A tap
  // on a group goes through Vrienden's own seam (planGroupTrip, source
  // 'friends', the band soft); with no group in play it opens Friends.
  const tg = useTogether();
  const groupsInPlay = useMemo(
    () => (tg.signedIn ? doorGroups({ groups: tg.groups, circles: tg.circles, destinations, today: todayISO() }) : []),
    [tg.signedIn, tg.groups, tg.circles, destinations],
  );

  const del = (trip) => () => onDeleteTrip(trip);
  const countText = (n) => t(n === 1 ? 'pf.home.count1' : 'pf.home.countN', { n });
  const empties = byState.planning.filter((x) => !x.account && !x.stopCount && !x.start);
  const rest = on === 'upcoming' ? list.slice(1) : list;

  return (
    <div className={`pfx pfh${arriving ? ' is-arriving' : ''}`}>
      <StyleTab />
      {/* House style (integration, P10): the page's name, for a screen
          reader and the tab's focus; the question is what the eye reads. */}
      <Title className="pf-title sr-only" tabIndex={-1}>{t('pf.home.planTitle')}</Title>
      <div className="pfx-top">
        <PlaceTop where={where} photo={photo} onOpenStart={() => openSettings({ step: 'start' })} />
        <div className="pfx-words">
          <Question text={t('pf.home.q')} word={t('pf.home.qWord')} />
          <Button variant="primary" className="pfx-go pfa" style={{ '--t': 260 }} haptic="tick"
            iconEnd={<HouseIcon.arrow size={22} />} onClick={() => onStart({})}>
            {t('pf.go')}
          </Button>
          <Pressable ref={lineRef} className="pfx-line pfa" style={{ '--t': 260 }} haptic="tick" aria-haspopup="dialog" onClick={() => setTyping(true)}>
            <HouseIcon.search size={20} />
            <span className="pfx-line-txt">{t('pf.type.line')}</span>
          </Pressable>
          <QuickStarts
            onSurprise={() => onStart({ fast: true })}
            groups={groupsInPlay}
            onGroup={(g) => planGroupTrip(g.group, g.place)}
            onAllFriends={() => openVrienden('home')}
            cheaper={cheaper}
            onOpenKept={onOpenKept}
            past={lastPast ? { name: lastPast.name, onPlan: () => planAgain(lastPast) } : null}
          />
        </div>
      </div>

      <div className={`pfx-lower${trips.length ? '' : ' is-solo'}`}>
        {trips.length > 0 && (
          <section className="pfh-mine pfa" style={{ '--t': 320 }} aria-labelledby="pfh-mine-h">
            <h2 className="pfx-h" id="pfh-mine-h">{t('pf.home.tripsTitle')}</h2>
            {/* All three segments always, a count under each, so the row never changes width. */}
            <Segmented block className="pfh-seg" label={t('pf.home.tripsTitle')} value={on} onChange={(k) => { setPicked(k); setClearing(false); }}
              options={TABS.map((k) => ({ value: k, label: t(`pf.home.tab.${k}`), sub: countText(byState[k].length) }))} />
            <div className="pfh-panel" role="region" aria-label={t(`pf.home.tab.${on}`)}>
              {list.length === 0 && <p className="pfh-none">{t(`pf.home.none.${on}`)}</p>}
              {on === 'planning' && list.length > 0 && (
                <>
                  <div className="pfh-listhead">
                    <span className="pfh-listhead-n">{t(list.length === 1 ? 'pf.home.planning1' : 'pf.home.planningN', { n: list.length })}</span>
                    {empties.length > 0 && (
                      <CardMenu label={t('pf.home.listMore')} actions={[{
                        key: 'clear',
                        label: t(empties.length === 1 ? 'pf.home.clearOne' : 'pf.home.clear', { n: empties.length }),
                        icon: <TrashIcon size={16} />,
                        onClick: () => setClearing(true),
                      }]} />
                    )}
                  </div>
                  {clearing && <ClearEmpty trips={empties} onDelete={onDeleteTrip} onClose={() => setClearing(false)} />}
                  <ul className="pfh-rows">
                    {list.map((trip) => <DraftRow key={trip.id} trip={trip} onOpen={() => onOpenTrip(trip)} onDelete={del(trip)} />)}
                  </ul>
                </>
              )}
              {on !== 'planning' && list.length > 0 && (
                <>
                  {on === 'upcoming' && <NextCard trip={list[0]} onOpen={() => onOpenTrip(list[0])} onDelete={del(list[0])} />}
                  {rest.length > 0 && (
                    <ul className="pfh-cards pfx-rail">
                      {rest.map((trip) => <OwnCard key={trip.id} trip={trip} onOpen={() => onOpenTrip(trip)} onDelete={del(trip)} />)}
                    </ul>
                  )}
                </>
              )}
            </div>
          </section>
        )}
        <KindFlow kinds={kinds} start={seasonAt} onOpenKind={(slug) => onOpenTrips(slug)} onOpenAll={() => onOpenTrips()} />
      </div>

      <div className="pfx-foot">
        <PhotoCredits photos={credits} />
      </div>

      {typing && (
        <TypeSheet anchorRef={lineRef} onClose={() => setTyping(false)}
          onStart={(d) => { setTyping(false); onStart(d); }} />
      )}
    </div>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { tabHref } from '../../lib/urlState.js';
import { loadJourneyIndex } from '../../lib/journeys.js';
import { HeroImage } from '../../components/HeroImage.jsx';
import { TripArt } from '../../components/TripArt.jsx';
import { Button, Chip, IconButton } from '../../components/ui/index.js';
import { countdownText } from '../trip/tripHead.js';
import {
  ArrowRightIcon, CalendarIcon, ChevronRightIcon, CloudIcon, HeartIcon, MoreIcon, TrashIcon,
} from '../../components/Icons.jsx';
import { useBcp47 } from './flowHooks.js';
import { useKept, useKeptDrops } from '../../lib/recommend/keptStore.js';
import { formatMoney } from '../../lib/money.js';
import { loadFlightFile } from '../../lib/flights/flightData.js';
import { PlanDoor } from './PlanDoor.jsx';
import { pastAgainSeed } from '../../lib/plan/seedWriters.js';
import { doorGroups } from '../../lib/plan/doorGroup.js';
import { useTogether } from '../../together/useTogether.js';
import { planGroupTrip } from '../../together/signals.jsx';
import { openVrienden } from '../../together/openVrienden.js';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { PageFace } from '../../components/PageFace.jsx';

/** A plain click stays in the app; a modified click opens the address. */
function door(go) {
  return (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go();
  };
}

// The season's style, by month: what a week in Europe is for then. It leads
// the Ready-made rail and is the hero of a page with no trips yet; the
// others are the library's next styles with a photograph.
const SEASON = {
  1: 'winter-sports', 2: 'winter-sports', 3: 'city', 4: 'hiking', 5: 'hiking', 6: 'hiking',
  7: 'water-sports', 8: 'water-sports', 9: 'hiking', 10: 'hiking', 11: 'city', 12: 'winter-sports',
};
const FAN = ['city', 'water-sports', 'cycling', 'cozy-towns', 'hiking', 'culinary', 'rail'];
const RAIL_SIZE = 5;

/** Up to five style photographs, the month's style first. */
function loadFan(month) {
  return loadJourneyIndex().then((ix) => {
    const bySlug = new Map((ix?.types || []).filter((tp) => tp.hero?.url).map((tp) => [tp.slug, tp]));
    const order = [...new Set([SEASON[month], ...FAN, ...bySlug.keys()])].filter((s) => bySlug.has(s)).slice(0, RAIL_SIZE);
    return order.length >= 3 ? order.map((s) => bySlug.get(s)) : null;
  }).catch(() => null);
}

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
 * Viantra's own trips as a rail of tall style photographs, each name on a
 * dark fade (K1 step D). "See all" is the link; the photographs open the
 * same page for a pointer and stay out of the tab order, so a keyboard meets
 * one stop, as the old door was one link.
 */
function ReadyRail({ fan, onOpen, headTag = 'h2', delay = 700 }) {
  const { t } = useI18n();
  const Head = headTag;
  if (fan === null) return null;
  const tiles = fan || [null, null, null, null];
  return (
    <section className="pfx-ready" aria-labelledby="pfx-ready-h">
      <div className="pfx-rowh pfa" style={{ '--t': delay }}>
        <Head className="pfx-h" id="pfx-ready-h">{t('pf.home.browse')}</Head>
        <a className="pfx-see" href={tabHref('places')} onClick={door(onOpen)}
          aria-label={t('rail.seeAllNamed', { title: t('pf.home.browse') })}>
          {t('rail.seeAllPlain')}
          <ArrowRightIcon size={14} />
        </a>
      </div>
      <a className="pfx-rail pfx-ready-rail" href={tabHref('places')} onClick={door(onOpen)} tabIndex={-1} aria-hidden="true">
        {tiles.map((tp, i) => (
          <span key={tp?.slug || i} className={`pfx-tall pfa${tp ? '' : ' is-wait'}`} style={{ '--t': delay + 40 + i * 60 }}>
            <span className="pfx-tall-ph">
              {tp && <HeroImage url={tp.hero.url} city={tp.name} className="pfx-img" maxWidth={480} sizes="190px" ratio={[3, 4]} />}
              {tp && <span className="pfx-tall-name">{tp.name}</span>}
            </span>
          </span>
        ))}
      </a>
    </section>
  );
}

/**
 * A page with no trips yet: the season's ready-made style is the hero card,
 * one link to Viantra's trips, as the next trip is on a page with trips.
 */
function SeasonHero({ tp, onOpen }) {
  const { t } = useI18n();
  return (
    <div className="pfx-hero pfa-hero">
      <a className="pfx-hero-hit" href={tabHref('places')} onClick={door(onOpen)}>
        <span className="pfx-hero-media" aria-hidden="true">
          {tp && <HeroImage url={tp.hero.url} city={tp.name} className="pfx-img" maxWidth={1280} ratio={[4, 3]} sizes="(min-width: 1180px) 560px, 100vw" />}
        </span>
        <span className="pfx-hero-txt">
          <span className="pfx-hero-words">
            <span className="pfx-hero-lab">{t('pf.home.browse')}</span>
            <span className="pfx-hero-name">{tp ? tp.name : t('pf.home.browse')}</span>
          </span>
          <span className="pfx-hero-go" aria-hidden="true"><ArrowRightIcon size={20} /></span>
        </span>
      </a>
    </div>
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
      <IconButton ref={btnRef} tone={tone} label={label}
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
            <Button variant="danger" size="sm" onClick={() => { close(false); onDelete(); }}>{t('pf.home.delete')}</Button>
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
 * Up next (T903, the owner's Plan home board; T988 made it the page's
 * photograph): the nearest dated trip, else the last one worked on. The
 * cover fills the card and drifts slowly, the name and the dates sit on it,
 * the countdown is a chip and the round arrow says the card opens the trip.
 * A trip with no photo yet stands on TripArt (T990), its own ground.
 */
function UpNext({ trip, onOpen, onDelete }) {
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
  // K1 step D: the comp's hero card. The whole card is one link to the
  // trip; More sits beside the link (a menu never inside a link).
  return (
    <div className={`pfx-hero pfa-hero${trip.cover ? '' : ' is-blank'}`}>
      <a className="pfx-hero-hit" href={tabHref('trip')} onClick={door(onOpen)}>
        <span className="pfx-hero-media" aria-hidden="true">
          {trip.cover
            ? <HeroImage url={trip.cover} city={trip.name} className="pfx-img" maxWidth={1280} ratio={[4, 3]} sizes="(min-width: 1180px) 560px, 100vw" />
            : <TripArt seed={trip.id} className="pfx-img pfx-art" />}
        </span>
        {cd && <span className="pfx-cd"><CalendarIcon size={14} />{cd}</span>}
        <span className="pfx-hero-txt">
          <span className="pfx-hero-words">
            <span className="pfx-hero-lab">{t('pf.home.upNext')}</span>
            <span className="pfh-next-name pfx-hero-name" id={`pfh-next-${trip.id}`}>{trip.name}</span>
            <span className="pfx-hero-dt">{facts}</span>
          </span>
          <span className="pfx-hero-go" aria-hidden="true"><ArrowRightIcon size={20} /></span>
        </span>
      </a>
      {onDelete && <span className="pfx-hero-more"><TripMore name={trip.name} onDelete={onDelete} account={trip.account} /></span>}
    </div>
  );
}

/**
 * A dated trip (upcoming or past) as Explore's rail cards are drawn (T988):
 * the photograph with its corners and a solid chip for the countdown, the
 * name and the dates on the page under it. Nights and places stay on the
 * trip itself.
 */
function OwnCard({ trip, onOpen, onDelete, i = 0 }) {
  const { t } = useI18n();
  const bcp47 = useBcp47();
  // K1 step D: a square tile on a rail, name and dates under the photo (the
  // countdown is the hero's; the tile says when in dates).
  return (
    <li className="pfh-card pfa" style={{ '--t': 680 + i * 60 }}>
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

/** A trip being planned: one row, newest first (lists suit what is managed). */
function DraftRow({ trip, onOpen, onDelete }) {
  const { t, lang } = useI18n();
  const bcp47 = useBcp47();
  const meta = whenLine(t, trip, bcp47);
  const edited = editedText(t, trip.updatedAt, lang);
  return (
    <li className="pfh-row">
      <a className="pfh-row-hit" href={tabHref('trip')} onClick={door(onOpen)}>
        <Cover trip={trip} className="pfh-row-img" ratio={[1, 1]} sizes="56px" compact />
        <span className="pfh-row-txt">
          <span className="pfh-row-name">
            {trip.name}
            {trip.account && <CloudIcon size={14} className="pfh-row-cloud" />}
          </span>
          <span className="pfh-row-meta">{meta}</span>
        </span>
        <span className="pfh-row-end">
          <Chip kind="status" tone="neutral">{t(trip.stopCount ? 'pf.home.planning' : 'pf.home.empty')}</Chip>
          {edited && <span className="pfh-row-edited">{edited}</span>}
        </span>
      </a>
      {onDelete && <TripMore name={trip.name} onDelete={onDelete} tone="plain" account={trip.account} />}
    </li>
  );
}

const TABS = ['upcoming', 'planning', 'past'];

/**
 * T904: the drafts with nothing in them (no places, no dates, on this
 * device) can go in one step. T989: a quiet line under the list; pressed, it
 * becomes one small card that asks, with Cancel and Delete side by side.
 */
function ClearEmpty({ trips, onDelete }) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const cardRef = useRef(null);
  useEffect(() => { if (asking) cardRef.current?.querySelector('.pfh-clear-keep')?.focus(); }, [asking]);
  if (!trips.length) return null;
  const n = trips.length;
  if (!asking) {
    return (
      <div className="pfh-clear">
        <Button variant="quiet" size="sm" className="pfh-clear-btn" iconStart={<TrashIcon size={16} />} onClick={() => setAsking(true)}>
          {t(n === 1 ? 'pf.home.clearOne' : 'pf.home.clear', { n })}
        </Button>
      </div>
    );
  }
  return (
    <div className="pfh-clear-card" role="group" aria-labelledby="pfh-clear-q" ref={cardRef}>
      <span className="pfh-clear-icon" aria-hidden="true"><TrashIcon size={20} /></span>
      <p className="pfh-clear-q" id="pfh-clear-q">{t(n === 1 ? 'pf.home.clearAskOne' : 'pf.home.clearAsk', { n })}</p>
      <div className="pfh-clear-acts">
        <Button variant="secondary" className="pfh-clear-keep" onClick={() => setAsking(false)}>{t('pf.cancel')}</Button>
        <Button variant="danger" onClick={() => { setAsking(false); trips.forEach(onDelete); }}>{t('pf.home.clearGo')}</Button>
      </div>
    </div>
  );
}

/**
 * PlanHome (T743 to T747, T809; K1 step D, the reel-level comp of
 * 2026-11-28), the Plan place's first page. A warm wash, the door (greeting,
 * the question, the field, quick picks), then one hero photo card: the next
 * trip, or with no trips the season's ready-made style. With trips, "Your
 * trips" follows as tabs over a rail of tiles (drafts as rows), and the
 * Ready-made rail beside it from 1180 px, under it below. One staged arrival
 * when the traveller opens Plan (useArrival).
 *
 *   trips                [{ id, name, cover, start, end, months, nights,
 *                          stopCount, status, account }], ready to draw
 *   onStart()            a new trip: the trip-kind sheet
 *   onOpenTrip(trip)     that trip, in the trip planner
 *   onDeleteTrip(trip)   a device trip, after its confirm
 *   onOpenTrips()        Viantra's own trips (T752)
 *   onOpenKept()         My trips on the kept trips (T807)
 *
 * A trip kept from the trip finder whose flight got cheaper since (T807)
 * shows as one line under the actions, the biggest drop only.
 */
export function PlanHome({ titleTag = 'h1', trips = [], onStart, onOpenTrip, onDeleteTrip, onOpenTrips, onOpenKept = null }) {
  const { t, lang } = useI18n();
  const kept = useKept();
  const drops = useKeptDrops(kept, loadFlightFile);
  const dropped = kept.filter((r) => drops[r.id]).sort((a, b) => drops[b.id].perPerson - drops[a.id].perPerson)[0] || null;
  const Title = titleTag;
  const [fan, setFan] = useState(undefined);
  const arriving = useArrival();

  useEffect(() => {
    let live = true;
    loadFan(new Date().getMonth() + 1).then((v) => { if (live) setFan(v); });
    return () => { live = false; };
  }, []);

  // T903 (owner, Plan home board 2026-10-30): with trips, the page is where
  // you come back to: your trips first, the slogan and the fan only greet a
  // first visit. T988: no in-season rail; Viantra's trips are the door under
  // the head, its deck from the same fan.
  const byState = useMemo(() => {
    const today = todayISO();
    const out = { upcoming: [], planning: [], past: [] };
    for (const trip of trips) out[tripState(trip, today)].push(trip);
    out.upcoming.sort((a, b) => a.start.localeCompare(b.start));
    out.past.sort((a, b) => (b.end || b.start).localeCompare(a.end || a.start));
    out.planning.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return out;
  }, [trips]);
  const [tab, setTab] = useState(() => TABS.find((k) => byState[k].length) || 'planning');
  const next = byState.upcoming[0] || byState.planning[0] || null;
  // G12 L5: the door replaces Start planning (the same start, now with a
  // line, three chips and the cards that have something behind them).
  const lastPast = byState.past[0] || null;
  // G12 L12 (decision §3.2 S10): the door's past-trip card plans again
  // somewhere new: that trip's month, length and own logged spend (a
  // reference line only, decision 0013) and every country of a past trip
  // after the new ones. The spend store loads on the tap only, so Plan's
  // first load does not carry it.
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
  // G12 follow-up: the Friends card reads the Together store the header door
  // already loads at start, so the door adds no fetch and never waits on it;
  // signed out or before the load it is simply absent. The tap goes through
  // Vrienden's own seam (planGroupTrip, source 'friends', the band soft).
  const tg = useTogether();
  const destinations = useFirstRun()?.data?.destinations || null;
  const groupsInPlay = useMemo(
    () => (tg.signedIn ? doorGroups({ groups: tg.groups, circles: tg.circles, destinations, today: todayISO() }) : []),
    [tg.signedIn, tg.groups, tg.circles, destinations],
  );
  const topGroup = groupsInPlay[0] || null;
  // T807: a kept trip whose flight got cheaper, the biggest drop only, as
  // one slim glass line under the knows line.
  const dropLine = dropped && onOpenKept ? (
    <a className="pf-open-resume pf-open-drop pfa" style={{ '--t': 340 }} href={tabHref('trips')} onClick={door(onOpenKept)}>
      <span className="pf-open-resume-icon" aria-hidden="true"><HeartIcon size={18} /></span>
      <span className="pf-open-resume-text">
        <span className="pf-open-resume-label">{t('pf.home.cheaper')}</span>
        <span className="pf-open-resume-name">
          {t('pf.home.cheaperBy', { name: dropped.name || dropped.country, price: formatMoney(drops[dropped.id].perPerson, { locale: lang }) })}
        </span>
      </span>
      <ChevronRightIcon size={18} />
    </a>
  ) : null;
  const doorNode = (
    <PlanDoor onStart={onStart} kept={kept} onOpenKept={onOpenKept} after={dropLine}
      past={lastPast ? { name: lastPast.name, nights: lastPast.nights || null, onPlan: () => planAgain(lastPast) } : null}
      group={topGroup ? {
        title: topGroup.title || t('tg.groupTrips'),
        onPlan: () => planGroupTrip(topGroup.group, topGroup.place),
        onAll: groupsInPlay.length > 1 ? () => openVrienden('home') : null,
      } : null} />
  );
  const rootCls = (extra) => `pfx${arriving ? ' is-arriving' : ''} ${extra}`;

  if (trips.length > 0) {
    const del = (trip) => () => onDeleteTrip(trip);
    // T1044-a (owner 2026-11-12): Upcoming and its count leave out the Up
    // next trip, which the hero card already shows (with its own More).
    const shown = { ...byState, upcoming: byState.upcoming.filter((x) => x !== next) };
    // T988: a tab with no trips is not drawn, so no "No past trips yet".
    const tabs = TABS.filter((k) => shown[k].length);
    const on = tabs.includes(tab) ? tab : tabs[0];
    const list = shown[on] || [];
    return (
      <div className={rootCls('pfh')}>
        <div className="pfx-wash" aria-hidden="true" />
        <div className="pfx-top">
          <PageFace variant="corner" />
          <div className="pfx-intro">{doorNode}</div>
          {next && <UpNext trip={next} onOpen={() => onOpenTrip(next)} onDelete={del(next)} />}
        </div>

        <div className="pfx-lower">
          {tabs.length > 0 && (
            <section className="pfh-mine" aria-labelledby="pfh-tabs-h">
              <div className="pfx-rowh pfa" style={{ '--t': 640 }}>
                <Title className="pf-title pfh-title pfx-h" id="pfh-tabs-h" tabIndex={-1}>{t('pf.home.tripsTitle')}</Title>
                <div className="pfh-tabs" role="tablist" aria-label={t('pf.home.yourTrips')}>
                  {tabs.map((k) => (
                    <Button key={k} variant="quiet" role="tab" aria-selected={on === k} id={`pfh-tab-${k}`} aria-controls="pfh-panel"
                      className={`pfh-tab${on === k ? ' is-on' : ''}`} haptic="tick" onClick={() => setTab(k)}>
                      {t(`pf.home.tab.${k}`)}
                      <span className="pfh-tab-n">{shown[k].length}</span>
                    </Button>
                  ))}
                </div>
              </div>
              <div id="pfh-panel" role="tabpanel" aria-labelledby={`pfh-tab-${on}`}>
                {on === 'planning' ? (
                  <>
                    <ul className="pfh-rows">
                      {list.map((trip) => <DraftRow key={trip.id} trip={trip} onOpen={() => onOpenTrip(trip)} onDelete={del(trip)} />)}
                    </ul>
                    <ClearEmpty trips={list.filter((x) => !x.account && !x.stopCount && !x.start)} onDelete={onDeleteTrip} />
                  </>
                ) : (
                  <ul className="pfh-cards pfx-rail">
                    {list.map((trip, i) => <OwnCard key={trip.id} i={i} trip={trip} onOpen={() => onOpenTrip(trip)} onDelete={del(trip)} />)}
                  </ul>
                )}
              </div>
            </section>
          )}
          {/* With only the Up next trip there is no list; the page keeps its h1. */}
          {tabs.length === 0 && <Title className="sr-only" tabIndex={-1}>{t('pf.home.tripsTitle')}</Title>}
          <ReadyRail fan={fan} onOpen={onOpenTrips} />
        </div>
      </div>
    );
  }

  // No trips yet: the same top, the season's ready-made style as the hero
  // card (one link to Viantra's trips), then the Ready-made rail.
  return (
    <div className={rootCls('pf-open')}>
      <div className="pfx-wash" aria-hidden="true" />
      {/* House style (integration, P10): the page's name, for a screen
          reader and the tab's focus; the question is what the eye reads. */}
      <Title className="pf-title pf-open-title sr-only" tabIndex={-1}>{t('pf.home.planTitle')}</Title>
      <div className="pfx-top">
        <PageFace variant="corner" />
        <div className="pfx-intro">{doorNode}</div>
        {fan !== null && <SeasonHero tp={fan?.[0] || null} onOpen={onOpenTrips} />}
      </div>
      <div className="pfx-lower">
        <ReadyRail fan={fan ? fan.slice(1) : fan} onOpen={onOpenTrips} delay={640} />
      </div>
    </div>
  );
}

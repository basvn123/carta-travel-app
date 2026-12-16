import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { loadJourneyIndex, typeLabel } from '../../lib/journeys.js';
import { useSettings } from '../../components/SettingsLine.jsx';
import { StyleCover } from '../../browse/styles/StyleCover.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { styleName } from '../../browse/styles/styleBits.jsx';
import { openStudio } from '../../browse/styles/studioDoors.js';
import { useKept, useKeptDrops } from '../../lib/recommend/keptStore.js';
import { loadFlightFile } from '../../lib/flights/flightData.js';
import { pastAgainSeed } from '../../lib/plan/seedWriters.js';
import { doorGroups } from '../../lib/plan/doorGroup.js';
import { useTogether } from '../../together/useTogether.js';
import { openVrienden } from '../../together/openVrienden.js';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { useWhereabouts } from '../../lib/useWhereabouts.js';
import { openSettings } from '../../browse/settings/settingsSheetStore.js';
import { PlaceTop } from './PlaceTop.jsx';
import { KindFlow } from './KindFlow.jsx';
import { PhotoCredits } from './PhotoCredits.jsx';
import { kindsFrom, startIndex } from './kindFlowModel.js';
import { Ticket } from './home/Ticket.jsx';
import { StyleStack } from './home/StyleStack.jsx';
import { usePullStretch } from './home/usePullStretch.js';
import { fromLabel } from './home/fromLabel.js';
import { usePlaceLocalName } from '../../lib/search/localNames.js';
import { QuickTiles } from './home/QuickTiles.jsx';
import { homePeople } from './home/homePeople.js';
import { TripsSection } from './trips/TripsSection.jsx';
import { tripsByState, todayISO } from './trips/tripsModel.js';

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

/**
 * PlanHome (T743 to T747, T809; K1 reel tabs v2; K1 Plan round 1, comp v5
 * approved 2026-12-16, owner notes 71 to 76), the Plan place's first page.
 * One layout, with or without trips: the photo of the traveller's place
 * with only the page face on it, running up under the status bar; the
 * question; the ticket (Van opens the departure sheet, Naar opens the flow's
 * first question, Stijl springs the style stack, its stub "Plan met Viantra"
 * starts the questions); Snel starten as photo tiles (option B); "Your
 * trips" (lane R's TripsSection, always, with its empty states); Viantra's
 * Custom Trips (lane K's deck); the photo credits link at the foot. One
 * staged arrival when the traveller opens Plan (useArrival). Round 1b
 * (comp v6, owner notes 77 and 78): the top stretches on a pull
 * (usePullStretch) and sits higher, Van names a country once
 * (home/fromLabel.js), Stijl opens the style stack (home/StyleStack.jsx).
 *
 *   trips                [{ id, name, cover, start, end, months, nights,
 *                          stopCount, status, account, iso2s }], ready to draw
 *   onStart(door)        a new trip through the one entrance
 *                        (lib/plan/startDoor.js): {} asks the questions,
 *                        { tell } opens Tell, { fast } the priced trips,
 *                        { seed } a door's seed, { group } Met vrienden
 *   onOpenTrip(trip)     that trip, in the trip planner
 *   onDeleteTrip(trip)   a device trip, after its confirm
 *   onOpenTrips(slug?)   Viantra's own trips (T752), on one kind when named
 *   onOpenKept()         My trips on the kept trips (T807)
 *   onAddPast()          the past-trip form ("Een eerdere reis toevoegen")
 *   onOpenJourney(id)    a ready-made trip's page (Verras me's "Plan deze reis", lane S)
 */
export function PlanHome({ titleTag = 'h1', trips = [], onStart, onOpenTrip, onDeleteTrip, onOpenTrips, onOpenKept = null, onAddPast = null, onOpenJourney = null }) {
  const { t, lang } = useI18n();
  const kept = useKept();
  const drops = useKeptDrops(kept, loadFlightFile);
  // T807: kept trips whose flight got cheaper since, as a mark on "From saved".
  const cheaper = kept.filter((r) => drops[r.id]).length;
  const Title = titleTag;
  const arriving = useArrival();
  const ts = useSettings()?.travelStyles || null;
  const styleRow = useRef(null);
  const [stackOpen, setStackOpen] = useState(false);
  const rootRef = useRef(null);
  usePullStretch(rootRef);

  // The kinds of ready-made trips: every one the index lists with a photo.
  const [index, setIndex] = useState(null);
  useEffect(() => {
    let live = true;
    loadJourneyIndex().then((ix) => { if (live) setIndex(ix); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const kinds = useMemo(() => kindsFrom(index).map((k) => ({ ...k, name: typeLabel(k.slug, t, k.name) })), [index, t]);
  const seasonAt = startIndex(kinds, SEASON[new Date().getMonth() + 1]);
  // The season's kinds first, for Verras me's photos and the tiles' fallbacks.
  const seasonKinds = useMemo(() => [...kinds.slice(seasonAt), ...kinds.slice(0, seasonAt)], [kinds, seasonAt]);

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

  const byState = useMemo(() => tripsByState(trips), [trips]);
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
  // already loads at start, so it adds no fetch and never waits on it. A
  // group enters the one Plan flow through the same entrance as every door
  // (lib/plan/startDoor.js `group`, lane F); with no group in play it opens
  // Friends.
  const tg = useTogether();
  const groupsInPlay = useMemo(
    () => (tg.signedIn ? doorGroups({ groups: tg.groups, circles: tg.circles, destinations, today: todayISO() }) : []),
    [tg.signedIn, tg.groups, tg.circles, destinations],
  );
  const people = useMemo(() => homePeople(groupsInPlay, tg.userId), [groupsInPlay, tg.userId]);

  // The ticket's Van (note 77 b): a country start names the country once in
  // the app's language; a town keeps its own name (the local one when
  // Viantra knows it, only for the start's own catalogue town) over its country.
  const startTown = where.id ? destinations?.[where.id] || null : null;
  const ownTown = startTown && String(startTown.city || '').trim().toLowerCase() === String(where.name || '').trim().toLowerCase() ? startTown : null;
  const townLocal = usePlaceLocalName(ownTown, lang) || '';
  const van = fromLabel(where, lang, townLocal);
  const active = ts?.active || null;
  // A tile with no photo of its own takes a kind Verras me does not show (its first four).
  const pick = (i) => seasonKinds[i % Math.max(1, seasonKinds.length)]?.hero?.url || '';

  return (
    <div className={`pfx pfh ptop${arriving ? ' is-arriving' : ''}`} ref={rootRef}>
      {/* House style (integration, P10): the page's name, for a screen
          reader and the tab's focus; the question is what the eye reads. */}
      <Title className="pf-title sr-only" tabIndex={-1}>{t('pf.home.planTitle')}</Title>
      <div className="pfx-top">
        <PlaceTop photo={photo} />
        <div className="pfx-words">
          <Question text={t('pf.home.q')} word={t('pf.home.qWord')} />
          <div className="pfa" style={{ '--t': 220 }}>
            <Ticket
              from={van.big}
              fromCountry={van.sub}
              onFrom={() => openSettings({ step: 'start' })}
              onTo={() => onStart({ tell: true })}
              styleName={ts ? (active ? styleName(t, active) : t('pf.style.none')) : null}
              styleCover={active ? <StyleCover style={active} tone={active.tone} /> : <HouseIcon.style size={24} />}
              onStyle={ts ? () => (ts.list?.length ? setStackOpen(true) : openStudio(ts)) : null}
              styleRef={styleRow}
              styleOpen={stackOpen}
              onGo={() => onStart({})}
            />
          </div>
        </div>
        <QuickTiles
          photos={seasonKinds.slice(0, 4).map((k) => ({ url: k.hero.url }))}
          onSurprise={() => onStart({ fast: true })}
          onOpenJourney={onOpenJourney}
          groups={groupsInPlay}
          people={people}
          me={tg.userId}
          onGroup={(g) => onStart({ group: { group: g.group, place: g.place } })}
          onAllFriends={() => openVrienden('home')}
          cheaper={cheaper}
          onOpenKept={onOpenKept}
          keptPhoto={kept.find((r) => r.image)?.image || pick(4)}
          past={lastPast ? { name: lastPast.name, photo: lastPast.cover || pick(5), onPlan: () => planAgain(lastPast) } : null}
        />
      </div>

      <div className="pfx-lower">
        <TripsSection trips={trips} onOpenTrip={onOpenTrip} onDeleteTrip={onDeleteTrip} onStart={onStart} onAddPast={onAddPast} />
        <KindFlow kinds={kinds} start={seasonAt} onOpenKind={(slug) => onOpenTrips(slug)} onOpenAll={() => onOpenTrips()} />
      </div>

      <div className="pfx-foot">
        <PhotoCredits photos={credits} />
      </div>

      {stackOpen && ts && <StyleStack ts={ts} onClose={() => { setStackOpen(false); styleRow.current?.focus?.(); }} />}
    </div>
  );
}

import React, { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { Button, IconButton, Segmented } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, ListDayIcon, MapPinIcon } from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { StateScreen } from '../../components/StatePicture.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { StrokeText } from '../flow/PlanStage.jsx';
import { FlowTicket } from '../flow/ticket/FlowTicket.jsx';
import { ticketFields } from '../flow/tellTicket.js';
import { useStartLabel, useTownName } from '../flow/ticket/useTownName.js';
import { PlaceNames, usePlaceNames } from './usePlaceNames.js';
import { useMonths } from '../flow/flowHooks.js';
import { MAX_COMPARE } from '../../lib/recommend/compare.js';
import { answersKey } from './finderHooks.js';
import { readSkips, writeSkips } from '../../lib/recommend/keptStore.js';
import { TripCard } from './TripCard.jsx';
import { ListCard, SwipeCard } from './ResultCards.jsx';
import { TripDeck } from './TripDeck.jsx';
import { ticketWhen } from './listModel.js';
import { StyleCover } from '../../browse/styles/StyleCover.jsx';
import { TripCompare } from './TripCompare.jsx';
import { PAGE, QUICK_FILTERS, SORTS, countryLabel, filterTrips, groupHead, shortDuration, sortTrips, thereMinutes, totalLeavesOut, tripName } from './finderText.js';
import { themedRows, rowWhy } from '../../lib/recommend/rows.js';
import { useKept } from '../../lib/recommend/keptStore.js';
import { libraryShortlist } from '../../lib/recommend/moreSearch.js';
import { searchMoreInSteps } from '../../lib/recommend/searchMore.js';
import { crowdTier, dayHighs } from '../../lib/recommend/compare.js';
import { formatMoney } from '../../lib/money.js';
import { monthName } from '../../lib/dates.js';
import { diverseOrder } from '../../lib/recommend/diversify.js';
import { bandFit, budgetSplit } from '../../lib/recommend/budgetCompass.js';
import { haversineKm } from '../../lib/nearby.js';
import { lessHint, lessOrder, likeThis, markOf } from '../../lib/recommend/moreLess.js';
import { useHoldApp } from '../flow/StyleBar.jsx';
import { haptic } from '../../lib/haptics.js';
import { tokenMs } from '../../lib/motion.js';

/** The cheapest whole total in the list (the best-value pin), when two or more have one. */
// The planner's own words for a trip shape (questions.js g:shape).
const SHAPE_LABEL = { one: 'pf.o.shapeOne', towns: 'pf.o.shapeTowns', road: 'pf.o.shapeRoad', countries: 'pf.o.shapeCountries' };

const cheapestOf = (trips) => {
  const whole = sortTrips(trips, 'cheapest').filter((x) => !totalLeavesOut(x) && Number.isFinite(x.total?.group ?? x.total?.perPerson));
  return whole.length > 1 ? whole[0].id : null;
};

// maplibre arrives only when the traveller asks for the map (T868).
const TripsMap = lazy(() => import('./TripsMap.jsx'));

// From 1024 px the map stands beside the list (T880), as on Explore.
// K1 (reel tabs v2, checkpoint D2+D3): below that List and Map are one
// small control at the right of the head.
const WIDE = '(min-width: 1024px)';
function useWide(query = WIDE) {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.(query).matches));
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const on = (e) => setWide(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return wide;
}

// The Compare ticks for this visit (T802), per answer set: the same answers
// find the same trips with the same ids, so the ticks hold while the
// traveller reopens a question and comes back, and clear when an answer
// changes. Memory only, never stored. The sort and the view keep the same
// way (T868).
const TICKS = new Map();
const VIEW = new Map();
// G12 R4: More and Less like this, per answer set for this visit only.
const MORE_LESS = new Map();

// The one-line ticket's route part is 194 px (the comp): its two words shrink a step when long.
const tkFit = (from, to) => {
  const n = String(from).length + String(to).length;
  return n > 19 ? ' is-tighter' : n > 14 ? ' is-tight' : '';
};

// K1 Plan round 2 (comp v4): Swipen, Lijst or Kaart, remembered on the
// device. Swipen is the default on a phone; from 1024 px the map stands
// beside the trips, so there the choice is Swipen or Lijst (Lijst first).
const VIEW_KEY = 'viantra.tripsView.v1';
const VIEWS = ['swipe', 'list', 'map'];
function readView(wide) {
  let v = null;
  try { v = window.localStorage.getItem(VIEW_KEY); } catch { /* private mode */ }
  if (!VIEWS.includes(v)) return wide ? 'list' : 'swipe';
  return wide && v === 'map' ? 'list' : v;
}
function writeView(v) {
  try { window.localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ }
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// The motion tokens, read once and before a change: reading computed style
// right after the new order is committed forces a whole style pass (about
// 11 ms a tap at 4x CPU, T803 end check).
let TIMING = null;
const motionTiming = () => {
  if (!TIMING) {
    const css = getComputedStyle(document.documentElement);
    TIMING = { duration: tokenMs('--dur-2', 200), easing: css.getPropertyValue('--ease-out').trim() || 'ease-out' };
  }
  return TIMING;
};

/**
 * Cards move to their new place when a sort re-orders the list: the
 * positions before the change are taken on the tap, and after the new
 * order is laid out each card slides from where it was (transform only,
 * --dur-2, --ease-out). Under reduced motion they jump.
 */
function useReorderMotion(order, items) {
  const before = useRef(null);
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was || reducedMotion()) return;
    const timing = motionTiming();
    for (const [id, el] of items.current) {
      const from = was.get(id);
      if (!el.animate) continue;
      if (!from) {
        el.animate([{ opacity: 0 }, { opacity: 1 }], timing);
        continue;
      }
      const to = el.getBoundingClientRect();
      const dx = from.left - to.left;
      const dy = from.top - to.top;
      if (!dx && !dy) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], timing);
    }
  }, [order]); // eslint-disable-line react-hooks/exhaustive-deps -- runs when the order changes
  return () => {
    motionTiming();
    before.current = new Map([...items.current].map(([id, el]) => [id, el.getBoundingClientRect()]));
  };
}

/**
 * The trips skipped for this answer set (T806): stored on the device, so a
 * skipped trip stays away when the same answers come back, and the list
 * says how many are hidden with a way to bring them back.
 */
function useSkips(settings) {
  const key = answersKey(settings);
  const [state, setState] = useState(() => ({ key, ids: readSkips(key) }));
  const ids = state.key === key ? state.ids : readSkips(key);
  const set = (next) => { writeSkips(key, next); setState({ key, ids: next }); };
  return [ids, set];
}

/** A value kept per answer set for this visit (the ticks, the sort, the view). */
function useVisit(store, settings, fallback) {
  const key = answersKey(settings);
  const [value, setState] = useState(() => (store.has(key) ? store.get(key) : fallback));
  const seen = useRef(key);
  useEffect(() => {
    if (seen.current === key) return;
    seen.current = key;
    setState(fallback);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- the fallback is a constant
  const set = (next) => {
    if (store === TICKS) store.clear();
    store.set(key, next);
    setState(next);
  };
  return [value, set];
}

/**
 * Trips for you, layout A (T798, rebuilt as the gallery in T868, owner's
 * marks 2026-10-29: "Results layout A, the gallery"; "Remove the levers").
 *
 * The head (T880): "21 trips for you", then every answer as a chip in one
 * row (the places named first, row T859-b), each reopening its question
 * (Continue there comes straight back, and the search runs again). Then
 * one toolbar: Sort as a menu (Best match, Cheapest, Quickest there,
 * Warmest, Quietest), Compare once two trips are ticked, the quick filters
 * (Direct, Within budget, Quiet, 25 or warmer, One base) and, from 1024 px,
 * Hide map. The trips as a photo gallery (T879): two across on a phone,
 * three from 600 px, the top pick a whole row; six at a time with "Show
 * more trips". From 1024 px the map stands beside the gallery (two across
 * there); on a phone a floating Map button above the nav switches views.
 * The Flight, Food and Bases levers are gone: the answers decide, and an
 * answer changed reruns the search instead of a second set of controls.
 *
 * Map: the same trips as price pins (TripsMap); a pin picks a trip and its
 * card shows beside the map (under it on a phone); the card opens it.
 *
 * Compare (T802): each card's small menu ticks it, up to four; from two
 * ticks Compare in the row opens the compare table (TripCompare).
 *
 *   trips          the ranked trips, with any swap the preview made
 *   markedId       the trip the traveller planned last (back from the planner)
 *   onOpen(trip, el)  open the trip; `el` gets focus back on close
 *   onReopen(id)   reopen one question
 *   refine         T1103: a node under the answers (the refine card after the short setup)
 *   onPlan(trip)   "Plan this trip" from the compare table (T801's hand-off)
 *   keeper         the heart (useKeepTrip), shared with the searching screen
 *   ui             the app parts TripFlow hands down (see FindingTrips)
 *
 * Keep and skip (T806): a heart on each card keeps the trip in My trips
 * (keptStore), "Not for me" in its menu hides it for these answers; the
 * hidden ones are counted under the list with "Show them again".
 *
 * K1 (reel tabs v2, checkpoint D2+D3, approved 2026-12-02): the head is the
 * back disc and List or Map; the Style tab under it on a phone and a tablet;
 * the title; the answers as one bar of three facts; one quiet row, "Trip
 * settings" (the gear's door), the sort word (a short sheet of every sort)
 * and "Filters, n" (a sheet with "Show n trips"). The best fit leads, then
 * full-width photo cards. Two ticked trips raise a dark line, "2 trips
 * ticked, Compare"; a trip hidden from its menu raises "Lagos hidden, Undo".
 *
 *   onSettings, settingsRef   the trip settings and its focus return
 *   heldStrip                 the Style held strip, above the list
 */
export function TripsForYou({ input = null, settings, trips: found, pricing = 0, pinned = [], destinations, originName, home = null, markedId = null, onBack, onOpen, onReopen, onPlan, cardRefs, keeper, ui, onSettings = null, settingsRef = null, heldStrip = null, refine = null, onHelp = null, onFlight = null, onGround = null }) {
  const { t, lang } = useI18n();
  const [skips, setSkips] = useSkips(settings);
  // G12 early results: a list that opened while pricing fades each new card
  // in (opacity only, nothing slides; none under reduced motion).
  const [arriving] = useState(() => pricing > 0);
  // G12 R5: the kept trips, for the Like your saved row.
  const keptList = useKept();
  // G12 R6: Another month, cheaper, priced only on "Search more" (L0: the
  // first run already takes 2 to 3.5 s on a desktop, so no extra pricing
  // runs before the traveller asks). null = not asked, 'busy', then
  // { month, library } (each [] when none found).
  const [more, setMore] = useState(null);
  const moreRun = useRef(0);
  // A new answer set is a new list: an earlier search no longer applies.
  // G12 early results: the list grows while it is priced, so only a new
  // answer set (not each arriving card) clears it.
  const listKey = answersKey(settings);
  useEffect(() => { moreRun.current += 1; setMore(null); }, [listKey]);
  const searchMore = () => {
    const run = ++moreRun.current;
    setMore({ month: [], library: [], left: null });
    const ref = found[0] || null;
    // G12 B7a (R6): Viantra's own journeys that fit the window, loaded only
    // now (a few small files), placed on catalogue towns and priced by the
    // same engine as the list; the journey library loads in its own chunk.
    // They load while the other months are priced.
    const journeys = import('../../lib/journeys.js')
      .then(({ loadAllJourneyCards, loadJourney }) => loadAllJourneyCards()
        .then((cards) => Promise.all(libraryShortlist(cards, ref, { settings }).map((c) => loadJourney(c.id).catch(() => null)))))
      .catch(() => []);
    // G12 early results: each priced trip appends as it is ready (lib/recommend/searchMore.js).
    searchMoreInSteps({
      trips: found, input, ref, journeys,
      alive: () => run === moreRun.current,
      onSome: (some) => { if (run === moreRun.current) setMore(some); },
    }).catch(() => { if (run === moreRun.current) setMore({ month: [], library: [], left: 0 }); });
  };
  const moreFound = more || null;
  const moreBusy = Boolean(more) && more.left !== 0;
  const moreCount = moreFound ? moreFound.month.length + moreFound.library.length : 0;
  const [sort, setSortState] = useVisit(VIEW, settings, { sort: 'match', map: false, side: true, quick: [] });
  const wide = useWide();
  const [view, setViewState] = useState(() => readView(typeof window !== 'undefined' && Boolean(window.matchMedia?.(WIDE).matches)));
  const setView = (v) => { writeView(v); setViewState(v); };
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersRef = useRef(null);
  // G12 L8: under a ceiling the trips over it leave the list; up to three
  // just over (within 10%) come back apart under "Just over".
  const capped = budgetSplit(found, settings.guide?.budget);
  const kept = skips.length ? capped.list.filter((x) => !skips.includes(x.id)) : capped.list;
  const nearBy = capped.near.filter((x) => !skips.includes(x.trip.id));
  const quick = sort.quick || [];
  const sorted = sortTrips(filterTrips(kept, quick, destinations), sort.sort, destinations);
  // G12 R1: in the engine's own order rank 1 stays the pure best and the next
  // five are picked to differ (country, shape, price band); the rest follow.
  const [ml, setMl] = useVisit(MORE_LESS, settings, { more: null, less: [], undo: null });
  const app = useHoldApp();
  // G12 R4: what was marked "Less like this" sinks softly (capped, never a filter).
  // G12 early results: the cards shown while the list was priced (`pinned`)
  // keep their slots; the rest of the diverse top set continues from them,
  // and Less like this moves only the cards after them. While pricing, only
  // the pinned cards show, whatever sort a past visit left.
  const engineOrder = sort.sort === 'match' || pricing > 0;
  const ordered = engineOrder ? diverseOrder(sorted, { pinned }) : sorted;
  const firm = engineOrder ? pinned.filter((id) => sorted.some((x) => x.id === id)).length : 0;
  const trips = pricing > 0 ? ordered.slice(0, firm) : [...ordered.slice(0, firm), ...lessOrder(ordered.slice(firm), ml.less)];
  const moreOf = ml.more ? found.find((x) => x.id === ml.more) || null : null;
  const likeRow = moreOf ? likeThis(moreOf, trips) : [];
  const hint = lessHint(ml.less);
  const hidden = capped.list.length - kept.length;
  const focusNext = useRef(null);
  const months = useMonths();
  const titleRef = useRef(null);
  const markedAt = markedId ? trips.findIndex((x) => x.id === markedId) : -1;
  const [shown, setShown] = useState(() => Math.max(PAGE, markedAt + 1));
  const [ticks, setTicks] = useVisit(TICKS, settings, []);
  const [refused, setRefused] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [pickedId, setPickedId] = useState(null);
  // The trip under the pointer, shared by the gallery and the map (T883).
  const [hotId, setHotId] = useState(null);
  const items = useRef(new Map());
  const order = trips.slice(0, shown).map((x) => x.id).join();
  const snapshot = useReorderMotion(order, items);
  // K1 Plan round 2: the one-line ticket over the trips (Van, Naar, the dates
  // the trips were priced on, the party, the style mark). Its tap opens the
  // basics in the trip settings, which save the start as `settings.from`
  // (bug 4: the old From chip wrote only the app's start).
  const tk0 = ticketFields(settings, { start: { name: originName } });
  // The start in the reader's language ("Brussel", not "Brussels"): the
  // trip's own start through the gazetteer, else the app's start as Plan
  // home's ticket says it (lane F, ticket/useTownName.js).
  const ownStart = useTownName(settings.from?.name || '', settings.from?.lat, settings.from?.lng, lang);
  const appStart = useStartLabel(lang);
  const tk = { ...tk0, from: settings.from?.name ? ownStart : (appStart || tk0.from) };
  const whenLine = ticketWhen(settings, found, { t, lang, monthNames: months });
  const head = found[0] ? groupHead(found[0]) : Math.max(1, (settings.party?.adults || 0) + (settings.party?.kids || 0) + (settings.party?.babies || 0));
  const style = (app?.travelStyles?.list || []).find((x) => x.id === settings.style) || null;
  // A ticked trip that is no longer in the list is not compared.
  const ticked = ticks.map((id) => trips.find((x) => x.id === id)).filter(Boolean);
  const onMap = !wide && view === 'map';
  const swipe = view === 'swipe';
  const side = wide && sort.side !== false;
  const picked = (pickedId && trips.find((x) => x.id === pickedId)) || trips[0] || null;

  const setSort = (value) => {
    if (value === sort.sort) return;
    snapshot();
    setSortState({ ...sort, sort: value });
  };
  const filtersOn = quick.length;
  const setSide = (on) => setSortState({ ...sort, side: on });
  const toggleQuick = (k) => {
    snapshot();
    setSortState({ ...sort, quick: quick.includes(k) ? quick.filter((x) => x !== k) : [...quick, k] });
  };

  useEffect(() => {
    // Back from the planner: focus the trip they planned; else the heading.
    const card = markedId ? cardRefs.current.get(markedId) : null;
    (card || titleRef.current)?.focus({ preventScroll: !card });
    if (card) card.scrollIntoView?.({ block: 'center' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on arrival

  useEffect(() => {
    // After a skip, focus moves to the next trip's name (or the heading).
    if (!focusNext.current) return;
    const id = focusNext.current;
    focusNext.current = null;
    (cardRefs.current.get(id) || titleRef.current)?.focus();
  });

  const skipOne = (trip) => {
    const at = trips.findIndex((x) => x.id === trip.id);
    focusNext.current = (trips[at + 1] || trips[at - 1])?.id || '__title';
    setTicks(ticks.filter((x) => x !== trip.id));
    setSkips([...skips, trip.id]);
  };

  const moreLike = (trip) => setMl({ ...ml, more: trip.id, undo: null });
  const lessLike = (trip) => {
    skipOne(trip);
    setMl({ ...ml, less: [...ml.less.filter((x) => x.id !== trip.id), markOf(trip)], undo: trip.id });
  };
  const undoLess = () => {
    setSkips(skips.filter((x) => x !== ml.undo));
    setMl({ ...ml, less: ml.less.filter((x) => x.id !== ml.undo), undo: null });
  };
  const hintText = hint && (hint.kind === 'country'
    ? countryLabel({ iso2: hint.iso2, country: hint.iso2 }, lang)
    : t(SHAPE_LABEL[hint.shape] || 'pf.o.shapeTowns'));

  useEffect(() => {
    if (!refused) return undefined;
    const id = setTimeout(() => setRefused(null), 4000);
    return () => clearTimeout(id);
  }, [refused]);

  const toggle = (id) => {
    const live = ticked.map((x) => x.id);
    if (live.includes(id)) {
      setRefused(null);
      setTicks(live.filter((x) => x !== id));
    } else if (live.length >= MAX_COMPARE) {
      setRefused(id);
    } else {
      setRefused(null);
      setTicks([...live, id]);
    }
  };

  // G12 early results: the cheapest tag needs the whole list, and a tag added
  // to a card shown while pricing would grow it and push the cards below; so
  // it waits for the list and never lands on a card shown before that.
  const cheapestId = pricing > 0 ? null : cheapestOf(trips);
  const tagged = cheapestId && !pinned.includes(cheapestId) ? cheapestId : null;
  // G12 L12 (decision §3.4, 0013): the past trip's own logged spend a day, as
  // a reference line only. It is the traveller's figure, not like for like
  // with Viantra's totals, so it never sets a budget, sorts, or is compared.
  const band = bandFit(trips, settings.guide?.budget);
  const ref = settings.spendRef;
  const spendLine = ref?.eurPP > 0 && ref.nights > 0
    ? t('tf.spendRef', { name: [ref.label, ref.year || ''].filter(Boolean).join(' '), eur: formatMoney(ref.eurPP / ref.nights, { locale: lang }) })
    : '';
  // G12 R2: themed rows from the trips already priced, under the best pick
  // and the diverse five, only in the engine's own order with no quick
  // filter (a sort or a filter is the traveller's own way to keep looking).
  // G12 B5: the straight-line distance from home, for Close by when the flight times are missing.
  const kmFromHome = (x) => {
    const d = destinations?.[x.places?.[0]?.id];
    const lat = d?.city_lat ?? d?.lat;
    const lon = d?.city_lon ?? d?.lon;
    if (!Number.isFinite(home?.lat) || !Number.isFinite(home?.lon) || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    return haversineKm(home.lat, home.lon, lat, lon);
  };
  const acc = { minutes: thereMinutes, km: kmFromHome, highs: (x) => dayHighs(x, destinations), crowd: (x) => crowdTier(x, destinations) };
  // G12 early results: rows read the whole priced list (a row's order would
  // shift with each new trip), so they come below the top set once pricing ends.
  const rows = sort.sort === 'match' && !quick.length && !onMap && !pricing
    ? themedRows(trips, { ...acc, settings, kept: keptList, topIds: trips.slice(0, PAGE).map((x) => x.id) })
    : [];
  const rowTitle = (r) => {
    if (r.key === 'near' && r.basis === 'km') return t('tf.row.nearKm');
    if (r.key === 'warm') return r.month ? t('tf.row.warm', { month: monthName(r.month, lang) }) : t('tf.row.warmAny');
    if (r.key === 'past') return t('tf.row.past', { name: r.name });
    return t(`tf.row.${r.key}`);
  };
  const whyText = (r, trip) => {
    const w = rowWhy(r, trip, acc);
    if (!w) return '';
    if (w.key === 'tf.row.less') return t(w.key, { eur: formatMoney(w.eur, { locale: lang }) });
    if (w.key === 'tf.row.time') return t(w.key, { time: shortDuration(t, w.minutes) });
    if (w.key === 'tf.row.high') return t(w.key, { c: w.c });
    if (w.key === 'tf.row.km') return t(w.key, { km: new Intl.NumberFormat(lang).format(w.km) });
    if ('country' in w || 'name' in w) return t(w.key, { country: w.country || '', name: w.name || '' });
    return t(w.key, { month: monthName(w.month, lang) });
  };
  // "All n" opens the row's sort on the full list below.
  const showAll = (r) => { setSort(r.sort); titleRef.current?.scrollIntoView?.({ block: 'start' }); };
  // The top pick takes a whole row while the list is in the engine's order (T879).
  // G12 early results: counted with the trips still to price, so rank 1 does
  // not change its size when the third card arrives.
  const featId = engineOrder && trips.length + pricing > 2 ? trips[0].id : null;
  const card = (trip, { feat = false, why = '', compact = false } = {}) => (
    <TripCard
      trip={trip}
      destinations={destinations}
      settings={settings}
      feat={feat}
      why={why}
      compact={compact}
      best={trip.id === tagged}
      marked={trip.id === markedId}
      onOpen={onOpen}
      compare={{ ticked: ticks.includes(trip.id), refused: refused === trip.id, full: ticked.length >= MAX_COMPARE, onToggle: toggle }}
      keep={{ kept: keeper.isKept(trip.id), onKeep: keeper.toggle, onMore: moreLike, onLess: lessLike }}
      ref={(el) => { if (el) cardRefs.current.set(trip.id, el); else cardRefs.current.delete(trip.id); }}
    />
  );

  // K1 Plan round 2: the list and swipe cards. "Zoek vlucht" opens the trip
  // with its flight line open (the flight door); "Trein of auto" reopens the
  // way there (Erheen), which comes straight back to the trips.
  const r2 = (trip) => ({
    trip, destinations, settings,
    feat: trip.id === featId,
    marked: trip.id === markedId,
    onOpen,
    compare: { ticked: ticks.includes(trip.id), onToggle: toggle },
    keep: { kept: keeper.isKept(trip.id), onKeep: keeper.toggle, onMore: moreLike, onLess: lessLike },
    onFlight: onFlight ? (x) => onFlight(x, cardRefs.current.get(x.id) || null) : null,
    onGround: onGround || (onReopen ? () => onReopen('way') : null),
    ref: (el) => { if (el) cardRefs.current.set(trip.id, el); else cardRefs.current.delete(trip.id); },
  });

  const mapNode = (
    <Suspense fallback={<div className="tff-map is-loading" aria-busy="true"><span className="sr-only">{t('state.loading')}</span></div>}>
      <TripsMap trips={trips} destinations={destinations} pickedId={picked?.id || null} cheapestId={cheapestId} onPick={setPickedId} label={t('tf.map.label')}
        home={home} hotId={hotId} onHot={setHotId}
        pad={side ? { top: 72, right: 64, bottom: 320, left: 64 } : 56} />
    </Suspense>
  );
  // K1 step D, stage 3 review (the comp's desktop frame): from 1024 px the
  // map is a sticky column beside everything under the head (title, answers,
  // sort, list), not beside the list alone.
  const wrapSide = (body) => (side ? (
    <div className="tff-split">
      <div className="tff-split-main">{body}</div>
      <div className="tff-split-map">
        {mapNode}
        <Button variant="secondary" size="sm" className="tff-view is-on-map" iconStart={<ListDayIcon size={16} />} aria-pressed haptic="tick" onClick={() => setSide(false)}>
          {t('tf.view.hideMap')}
        </Button>
        {picked && <div className="tff-mapcard is-float">{card(picked, { compact: true })}</div>}
      </div>
    </div>
  ) : body);

  // K1 Plan round 2: Swipen, Lijst, Kaart at the right of the head (from
  // 1024 px Swipen and Lijst; the map is the column beside them).
  const viewOptions = [
    { value: 'swipe', label: t('tf.r2.view.swipe'), icon: <HouseIcon.ticket size={18} /> },
    { value: 'list', label: t('tf.r2.view.list'), icon: <HouseIcon.listRows size={18} /> },
    ...(wide ? [] : [{ value: 'map', label: t('tf.r2.view.map'), icon: <HouseIcon.map size={18} /> }]),
  ];
  const viewTabs = trips.length > 0 && (
    <Segmented size="sm" className="r2l-views" label={t('tf.view.label')} value={onMap ? 'map' : swipe ? 'swipe' : 'list'}
      onChange={(v) => { haptic('tick'); setView(v); }} options={viewOptions} />
  );
  const sortWord = (v) => t(v === 'shortest' ? 'tf.sort.segShortest' : `tf.sort.${v}`);
  const sortOn = filtersOn > 0 || sort.sort !== 'match';
  // The dark lines above the dock: a trip hidden from its menu, two ticked.
  // The place names in the app's language for what is on screen (the cards, the deck, the rows).
  const placeNames = usePlaceNames([...trips.slice(0, shown), ...rows.flatMap((r) => r.trips), ...likeRow, ...nearBy.map((x) => x.trip)]
    .flatMap((x) => (x.places || []).map((p) => p.id)), destinations, lang);
  const hiddenName = ml.undo ? tripName(found.find((x) => x.id === ml.undo) || { places: [], country: '' }, destinations, lang, placeNames) : '';

  return (
    <PlaceNames.Provider value={placeNames}>
    <div className={`pf-step tff-trips r2l${side ? ' has-side' : ''}${arriving ? ' is-arriving' : ''}`}>
      {/* K1 Plan round 2 (comp v4 f-list): back, "Reizen voor jou" on the stroke, the view switch. */}
      <div className="r2l-head">
        <IconButton tone="surface" label={t('pf.back')} onClick={onBack} haptic="tick" className="pf-round pf-head-back">
          <HouseIcon.prev size={22} />
        </IconButton>
        <h2 className="pf-title r2l-title" tabIndex={-1} ref={titleRef}><StrokeText text={t('tf.list.title')} /></h2>
        {viewTabs}
      </div>
      {/* G12 early results: no count until every trip is priced; the count is said, not printed (no counts in a title). */}
      <p className="sr-only" role="status">{pricing > 0 ? '' : t(trips.length === 1 ? 'tf.list.titleOne' : 'tf.list.titleN', { n: trips.length })}</p>
      {wrapSide(<>
      {/* Long Van and Naar words shrink a step so nothing is cut (owner-eye 2). */}
      <div className={`r2l-tk-wrap${tkFit(tk.from, tk.to || t('tf.r2.anywhere'))}`} ref={settingsRef}>
        <FlowTicket variant="line" from={tk.from} to={tk.to || t('tf.r2.anywhere')}
          style={{ cover: style?.who ? <StyleCover style={style} /> : null }}
          line={{ title: whenLine, sub: t(head === 1 ? 'tf.r2.people1' : 'tf.r2.peopleN', { n: head }) }}
          onLine={onSettings} />
      </div>
      {spendLine && <p className="tff-spendref">{spendLine}</p>}
      {/* G12 L15: a Vrienden group's band, the trips that fit everyone (only those that can be judged).
          G12 early results: its line is held empty while pricing, so the cards under it do not move when it fills. */}
      {pricing > 0 && settings.guide?.budget?.mode === 'band' && <p className="tff-spendref" data-band="" aria-hidden="true">{' '}</p>}
      {!pricing && band && band.judged > 0 && (
        <p className="tff-spendref" data-band="">{t('tf.band.line', { eur: formatMoney(band.eur, { locale: lang }), n: band.fits, m: band.judged })}</p>
      )}

      {/* G12 early results: a sort or filter would reorder cards that are still
          arriving, so the toolbar waits for the whole list (React 18 has no
          boolean inert, so it is written as an empty string). */}
      <div className={`tff-toolbar r2l-tools${pricing > 0 ? ' is-waiting' : ''}`} role="toolbar" aria-label={t('tf.quick.label')}
        inert={pricing > 0 ? '' : undefined} aria-disabled={pricing > 0 || undefined}>
        {/* K1 Plan round 2: Help me kiezen (the side path, a sheet over the
            list) and one pill for the sort and the filters (the sort moved
            into the filters sheet). The trip settings are the ticket's tap. */}
        {onHelp && (
          <Pressable className="r2l-pill is-main" haptic="tick" aria-haspopup="dialog" onClick={onHelp}>
            <HouseIcon.ask size={18} />{t('tf.r2.help')}
          </Pressable>
        )}
        <Pressable ref={filtersRef} className={`r2l-pill${sortOn ? ' is-on' : ''}`} haptic="tick" aria-haspopup="dialog" aria-expanded={filtersOpen}
          aria-label={sortOn ? t('tf.r2.sortFilterOn', { sort: sortWord(sort.sort), n: filtersOn }) : undefined} onClick={() => setFiltersOpen(true)}>
          <HouseIcon.filter size={17} />{t('tf.r2.sortFilter')}
        </Pressable>
        {wide && !side && (
          <Button variant="secondary" size="sm" className="tff-view" iconStart={<MapPinIcon size={16} />} aria-pressed={false} haptic="tick" onClick={() => setSide(true)}>
            {t('tf.view.showMap')}
          </Button>
        )}
      </div>
      {heldStrip}
      {filtersOpen && (
        <SheetShell title={t('tf.r2.sortFilter')} onClose={() => setFiltersOpen(false)} anchorRef={filtersRef} width={420} className="pf-settings tff-filters-sheet">
          <div className="tff-filters-body">
            <h3 className="r2l-sheet-h">{t('tf.r2.sortBy')}</h3>
            <ul className="tff-sort-rows" role="radiogroup" aria-label={t('tf.sort.label')}>
              {SORTS.map((v) => {
                const on = sort.sort === v;
                return (
                  <li key={v}>
                    <Button variant="quiet" role="radio" aria-checked={on} className={`tff-sort-row${on ? ' is-on' : ''}`} haptic="tick"
                      onClick={() => setSort(v)}>
                      <span className="tff-sort-word">{t(`tf.sort.${v}`)}</span>
                      <span className="tff-tick is-round" aria-hidden="true">{on && <CheckIcon size={14} />}</span>
                    </Button>
                  </li>
                );
              })}
            </ul>
            <h3 className="r2l-sheet-h">{t('tf.r2.filters')}</h3>
            <div className="tff-quicks" role="group" aria-label={t('tf.quick.label')}>
              {Object.keys(QUICK_FILTERS).map((k) => {
                const on = quick.includes(k);
                return (
                  <Button key={k} variant="secondary" size="sm" className={`tff-quick${on ? ' is-on' : ''}`} aria-pressed={on} haptic="tick"
                    iconStart={on ? <CheckIcon size={14} /> : null} onClick={() => toggleQuick(k)}>
                    {t(`tf.quick.${k}`)}
                  </Button>
                );
              })}
            </div>
            <Button variant="primary" go block haptic="tick" data-foot="main" onClick={() => setFiltersOpen(false)}>{t(trips.length === 1 ? 'tf.filter.showOne' : 'tf.filter.show', { n: trips.length })}</Button>
          </div>
        </SheetShell>
      )}
      {hint && app?.travelStyles?.setOpen && (
        <p className="tff-ml-note">
          <span>{t('tf.ml.hint', { what: hintText })}</span>
          <Button variant="quiet" size="sm" onClick={() => app.travelStyles.setOpen({ view: 'overview' })}>{t('tf.ml.hintGo')}</Button>
        </p>
      )}
      {likeRow.length > 0 && (
        <section className="tff-row tff-ml-row" aria-labelledby="tff-ml-h">
          <div className="tff-row-head">
            <h3 className="tff-row-title" id="tff-ml-h">{t('tf.ml.rowTitle', { name: tripName(moreOf, destinations, lang, placeNames) })}</h3>
            <Button variant="quiet" size="sm" onClick={() => setMl({ ...ml, more: null })}>{t('pf.delta.undo')}</Button>
          </div>
          <ul className="tff-row-cards" aria-labelledby="tff-ml-h">
            {likeRow.map((trip) => <li key={trip.id}>{card(trip, { compact: true })}</li>)}
          </ul>
        </section>
      )}
      {(() => {
        // K1 (checkpoint D2+D3, owner note 2): nothing left after the filters
        // is a designed state; each filter that is on is a chip that lifts it.
        const empty = !trips.length && quick.length > 0 && (
          <StateScreen className="tff-none" picture={{ main: HouseIcon.filters, small: HouseIcon.hide }}
            line={t('tf.quick.none')} sub={t('tf.filter.behind', { n: kept.length })}
            action={{ label: t('tf.quick.clear'), onClick: () => setSortState({ ...sort, quick: [] }), haptic: 'tick' }}
            quiet={{ label: t('tf.filter.change'), onClick: () => setFiltersOpen(true) }}>
            <ul className="tff-fchips" aria-label={t('tf.quick.label')}>
              {quick.map((k) => (
                <li key={k}>
                  <Button variant="secondary" size="sm" className="tff-fchip is-x" haptic="tick" aria-label={t('tf.filter.lift', { name: t(`tf.quick.${k}`) })}
                    iconEnd={<HouseIcon.close size={14} />} onClick={() => toggleQuick(k)}>
                    {t(`tf.quick.${k}`)}
                  </Button>
                </li>
              ))}
            </ul>
          </StateScreen>
        );
        const item = (trip) => (
          <li key={trip.id} className={[trip.id === featId ? 'is-feat' : '', trip.id === hotId ? 'is-hot' : ''].filter(Boolean).join(' ') || undefined}
            onMouseEnter={side ? () => setHotId(trip.id) : undefined} onMouseLeave={side ? () => setHotId(null) : undefined}
            ref={(el) => { if (el) items.current.set(trip.id, el); else items.current.delete(trip.id); }}>
            <ListCard {...r2(trip)} />
          </li>
        );
        // G12 early results: one quiet line while trips are still priced; it
        // sits under the cards, so it goes without moving any of them.
        const pricingLine = (n) => (
          <p className="tff-pricing">
            <span className="tff-pricing-dot" aria-hidden="true" />
            {n == null ? t('tf.more.busy') : t(n === 1 ? 'tf.list.pricingOne' : 'tf.list.pricingN', { n })}
          </p>
        );
        // G12 B7a: Search more also under a list with no themed rows yet (a
        // small pool, a sort or a filter): the extra pricing still waits for the tap.
        // G12 early results: it waits for the list itself, and its trips
        // append as each is priced (lib/recommend/searchMore.js).
        const searchMoreSection = input && trips.length > 0 && !pricing && (
          <section className="tff-search-more" aria-busy={moreBusy || undefined}>
            {moreFound ? (
              <>
                {moreFound.month.length > 0 && (
                  <>
                    <h3 className="tff-rows-h">{t('tf.row.month')}</h3>
                    <ul className="tff-row-cards">
                      {moreFound.month.map((m) => (
                        <li key={m.trip.id}>{card(m.trip, { why: t('tf.row.monthWhy', { month: monthName(m.month, lang), eur: formatMoney(-m.diff, { locale: lang }) }), compact: true })}</li>
                      ))}
                    </ul>
                  </>
                )}
                {moreFound.library.length > 0 && (
                  <>
                    <h3 className="tff-rows-h">{t('tf.row.carta')}</h3>
                    <ul className="tff-row-cards">
                      {moreFound.library.map((trip) => (
                        <li key={trip.id}>{card(trip, { why: t('tf.row.cartaWhy', { title: trip.library.title }), compact: true })}</li>
                      ))}
                    </ul>
                  </>
                )}
                {moreBusy && pricingLine(moreFound.left)}
                {!moreBusy && moreCount > 0 && <p className="tff-more-found" role="status"><HouseIcon.check size={14} />{t(moreCount === 1 ? 'tf.more.foundOne' : 'tf.more.found', { n: moreCount })}</p>}
                {!moreBusy && !moreCount && <p className="tff-spendref" role="status">{t('tf.more.none')}</p>}
              </>
            ) : (
              <Button variant="secondary" size="sm" className="tff-more-btn" haptic="tick" iconStart={<HouseIcon.search size={16} />} onClick={searchMore}>{t('tf.more.search')}</Button>
            )}
          </section>
        );
        // G12 R2: with rows, the best pick and the diverse five, then the
        // rows, then the rest of the list under "Keep looking".
        const rowsSection = rows.length > 0 && (
            <section className="tff-rows" aria-labelledby="tff-rows-h">
              <h3 className="tff-rows-h" id="tff-rows-h">{t('tf.row.label')}</h3>
              {rows.map((r) => (
                <div key={r.key} className="tff-row">
                  <div className="tff-row-head">
                    <h4 className="tff-row-title">{rowTitle(r)}</h4>
                    <Button variant="quiet" size="sm" aria-label={t('tf.row.allOf', { n: r.n, row: rowTitle(r) })} onClick={() => showAll(r)}>
                      {t('tf.row.all', { n: r.n })}
                    </Button>
                  </div>
                  <ul className="tff-row-cards" aria-label={rowTitle(r)}>
                    {r.trips.map((trip) => <li key={trip.id}>{card(trip, { why: whyText(r, trip), compact: true })}</li>)}
                  </ul>
                </div>
              ))}
            </section>
        );
        // K1 Plan round 2 (comp v4 final-06): the swipe deck, one trip at a
        // time; "Toon meer reizen" is the deck's last slot.
        const deck = (
          <TripDeck trips={trips.slice(0, shown)} destinations={destinations}
            renderCard={(trip, current) => <SwipeCard {...r2(trip)} current={current} />}
            more={trips.length > shown ? <Button variant="quiet" onClick={() => setShown(shown + PAGE)}>{t('tf.list.more')}</Button> : null} />
        );
        const list = swipe ? (
          <>
            {deck}
            {pricing > 0 && pricingLine(pricing)}
            {refine}
            {rowsSection}
            {searchMoreSection}
          </>
        ) : rows.length ? (
          <>
            <ol className="tff-list r2l-list">{trips.slice(0, PAGE).map(item)}</ol>
            {/* T1103: after the short setup, the way to fit the trips closer
                (K1 step D, stage 3: under the first trips, so the best pick
                leads the page). */}
            {refine}
            {rowsSection}
            {searchMoreSection}
            {trips.length > PAGE && <h3 className="tff-more-h">{t('tf.list.keepLooking')}</h3>}
            {shown > PAGE && <ol className="tff-list r2l-list">{trips.slice(PAGE, shown).map(item)}</ol>}
          </>
        ) : (
          <>
            <ol className="tff-list r2l-list">{trips.slice(0, shown).map(item)}</ol>
            {pricing > 0 && pricingLine(pricing)}
            {refine}
            {searchMoreSection}
          </>
        );
        // K1 step D, stage 3 review: from 1024 px the map is its own column
        // from the top of the page (wrapSide), so here only the list.
        if (side) return <div className="tff-split-list">{empty || list}</div>;
        if (onMap) {
          return (
            <div className="tff-mapview">
              {mapNode}
              {picked && <div className="tff-mapcard">{card(picked, { compact: true })}</div>}
            </div>
          );
        }
        return empty || list;
      })()}
      {hidden > 0 && (
        <p className="tff-hidden" role="status">
          <span>{t('tf.keep.hidden', { n: hidden })}</span>
          <Button variant="quiet" size="sm" haptic="tick" onClick={() => setSkips([])}>{t('tf.keep.unhide')}</Button>
        </p>
      )}
      {(ml.undo || ticked.length >= 2 || refused) && (
        <div className="tff-lines">
          {refused && <p className="tff-dline" role="status"><span>{t('tf.cmp.full', { n: MAX_COMPARE })}</span></p>}
          {ml.undo && (
            <p className="tff-dline" role="status">
              <span>{t('tf.line.hidden', { name: hiddenName })}</span>
              <Button variant="quiet" size="sm" className="tff-dline-act" haptic="tick" onClick={undoLess}>{t('pf.delta.undo')}</Button>
            </p>
          )}
          {ticked.length >= 2 && (
            <p className="tff-dline">
              <span>{t('tf.line.ticked', { n: ticked.length })}</span>
              <Button variant="quiet" size="sm" className="tff-dline-act tff-cmp-open" haptic="tick" aria-haspopup="dialog" onClick={() => setComparing(true)}>{t('tf.card.compare')}</Button>
            </p>
          )}
        </div>
      )}
      {(!onMap || side) && !swipe && trips.length > shown && (
        <div className="tff-more">
          <Button variant="quiet" onClick={() => setShown(shown + PAGE)}>{t('tf.list.more')}</Button>
        </div>
      )}
      {!onMap && !pricing && capped.out > 0 && (
        <section className="tff-near" aria-labelledby="tff-near-h" data-near="">
          <h3 className="tff-rows-h" id="tff-near-h">{t('tf.near.title')}</h3>
          <p className="tff-near-note">{t('tf.near.out', { n: capped.out })}</p>
          {nearBy.length > 0 && (
            <ul className="tff-row-cards" aria-labelledby="tff-near-h">
              {nearBy.map(({ trip, verdict }) => (
                <li key={trip.id}>{card(trip, { why: t(settings.guide?.budget?.kind === 'day' ? 'tf.near.whyDay' : 'tf.near.why', { eur: formatMoney(verdict.gap, { locale: lang }) }), compact: true })}</li>
              ))}
            </ul>
          )}
        </section>
      )}
      {comparing && ticked.length >= 2 && (
        <TripCompare
          trips={ticked}
          settings={settings}
          destinations={destinations}
          ui={ui}
          onClose={() => setComparing(false)}
          onRemove={(id) => setTicks(ticked.map((x) => x.id).filter((x) => x !== id))}
          onOpen={onOpen}
          onPlan={onPlan}
        />
      )}
      </>)}
    </div>
    </PlaceNames.Provider>
  );
}

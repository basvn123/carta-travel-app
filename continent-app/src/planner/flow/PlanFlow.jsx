import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import '../../styles/planners.css';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { PlanStage, SheetHead, StepTitle } from './PlanStage.jsx';
import { StepNextContext } from './stepNext.js';
import { FlowSide, usePersonaFit } from './FlowSide.jsx';
import { personaOf } from '../../lib/recommend/persona.js';
import { usePickTick, useFocusClearOfBar, useStepIn } from './paintGuard.js';
import { QUESTIONS } from './questions.js';
import { askedSetup, askOpen, basicsOf, fineOf, firstAsked, footOf, nextAfterAnswer, tripUnderWay, prevScreen, quickStop } from './flowGraph.js';
import { normalizeSettings, nothingBooked } from './tripSettings.js';
import { exploreAnswers, seedToSettings } from '../../lib/plan/seed.js';
import { startDoor } from '../../lib/plan/startDoor.js';
import { bookedLanding } from '../../lib/plan/doors.js';
import { useSettings } from '../../components/SettingsLine.jsx';
import { markQuickStart } from './quickStart.js';
import { onResumeAsked, placeOf, recallPlace, rememberPlace, takeResume } from './flowMemory.js';
import { isQuestionScreen, markHandOff, onNowAdd, takeNowAdd } from './flowBack.js';
import { draftOf } from './draftSteps.js';
import { todayISO } from '../../lib/dates.js';
import { tripOnNow } from './home/tripOnNow.js';
import '../../styles/97-plan-r1b-t.css';
import { tokenMs } from '../../lib/motion.js';
import { QuestionBody } from './QuestionScreen.jsx';
import { useBcp47, useMonths, useTripSettings, whenText } from './flowHooks.js';
import { FlowRail } from './FlowRail.jsx';
import { stepAnswer } from './stepText.js';
import { CreateScreen } from './setupScreens.jsx';
import { StyleHeld, useTripStyleDoor } from './StyleBar.jsx';
import { TripSettingsSheet } from './TripSettingsSheet.jsx';
import { PlanHome } from './PlanHome.jsx';
import { usePlaceNames } from '../finder/usePlaceNames.js';
import { cityLabel, destCityLabel } from '../../lib/placeName.js';
import { showKeptNext } from '../../lib/recommend/keptStore.js';
import { CartaTrips } from './CartaTrips.jsx';
import { PageBar } from '../../browse/PageBar.jsx';
import { tripsStore } from '../tripsStore.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import { QuestionTicket } from './ticket/QuestionTicket.jsx';
import { ResumeSheet } from './ResumeSheet.jsx';
import { TellLiveContext } from './stepNext.js';
import { isOn } from '../../lib/flags.js';

/** The sheets over Plan home that are steps of the run too (not tied to one trip). */
const SHEETS = ['kind', 'now'];

function histState() {
  try { return window.history.state || {}; } catch { return {}; }
}

/**
 * PlanFlow (T654, T655), the Plan place with nothing open yet: the opening
 * screen (after Mindtrip's assistant), the "what do you want to plan?" sheet
 * (after Polarsteps), the setup questions of a new trip, one per screen on
 * the same sheet, and Create trip. Replaces PlanStart.
 *
 *   onNavigate(view)   'trip' | 'day' | 'trips'  (App's goTo)
 *   onCreated()        the trip exists: open it in the trip planner
 *   onAddPast()        My trips' past-trip form (T659)
 *   onOpenJourney(id)  one of Viantra's own trips, its whole week (T752)
 *   onOpenPlan(id)     an account trip, through App's open-saved-trip path
 *   destinations       the catalogue by id, for a trip's first photo and towns
 *   openAt             a door's request: { screen: 'carta', ... } or, G12 B2,
 *                      { screen: 'seed', seed, n } from App's openPlan
 *   onLandTrip(shared) G12 B2: a booked trip straight onto the trip page
 *                      (App's pendingSharedTrip)
 *   onTripToday(trip)  K1 Plan round 2 (a03): the trip under way, opened on
 *                      today ({ id, device, planId }); without it the day page
 *
 * T809: the opening lists every trip on this device (tripsStore) and, signed
 * in, the account's trips; Start planning always starts a new one.
 *
 * K1 Plan round 2 (c01, bugs 1, 5, 8, 15 and 22): every question and the two
 * sheets are a step in the browser history (state.cartaFlow, the same
 * same-address entries Explore's place layers push), so the phone's back
 * gesture, the browser's Back and the flow's own back all go one step back
 * and never out of the app. The trips sit one step above the last question
 * (flowBack.js is the way back from there).
 */
export function PlanFlow({
  onNavigate, onCreated, onAddPast = null, onOpenJourney = null, onOpenPlan = null, destinations = null, pageOver = false,
  openAt = null, onInnerChange = null, onLandTrip = null, onTripToday = null,
}) {
  const { t, lang } = useI18n();
  const months = useMonths();
  const bcp47 = useBcp47();
  const [settings, save] = useTripSettings();
  const app = useSettings();
  // Your trip so far counts the places that fit, once the answers weigh any (as on the guide questions).
  const fit = usePersonaFit(personaOf(settings.guide));
  // Where the run opens (T1123, round 2): the step the history entry names
  // (a reload, or Back from the trips), or the question lane L's way back
  // kept (flowBack `back`); else Plan home, with a run left open offered as
  // "Ga verder" (the + and the sheet), never reopened by itself (bug 22).
  const [kept] = useState(() => {
    const id = tripsStore.getActiveId();
    const allowed = ['tell', ...askedSetup(settings), 'create', ...SHEETS];
    const st = histState();
    const k = recallPlace('opening', id, allowed);
    if (st.cartaFlow && allowed.includes(st.cartaFlow) && (st.cartaFlowTrip === id || SHEETS.includes(st.cartaFlow))) {
      return { ...(k || {}), screen: st.cartaFlow, at: true };
    }
    if (k?.back) return { ...k, at: true, enter: true };
    if (k && !k.last && !settings.trip.created && isQuestionScreen(k.screen)) return { ...k, paused: true, at: false };
    return k?.paused && isQuestionScreen(k.screen) ? { ...k, at: false } : null;
  });
  const [screen, setScreen] = useState(kept?.at ? kept.screen : 'home');
  // Round 2 (bug 7, lane S): the list is read again each time the flow returns to Plan home.
  const [trips, removePlan] = useHomeTrips(destinations, screen === 'home');
  const [pausedAt, setPausedAt] = useState(kept && !kept.at ? kept.screen : null);
  const [toast, setToast] = useState(false);
  const screenRef = useRef(screen);
  screenRef.current = screen;
  // House style: the question settles in when the step changes (presentation only).
  const stepRef = useRef(null);
  useStepIn(stepRef, screen);
  usePickTick(stepRef);
  useFocusClearOfBar(stepRef);
  // T1030: Explore's doors and a closed trip page open Viantra's own trips
  // here (openAt: { screen: 'carta', style, cc, n }), the one trip library.
  const [cartaStart, setCartaStart] = useState(null);
  useEffect(() => {
    if (openAt?.screen !== 'carta') return;
    setCartaStart({ style: openAt.style || null, cc: openAt.cc || null, n: openAt.n });
    setScreen('carta');
  }, [openAt?.n]); // eslint-disable-line react-hooks/exhaustive-deps -- one open per door tap
  const [, setKind] = useState('new');
  // T1103: the trip-kind sheet is asked only while a trip is under way.
  const [kindAsked, setKindAsked] = useState(Boolean(kept?.kindAsked));
  // K1 Plan round 1: the run opened on Tell (Naar, a typed line, a booking),
  // so Tell stays its first step on the way back even when nothing was typed.
  // Lane L's "Kies zelf een plek" keeps { screen: 'tell', back: true }: Tell then leads the run.
  const [tellRun, setTellRun] = useState(Boolean(kept?.tellRun || kept?.screen === 'tell'));
  useEffect(() => {
    const id = tripsStore.getActiveId();
    const keep = screen !== 'home' && screen !== 'carta';
    if (keep) { rememberPlace('opening', id, { screen, kindAsked, tellRun }); return; }
    if (pausedAt) { rememberPlace('opening', id, { screen: pausedAt, kindAsked, tellRun, paused: true }); return; }
    // The question a made trip handed over from stays, for the way back from the trips.
    if (!recallPlace('opening', id, null)?.last) rememberPlace('opening', id, null);
  }, [screen, kindAsked, tellRun, pausedAt]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // "Je was bezig met een plan" (c04, d04): the door taken while a draft waits.
  const [resumeAsk, setResumeAsk] = useState(null);
  // Tell's live reading, so the ticket on top fills as the words are read.
  const [tellLive, setTellLive] = useState(null);
  const gearRef = useRef(null);
  const sheetRef = useRef(null);
  const Title = pageOver ? 'div' : 'h1';

  // T1037 (owner): Viantra's own trips are an inner page with the page bar.
  // K1 (checkpoint D1): a question has no page bar; its cross is the way
  // back to Plan, so the app's own head stays (it shows from 1024 px).
  useEffect(() => { onInnerChange?.(screen === 'carta'); }, [screen, onInnerChange]);
  useEffect(() => () => onInnerChange?.(false), [onInnerChange]);
  const pageBar = (
    <PageBar t={t} className="pf-bar" backLabel={t('dayws.crumbPlan')} onBack={() => leave()}
      name={t('pf.carta.title')} nameOn />
  );
  // The toast after the cross stays for --dur-note, shown once.
  useEffect(() => {
    if (!toast) return undefined;
    // Read from the token, not durationMs(): a note stays to be read under reduced motion too.
    const ms = tokenMs('--dur-note', 4000);
    const id = setTimeout(() => setToast(false), ms);
    return () => clearTimeout(id);
  }, [toast]);

  // Every move lands at the top of the sheet, focus on its heading, so a
  // screen reader hears the new question and a phone shows its start.
  useEffect(() => {
    // Plan home, and the two sheets over it (a sheet takes the focus itself).
    if (screen === 'home' || SHEETS.includes(screen)) return;
    const el = sheetRef.current?.querySelector('.pf-title');
    if (el) el.focus({ preventScroll: true });
    sheetRef.current?.scrollIntoView?.({ block: 'start' });
  }, [screen]);

  // G12 plan rethink, the question rule (decision §12): a new trip asks
  // only what its travel style does not hold (no style: every question
  // once), When and From prefilled from Explore so one tap confirms them,
  // kid ages whenever children come; then the trip is made and the planner
  // walks the help-me-choose questions the style leaves open.
  const list = useMemo(() => ['tell', ...askedSetup(settings), 'create'], [settings]);

  /* ---- The history: one entry per step (round 2, c01) ---- */
  const depth = () => Number(histState().cartaFlowDepth) || 0;
  const pushStep = (id) => {
    try {
      const st = histState();
      window.history.pushState({ ...st, cartaFlow: id, cartaFlowTrip: tripsStore.getActiveId(), cartaFlowDepth: depth() + 1 }, '', window.location.href);
    } catch { /* sandboxed: the screen still changes */ }
  };
  /** The step before `id` on the way back: the questions asked, Tell when the run opened on it, then the sheets. */
  const stepBefore = (id, s = settings) => {
    if (id === 'kind') return null;
    if (id === 'now') return 'kind';
    const l = ['tell', ...askedSetup(s), 'create'];
    let k = prevScreen(l, id);
    while (k && (k === 'tell' ? !(tellRun || (s.note || '').trim() || s.kind === 'now') : !askOpen(s, k))) k = prevScreen(l, k);
    if (k) return k;
    if (s.kind === 'now' && kindAsked) return 'now';
    return kindAsked ? 'kind' : null;
  };
  /** A step: one history entry, so Back returns here. */
  const go = (id) => {
    if (id === screenRef.current) return;
    if (id === 'home') { leave(); return; }
    pushStep(id);
    setScreen(id);
  };
  /** Open the run on `id` with the steps before it under it, so Back walks them in order (resume, lane L's way back). */
  const enterAt = (id) => {
    const chain = [];
    for (let k = id; k && chain.length < 16; k = stepBefore(k)) chain.unshift(k);
    chain.forEach(pushStep);
    setScreen(id);
  };
  /** Down to Plan home over every step of the run (the cross, a sheet's close). */
  const leave = () => {
    const d = histState().cartaFlow ? depth() : 0;
    if (d > 0) { try { window.history.go(-d); return; } catch { /* sandboxed */ } }
    setScreen('home');
  };
  // The phone's back gesture and the browser's Back land here.
  useEffect(() => {
    const onPop = (e) => {
      const st = e.state || {};
      const id = tripsStore.getActiveId();
      const cur = screenRef.current;
      if (st.cartaFlow && (st.cartaFlowTrip === id || SHEETS.includes(st.cartaFlow))) {
        setScreen(st.cartaFlow);
        return;
      }
      // Below the run: Plan home. A question left this way is a paused run.
      if (isQuestionScreen(cur)) {
        setPausedAt(cur);
        rememberPlace('opening', id, { screen: cur, kindAsked, tellRun, paused: true });
      }
      setScreen('home');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [kindAsked, tellRun]);
  // Lane L's way back (flowBack `back`): the steps before the kept question go under it.
  // Once only: React runs a mount effect twice in development, and a second
  // run would push the steps again (Back would then stand still).
  const entered = useRef(false);
  useEffect(() => {
    if (entered.current || !kept?.enter || !kept.screen) return;
    entered.current = true;
    if (histState().cartaFlow === kept.screen) return;
    setScreen('home');
    enterAt(kept.screen);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on arrival

  /** The cross: out to Plan home, every answer kept, the place paused. */
  const closeOut = () => { setPausedAt(screen); setToast(true); leave(); };
  /** "Continue": back to the question the cross left, or the first one still open. */
  const resume = () => {
    const at = pausedAt;
    setPausedAt(null);
    setToast(false);
    if (!at) return;
    enterAt([...list, ...SHEETS].includes(at) ? at : firstAsked(settings) || 'create');
  };
  const resumeRef = useRef(resume);
  resumeRef.current = resume;
  useEffect(() => {
    if (takeResume()) resumeRef.current();
    return onResumeAsked(() => { takeResume(); resumeRef.current(); });
  }, []);
  // While a question shows, a Studio pick is for this trip (not for a trip under way).
  const onQuestion = Boolean(QUESTIONS[screen]);
  useTripStyleDoor(onQuestion && settings.kind !== 'now', settings, save);
  // "Fine-tune first" runs the body's own commit; this says which button did.
  const viaQuiet = useRef(false);
  /** The trip made with its defaults (no name, cover or buddies yet; the
   *  trip settings hold them). `mode` 'ask' opens the planner on the
   *  questions still open, 'trips' (Show the trips now) on the priced trips. */
  // G12 browser pass: the mode a quickStop interrupted, or null.
  const stopResume = useRef(null);
  const quickCreate = (s, mode = 'ask') => {
    // G12 judge round 3: Show the trips now stands on screens before Who and
    // Ages, so it must not price a trip with children of no age or with no
    // origin at all (decision §1.3): it goes to that question instead.
    const stop = quickStop(s, { origin: app?.origin || app?.fromPlace || app?.model?.fromPlace || null, airports: app?.airports || [] });
    // The stop's answer then returns here (nextAfterAnswer), not to the
    // questions after the stop's place, which were already walked.
    if (stop) { stopResume.current = mode; go(stop); return; }
    stopResume.current = null;
    if (!nothingBooked(s) && landBooked(s)) return;
    save(normalizeSettings({ ...s, trip: { ...s.trip, name: (s.trip.name || '').trim(), created: s.trip.created || Date.now() } }));
    markQuickStart(mode);
    // Round 2 (bug 8): the question the trips came from stays, so their Back returns to it.
    markHandOff(tripsStore.getActiveId(), screenRef.current, { tellRun, kindAsked });
    if (!isQuestionScreen(screenRef.current)) rememberPlace('opening', tripsStore.getActiveId(), null);
    if (onCreated) onCreated();
  };
  /** G12 B2 (lane L4, S7): a trip with bookings Viantra can place lands on
   *  the trip page they make (doors.js bookedTrip), the booked flight and
   *  stays the traveller's own, the rest priced; false when they place nothing. */
  const landBooked = (s) => {
    if (!onLandTrip) return false;
    const shared = bookedLanding(s, destinations || {}, { label: (s.trip.name || '').trim() });
    if (!shared) return false;
    save(normalizeSettings({ ...s, door: 'booked', trip: { ...s.trip, created: s.trip.created || Date.now() } }));
    rememberPlace('opening', tripsStore.getActiveId(), null);
    onLandTrip(shared);
    return true;
  };

  /* ---- The doors (one entrance, K1 Plan round 1; round 2 c04, bug 2) ---- */
  const tellNext = useRef(false);
  // K1 (control audit P19): "Surprise me" is the fast path, straight to the
  // priced trips; quickStop and the trip-kind sheet still guard it.
  const fastNext = useRef(false);
  // The door waiting on the trip-kind sheet: the new trip starts on its
  // choice, in the same tap as the priced trips (bug 2: started before the
  // sheet, the trip planner mounted on the new trip before the fast path's
  // mark was set, and the second Verras me landed on a bare "Mijn reis").
  const pendingDoor = useRef(null);
  /** The draft the door would leave: the open trip, still in planning, with answers and a step. */
  const waitingDraft = () => {
    const id = tripsStore.getActiveId();
    const entry = tripsStore.list().find((x) => x.id === id);
    if (!entry || entry.meta.status !== 'planning' || entry.meta.planId) return null;
    if (!(entry.meta.answers > 0 || entry.meta.created)) return null;
    const place = placeOf(id);
    // A made trip left on its priced list is not paused: only its cross pauses it.
    if (!place || (place.where === 'trip' && !place.paused)) return null;
    const d = draftOf(tripsStore.settingsOf(id), place);
    return d ? { ...d, id, meta: entry.meta, place } : null;
  };
  /** A new trip from a door's settings; `kind` 'now' for a trip under way. */
  const beginTrip = (d, kind = 'new') => {
    fastNext.current = d.fast;
    tellNext.current = d.tell;
    setTellRun(d.tell);
    tripsStore.startNew();
    // G-7 (E9): a style held for the last trip does not price this one.
    if (isOn('E9')) app?.travelStyles?.newTrip?.();
    const style = app?.travelStyles?.active || null;
    const base = seedToSettings(d.seed || {}, { style, explore: exploreAnswers(app?.model || null) });
    let s = d.text ? normalizeSettings({ ...base, note: d.text }) : base;
    if (kind === 'now') s = normalizeSettings({ ...s, kind: 'now' });
    save(s);
    setKind(kind);
    return s;
  };
  /**
   * The one entrance (K1 Plan round 1, owner note 73 b): every door that
   * plans a trip starts it here, on Plan home and from another tab alike.
   * The style answers what it holds, Explore prefills When and From, a
   * door's seed pins what it fixes (seedToSettings: style < Explore < seed);
   * then the flow asks only what is still open. What a door may carry
   * (tell, text, fast, seed, group, kindSheet): lib/plan/startDoor.js.
   * Round 2 (d04): with a draft waiting, "Je was bezig met een plan" first.
   */
  const startTrip = (door = {}, { fresh = false } = {}) => {
    // T1103 (G12, P-33): the choice between a new trip and the one under
    // way is asked only when a trip is under way today.
    const d = startDoor(door, { underWay: tripUnderWay(trips, todayISO()) });
    // A group door with nothing to seed (no id) does nothing, as Vrienden's event did.
    if (!d) return;
    if (!fresh) {
      const waiting = waitingDraft();
      if (waiting) { setResumeAsk({ door, draft: waiting }); return; }
    }
    setPausedAt(null);
    setToast(false);
    pendingDoor.current = d;
    setKindAsked(d.kindSheet);
    if (d.kindSheet) { go('kind'); return; }
    afterKind(beginTrip(d));
  };
  /** "Ga verder" on the sheet: the draft's own step, its answers in the ticket. */
  const continueDraft = (draft) => {
    setResumeAsk(null);
    setPausedAt(null);
    setToast(false);
    if (draft.place?.where === 'trip' || draft.next === 'trips') { onNavigate('trip'); return; }
    setTellRun(Boolean(draft.place?.tellRun));
    setKindAsked(false);
    enterAt(draft.next || firstAsked(draft.settings) || 'booked');
  };
  // G12 B2 (lane L3): a seed from another tab (App's openPlan, also
  // Vrienden's carta:plan-group event) enters through the same door, so a
  // place page's town is the trip's place from the first screen.
  useEffect(() => {
    if (openAt?.screen !== 'seed' || !openAt.seed) return;
    startTrip({ seed: openAt.seed, kindSheet: false });
  }, [openAt?.n]); // eslint-disable-line react-hooks/exhaustive-deps -- one start per door tap
  /** After the kind sheet: Tell with a typed line, a booked trip's page, else the first open question. */
  const afterKind = (s) => {
    if ((s.note || '').trim() || tellNext.current) { tellNext.current = false; fastNext.current = false; go('tell'); return; }
    if (fastNext.current) { fastNext.current = false; quickCreate(s, 'trips'); return; }
    // G12 B2: a seed with bookings Viantra can place lands on their trip page.
    if (!nothingBooked(s) && landBooked(s)) return;
    const first = firstAsked(s);
    if (first) go(first); else quickCreate(s);
  };
  const next = (id, s) => {
    const l = ['tell', ...askedSetup(s), 'create'];
    // Skip what the style, the words or the source page hold (the question
    // rule); a question answered on its own screen is the next stop again.
    const resumeMode = stopResume.current;
    const k = nextAfterAnswer(l, id, s, resumeMode);
    // A trip under way keeps its Create screen (it names a trip already
    // travelled); a new trip goes straight to its priced trips.
    if (k === 'create' && s.kind !== 'now') { quickCreate(s, resumeMode || 'ask'); return; }
    stopResume.current = null;
    go(k);
  };
  // Back is one step of the history (round 2): the step before, as the
  // phone's gesture goes. With no step of the run under it (a sandboxed
  // history), the step before in the walk.
  const back = () => {
    stopResume.current = null;
    if (histState().cartaFlow === screen && depth() > 1) { window.history.back(); return; }
    const k = stepBefore(screen);
    if (k) { try { window.history.replaceState({ ...histState(), cartaFlow: k, cartaFlowTrip: tripsStore.getActiveId() }, '', window.location.href); } catch { /* sandboxed */ } setScreen(k); return; }
    leave();
  };
  // a03 (lane S): the day page's "Reis toevoegen" adds the trip under way as it is.
  const nowAddRef = useRef(null);
  nowAddRef.current = () => {
    setKindAsked(false);
    beginTrip({ ...startDoor({}), fast: false, tell: true }, 'now');
    setTellRun(true);
    go('tell');
  };
  useEffect(() => {
    if (takeNowAdd()) nowAddRef.current();
    return onNowAdd(() => { takeNowAdd(); nowAddRef.current(); });
  }, []);
  /** A tap on the ticket: that step (Naar opens Tell, which then leads the run). */
  const jump = (id) => {
    if (id === 'tell') setTellRun(true);
    go(id);
  };

  // The opening is a page of its own on warm paper (T743): no map, no sheet.
  // K1 (checkpoint D1): "What do you want to plan?" and "On a trip now" are
  // sheets over it, not steps of their own.
  if (screen === 'home' || SHEETS.includes(screen)) {
    return (
      <div className="pf is-opening" ref={sheetRef}>
        <PlanHome
          titleTag={Title}
          trips={trips}
          // A new trip every time; the one open stays in the list. T856:
          // always, so an open draft too empty to be listed (answers with no
          // trip made yet) never hands its old answers to the new plan.
          onStart={(door) => startTrip(door || {})}
          onOpenTrip={(trip) => {
            if (trip.device) tripsStore.open(trip.id);
            if (trip.planId && onOpenPlan) { onOpenPlan(trip.planId); return; }
            // Round 2 (c04): a draft still in its questions opens on its step.
            if (trip.device && trip.status === 'planning') {
              const id = tripsStore.getActiveId();
              const place = placeOf(id);
              const d = place ? draftOf(tripsStore.settingsOf(id), place) : null;
              if (d && place.where === 'opening' && d.next !== 'trips') { continueDraft({ ...d, place }); return; }
            }
            onNavigate('trip');
          }}
          onDeleteTrip={(trip) => {
            // T989: a device trip leaves the device; one in the account leaves the account too.
            if (trip.device) tripsStore.remove(trip.id);
            if (trip.planId) removePlan(trip.planId);
          }}
          // K1: the cover-flow's open sliver lands on that kind; its arrow on all of them.
          onOpenTrips={(slug) => { setCartaStart(slug ? { style: slug, cc: null, n: Date.now() } : null); go('carta'); }}
          onOpenKept={() => { showKeptNext(); onNavigate('trips'); }}
          // K1 Plan round 1 (comp v5): the Voorbij empty state's "Een eerdere
          // reis toevoegen", always reachable, not only from the kind sheet.
          onAddPast={() => (onAddPast ? onAddPast() : onNavigate('trips'))}
          // Round 1b (lane S): Verras me's "Plan deze reis" opens the journey as Custom Trips does.
          onOpenJourney={(id) => (onOpenJourney ? onOpenJourney(id) : onNavigate('trips'))}
        />
        {/* After the cross: the answers are kept, and where to pick them up. */}
        {toast && pausedAt && (
          <div className="hs-toast pf-kept" role="status">
            <span className="pf-kept-text is-phone">{t('pf.kept')}</span>
            <span className="pf-kept-text is-wide">{t('pf.keptWide')}</span>
            <Button variant="quiet" size="sm" className="pf-kept-go" haptic="tick" onClick={resume}>{t('pf.continue')}</Button>
          </div>
        )}
        {resumeAsk && (
          <ResumeSheet
            draft={resumeAsk.draft}
            onContinue={() => continueDraft(resumeAsk.draft)}
            onNew={() => { const door = resumeAsk.door; setResumeAsk(null); startTrip(door, { fresh: true }); }}
            onClose={() => setResumeAsk(null)}
          />
        )}
        {screen === 'kind' && (
          // Round 1b (comp v6-7): one tap goes on, no Ga verder; the cross closes.
          <KindSheet
            onClose={() => leave()}
            now={tripOnNow(trips, todayISO())}
            onNow={() => { setKind('now'); go('now'); }}
            onNew={() => {
              setKind('new');
              afterKind(beginTrip(pendingDoor.current || startDoor({})));
            }}
            onPast={() => (onAddPast ? onAddPast() : onNavigate('trips'))}
          />
        )}
        {screen === 'now' && (
          <OnTripSheet
            onBack={() => back()}
            onClose={() => leave()}
            onPick={(v) => {
              // a03 (bug 10): a day of the trip under way opens that trip on
              // today; "today, here" opens the day page for where you are.
              // With no trip under way both open the day page, whose empty
              // state lane S draws; its own back returns here.
              if (v === 'day') {
                const under = tripUnderWayOf(trips, todayISO());
                if (under && onTripToday) { onTripToday(under); return; }
                if (under?.planId && onOpenPlan) { if (under.device) tripsStore.open(under.id); onOpenPlan(under.planId); return; }
                if (under?.device) { tripsStore.open(under.id); onNavigate('trip'); return; }
                onNavigate('day');
                return;
              }
              if (v === 'today') { onNavigate('day'); return; }
              // T675: adding a trip under way asks where you are and until when.
              beginTrip({ ...(pendingDoor.current || startDoor({})), fast: false, tell: true }, 'now');
              setTellRun(true);
              go('tell');
            }}
          />
        )}
      </div>
    );
  }

  // Viantra's own trips (T752): a full page of its own, like the opening.
  if (screen === 'carta') {
    return (
      <div className="pf is-carta" ref={sheetRef}>
        {pageBar}
        <CartaTrips
          key={cartaStart?.n || 'carta'}
          initialStyle={cartaStart?.style || null}
          initialCountry={cartaStart?.cc || null}
          titleTag={Title}

          onOpenJourney={(id) => (onOpenJourney ? onOpenJourney(id) : onNavigate('trips'))}
        />
      </div>
    );
  }

  let body;
  let rail = null;
  let side = null;
  {
    const q = QUESTIONS[screen];
    // T893: from 1024 px the setup questions stand beside their step list.
    const whenWords = whenText(t, settings.when, months, bcp47);
    const steps = list.filter((id) => id !== 'create');
    const tell = screen === 'tell' || tellRun || Boolean((settings.note || '').trim());
    // K1 (checkpoint D1): two groups: the basics, then the fine-tune
    // questions (the rest of the setup and the guide questions the trip will
    // ask). A trip under way has one list and no fork.
    const now = settings.kind === 'now';
    const railItem = (id, i) => {
      const done = settings.answered.includes(id);
      return {
        id,
        n: i + 1,
        label: t(`pf.step.${id}`),
        answer: done ? stepAnswer(t, id, settings, { when: whenWords, locale: lang }) : '',
        done,
        now: id === screen,
        // Only a setup step is a way back here; the guide questions open in the trip.
        onClick: done && id !== screen && steps.includes(id) ? () => go(id) : null,
      };
    };
    const basicIds = now ? steps : basicsOf(settings, { tell });
    const fineIds = now ? [] : fineOf(settings);
    rail = (
      <FlowRail
        label={t('pf.groups')}
        groups={[
          { key: 'basics', label: now ? '' : t('pf.group.basics'), items: basicIds.map(railItem) },
          ...(fineIds.length ? [{ key: 'fine', label: t('pf.group.fine'), items: fineIds.map(railItem) }] : []),
        ]}
      />
    );
    // Your trip so far beside the question from 1024 px (as on the guide
    // questions): every step's answer, each done one a way back to it.
    side = (
      <FlowSide
        rows={steps.map((id) => {
          const done = settings.answered.includes(id);
          return {
            id,
            label: t(`pf.step.${id}`),
            answer: done ? stepAnswer(t, id, settings, { when: whenWords, locale: lang }) : '',
            now: id === screen,
            onClick: done && id !== screen ? () => go(id) : null,
          };
        })}
        fit={fit}
        onSettings={() => setSettingsOpen(true)}
      />
    );
    const head = (
      <SheetHead
        onBack={back}
        backLabel={t('pf.backOne')}
        onClose={closeOut}
        closeLabel={t('pf.exit')}
        onSettings={() => setSettingsOpen(true)}
        settingsRef={gearRef}
      />
    );
    // c02: the ticket at the top of every question of a new trip; on Tell it
    // fills as the words are read (TellLiveContext).
    const ticket = !now ? (
      <QuestionTicket settings={screen === 'tell' && tellLive ? tellLive : settings} screen={screen} onGo={jump} save={save} />
    ) : null;
    if (screen === 'create') {
      // "On a trip: create" (checkpoint D1): the last question step, in the
      // same dress; no style (a trip under way has none), the loud pill "Create trip".
      body = (
        <div className="pf-step pf-q pf-create r2q" ref={stepRef} data-step="create">
          {head}
          <StepTitle text={t('pf.create.ask')} />
          <StepNextContext.Provider value={{ main: 'create', label: t('pf.create.go'), quiet: null }}>
            <CreateScreen
              settings={settings}
              save={save}
              onEditWhen={() => go('when')}
              onDone={() => { rememberPlace('opening', tripsStore.getActiveId(), null); if (onCreated) onCreated(); }}
            />
          </StepNextContext.Provider>
        </div>
      );
    } else {
    const foot = footOf(settings, screen, { tell, resume: stopResume.current });
    const footCtx = {
      main: foot.main,
      label: foot.main === 'show' ? t('pf.go.show')
        : foot.nextId === 'nowUntil' ? t('pf.go.nextNowUntil')
        // The picture's words for the one step whose name is a label, not a question ("Away until").
        : foot.nextId ? t('pf.go.next', { name: t(`pf.step.${foot.nextId}`) })
          // A trip under way: the last question leads to Create (checkpoint D1's "Next: Create trip").
          : foot.main === 'create' ? t('pf.go.next', { name: t('pf.create.go') }) : t('pf.continue'),
      flightsLabel: t('pf.go.flights'),
      quiet: foot.quiet === 'fine'
        // Fine-tune first: store this answer, then walk on (today's next()).
        ? { label: t('pf.go.fine'), withAnswer: true, onClick: (run) => { viaQuiet.current = true; try { run(); } finally { viaQuiet.current = false; } } }
        // The quiet way past the rest (G12 §12): what was not answered keeps
        // its default and shows dashed in the assumption bar.
        : foot.quiet === 'show' ? { label: t('pf.go.show'), withAnswer: false, onClick: () => quickCreate(settings, 'trips') }
          : null,
    };
    const showAfter = foot.main === 'show' && foot.group === 'basics' && !stopResume.current;
    body = (
      <div className="pf-step pf-q r2q" ref={stepRef} data-step={screen} data-group={foot.group || ''}>
        {head}
        {ticket}
        <StepTitle text={q ? t(screen === 'tell' && !now ? 'pf.r2.tellTitle' : q.titleKey) : ''} />
        {!now && <StyleHeld settings={settings} save={save} />}
        <TellLiveContext.Provider value={screen === 'tell' ? setTellLive : null}>
          <StepNextContext.Provider value={footCtx}>
            <QuestionBody
              id={screen}
              settings={settings}
              store={save}
              commit={(s) => {
                save(s);
                // The last basic's main button shows the trips; its quiet one walks on.
                if (showAfter && !viaQuiet.current) quickCreate(s, 'trips');
                else next(screen, s);
              }}
            />
          </StepNextContext.Provider>
        </TellLiveContext.Provider>
      </div>
    );
    }
  }

  return (
    <div className="pf is-r2" ref={sheetRef}>
      <PlanStage rail={rail} side={side} sheetLabel={t('pf.sheet')}>
        {body}
      </PlanStage>
      {settingsOpen && (
        <TripSettingsSheet anchorRef={gearRef} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}

/** The trip under way today as a door can open it ({ id, device, planId }), or null. */
function tripUnderWayOf(trips, today) {
  return (trips || []).find((x) => x && x.start && x.end && x.start <= today && x.end >= today) || null;
}

const NO_TRIPS = [];

/**
 * The Plan home's trips (T809), ready to draw: the device's list, latest
 * first, then the account's trips that no device trip already carries.
 * Re-read whenever the list changes (open, new, delete).
 */
function useHomeTrips(destinations, home = true) {
  const { t } = useI18n();
  const { user } = useAuth() || {};
  const tick = useSyncExternalStore(tripsStore.subscribe, tripsStore.getActiveId);
  const [bump, setBump] = useState(0);
  useEffect(() => tripsStore.subscribe(() => setBump((n) => n + 1)), []);
  const [plans, setPlans] = useState(NO_TRIPS);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!user?.id) { setPlans(NO_TRIPS); return undefined; }
    let live = true;
    import('../../auth/tripPlanStorage.js')
      .then((m) => m.fetchTripPlans(user.id))
      .then((rows) => { if (live) setPlans(rows || NO_TRIPS); })
      .catch(() => { if (live) setPlans(NO_TRIPS); });
    return () => { live = false; };
  }, [user?.id, reload]);

  // T989: an account trip goes from the list at once; if the delete fails
  // (a trip someone else owns, no network) the list is read again.
  const removePlan = useCallback((planId) => {
    setPlans((rows) => rows.filter((r) => r?.id !== planId));
    import('../../auth/tripPlanStorage.js')
      .then((m) => m.deleteTripPlan(planId))
      .catch(() => setReload((n) => n + 1));
  }, []);

  const list = useMemo(() => {
    const dest = destinations || {};
    const photo = (ids) => {
      for (const id of ids) { const u = dest[id]?.image?.url; if (u) return u; }
      return '';
    };
    // The first two towns name a trip that has no name of its own; their ids
    // go along, so the home says them in the reader's language (note 86).
    const townIds = (ids) => {
      const seen = new Set();
      return ids.filter((id) => { const c = dest[id]?.city; return c && !seen.has(c) && seen.add(c); }).slice(0, 2);
    };
    const towns = (ids) => townIds(ids).map((id) => destCityLabel(dest[id])).join(', ');
    // A stored name that is only the town it goes to counts as no name of its own.
    const nameIds = (name, ids) => {
      const own = cityLabel((name || '').trim());
      const two = townIds(ids);
      return !named(own, ids) || own === towns(ids) ? two : two.filter((id) => destCityLabel(dest[id]) === own);
    };
    // G12 L12: a trip's countries, so the door's plan again knows where the traveller has been.
    const isoOf = (ids) => [...new Set(ids.map((id) => String(dest[id]?.iso2 || '').toUpperCase()).filter(Boolean))];
    // T890: a name that is only the country a finder trip landed with
    // ("Italy" for a week in Rome) reads as its places, as on the trip page.
    const named = (name, ids) => {
      const own = (name || '').trim();
      return own && !ids.some((id) => (dest[id]?.country || '').trim().toLowerCase() === own.toLowerCase()) ? own : '';
    };
    // T904: a trip with no places reads as a new trip of its length, never
    // "Your trip" four times over.
    const untitled = (nights) => (nights > 0 ? t('pf.home.newTripNights', { n: nights }) : t('pf.home.newTripName'));
    const device = tripsStore.list().map((x) => ({
      id: x.id,
      device: true,
      active: x.active,
      planId: x.meta.planId,
      name: named(x.meta.name, x.meta.stops) || towns(x.meta.stops) || untitled(x.meta.nights),
      nameIds: nameIds(x.meta.name, x.meta.stops),
      updatedAt: x.updatedAt || 0,
      cover: x.meta.cover || photo(x.meta.stops),
      start: x.meta.start,
      end: x.meta.end,
      months: x.meta.months,
      nights: x.meta.nights,
      stopCount: x.meta.stops.length,
      iso2s: isoOf(x.meta.stops),
      status: x.meta.status,
      account: Boolean(x.meta.planId),
    }));
    const carried = new Set(device.map((x) => x.planId).filter(Boolean));
    const account = plans.filter((p) => p?.id && !carried.has(p.id)).map((p) => {
      const ids = p.destination_ids || [];
      const nights = p.start_date && p.end_date
        ? Math.round((Date.parse(p.end_date) - Date.parse(p.start_date)) / 86400000) : null;
      return {
        id: `plan-${p.id}`,
        planId: p.id,
        name: named(p.label, ids) || towns(ids) || (p.cities || []).slice(0, 2).join(', ') || untitled(nights),
        nameIds: nameIds(p.label, ids),
        updatedAt: Date.parse(p.updated_at || p.created_at || '') || 0,
        cover: photo(ids),
        start: p.start_date || '',
        end: p.end_date || '',
        months: [],
        nights: nights > 0 ? nights : null,
        stopCount: ids.length,
        iso2s: isoOf(ids),
        status: ids.length ? 'planned' : 'planning',
        account: true,
      };
    });
    return [...device, ...account];
  }, [destinations, plans, tick, bump, t, home]); // eslint-disable-line react-hooks/exhaustive-deps -- tick, bump and home re-read the device list
  const { lang } = useI18n();
  const names = usePlaceNames(list.flatMap((x) => x.nameIds), destinations, lang);
  const said = useMemo(() => list.map((x) => (x.nameIds.some((id) => names[id])
    ? { ...x, name: x.nameIds.map((id) => names[id] || destCityLabel(destinations?.[id])).join(', ') } : x)), [list, names, destinations]);
  return [said, removePlan];
}

/** One large choice of the kind sheets (comp v6-7): its sign, its words, the arrow. */
function KindChoice({ icon, word, sub = '', main = false, onClick }) {
  return (
    <li>
      <Pressable className={`pkd-opt${main ? ' is-main' : ''}`} haptic="tick" onClick={onClick}>
        <span className="pkd-sign" aria-hidden="true">{icon}</span>
        <span className="pkd-txt">
          <span className="pkd-word">{word}</span>
          {sub && <span className="pkd-sub">{sub}</span>}
        </span>
        <HouseIcon.arrow size={22} className="pkd-go" />
      </Pressable>
    </li>
  );
}

/**
 * I'm on a trip now (T659): plan a day of a trip already in Viantra, add the
 * trip as it stands (what is booked, where you are, until when) so it stays
 * up to date even if Viantra was not used before leaving, or plan today right
 * where you are. The first and last open the day planner, whose start offers
 * the saved trips and "Use my location"; the middle runs the setup questions.
 * Round 1b (comp v6-7): the same three large choices as the kind sheet, one
 * tap goes on; Terug goes back to the kind sheet.
 */
function OnTripSheet({ onBack, onClose, onPick }) {
  const { t } = useI18n();
  return (
    <SheetShell title={t('pf.now.title')} onClose={onClose} width={440} className="pf-settings pkd is-now">
      <Button variant="quiet" size="sm" className="pkd-back" iconStart={<HouseIcon.back size={16} />} onClick={onBack}>
        {t('pf.back')}
      </Button>
      <ul className="pkd-list">
        <KindChoice main icon={<HouseIcon.nowDay size={26} />} word={t('pf.now.day')} onClick={() => onPick('day')} />
        <KindChoice icon={<HouseIcon.nowAdd size={26} />} word={t('pf.now.add')} onClick={() => onPick('add')} />
        <KindChoice icon={<HouseIcon.nowHere size={26} />} word={t('pf.now.today')} onClick={() => onPick('today')} />
      </ul>
    </SheetShell>
  );
}

/**
 * "What do you want to plan?", the Polarsteps trip-kind sheet, over Plan
 * home. Round 1b (owner note 77 h, comp v6-7): three large choices on sand,
 * one tap goes on: a new trip (terracotta), the trip under way (its name and
 * day, from the trips list: tripOnNow), an earlier trip. The cross closes.
 *
 *   now   { name, day, days } of the trip under way, or null
 */
function KindSheet({ now = null, onNew, onNow, onClose, onPast }) {
  const { t } = useI18n();
  const nowLine = now ? (now.name ? t('pf.kind.nowDay', { name: now.name, day: now.day, days: now.days }) : t('pf.kind.nowDayOnly', { day: now.day, days: now.days })) : '';
  return (
    <SheetShell title={t('pf.kind.title')} onClose={onClose} width={440} className="pf-settings pkd">
      <ul className="pkd-list">
        <KindChoice main icon={<HouseIcon.plus size={26} />} word={t('pf.kind.new')} onClick={onNew} />
        <KindChoice icon={<HouseIcon.ticket size={26} />} word={t('pf.kind.now')} sub={nowLine} onClick={onNow} />
        <KindChoice icon={<HouseIcon.retry size={24} />} word={t('pf.kind.past')} onClick={onPast} />
      </ul>
    </SheetShell>
  );
}

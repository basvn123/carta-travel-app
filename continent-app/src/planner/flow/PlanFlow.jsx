import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import '../../styles/planners.css';
import { useI18n } from '../../i18n/index.jsx';
import { Button } from '../../components/ui/index.js';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { StyleTab } from '../../components/StyleTab.jsx';
import { PlanStage, SheetHead, StepTitle } from './PlanStage.jsx';
import { StepNextContext } from './stepNext.js';
import { FlowSide, usePersonaFit } from './FlowSide.jsx';
import { personaOf } from '../../lib/recommend/persona.js';
import { usePickTick, useFocusClearOfBar, useStepIn } from './paintGuard.js';
import { QUESTIONS } from './questions.js';
import { askedSetup, askOpen, basicsOf, createCount, fineOf, firstAsked, footOf, nextAfterAnswer, tripUnderWay, prevScreen, quickStop, stepCount } from './flowGraph.js';
import { normalizeSettings, nothingBooked } from './tripSettings.js';
import { exploreAnswers, seedToSettings } from '../../lib/plan/seed.js';
import { startDoor } from '../../lib/plan/startDoor.js';
import { bookedLanding } from '../../lib/plan/doors.js';
import { useSettings } from '../../components/SettingsLine.jsx';
import { markQuickStart } from './quickStart.js';
import { onResumeAsked, recallPlace, rememberPlace, takeResume } from './flowMemory.js';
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
import { showKeptNext } from '../../lib/recommend/keptStore.js';
import { CartaTrips } from './CartaTrips.jsx';
import { PageBar } from '../../browse/PageBar.jsx';
import { tripsStore } from '../tripsStore.js';
import { useAuth } from '../../auth/AuthContext.jsx';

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
 *
 * T809: the opening lists every trip on this device (tripsStore) and, signed
 * in, the account's trips; Start planning always starts a new one.
 */
export function PlanFlow({
  onNavigate, onCreated, onAddPast = null, onOpenJourney = null, onOpenPlan = null, destinations = null, pageOver = false,
  openAt = null, onInnerChange = null, onLandTrip = null,
}) {
  const { t, lang } = useI18n();
  const months = useMonths();
  const bcp47 = useBcp47();
  const [trips, removePlan] = useHomeTrips(destinations);
  const [settings, save] = useTripSettings();
  const app = useSettings();
  // Your trip so far counts the places that fit, once the answers weigh any (as on the guide questions).
  const fit = usePersonaFit(personaOf(settings.guide));
  // T1123 (G4): a reload in the middle of the setup comes back to the same
  // question (the answers were never lost, only the screen), not to the
  // opening, whose Start planning would begin another trip.
  const [kept] = useState(() => (settings.trip.created ? null
    : recallPlace('opening', tripsStore.getActiveId(), ['tell', ...askedSetup(settings), 'create', 'kind', 'now'])));
  // K1 (reel tabs v2, checkpoint D1): the cross on a question leaves for
  // Plan home with the place kept as paused; a reload then lands on Plan
  // home too, and the + ("Continue") or the toast picks the run up again.
  const [screen, setScreen] = useState(kept?.paused ? 'home' : kept?.screen || 'home');
  const [pausedAt, setPausedAt] = useState(kept?.paused ? kept.screen : null);
  const [toast, setToast] = useState(false);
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
  // so Tell stays its first step in the count and on the way back even when
  // nothing was typed there.
  const [tellRun, setTellRun] = useState(Boolean(kept?.tellRun));
  useEffect(() => {
    const keep = screen !== 'home' && screen !== 'carta';
    rememberPlace('opening', tripsStore.getActiveId(), keep ? { screen, kindAsked, tellRun } : pausedAt ? { screen: pausedAt, kindAsked, tellRun, paused: true } : null);
  }, [screen, kindAsked, tellRun, pausedAt]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const gearRef = useRef(null);
  const sheetRef = useRef(null);
  const Title = pageOver ? 'div' : 'h1';

  // T1037 (owner): Viantra's own trips are an inner page with the page bar.
  // K1 (checkpoint D1): a question has no page bar; its cross is the way
  // back to Plan, so the app's own head stays (it shows from 1024 px).
  useEffect(() => { onInnerChange?.(screen === 'carta'); }, [screen, onInnerChange]);
  useEffect(() => () => onInnerChange?.(false), [onInnerChange]);
  const pageBar = (
    <PageBar t={t} className="pf-bar" backLabel={t('dayws.crumbPlan')} onBack={() => setScreen('home')}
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
    if (screen === 'home' || screen === 'kind' || screen === 'now') return;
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
  const go = (id) => setScreen(id);
  /** The cross: out to Plan home, every answer kept, the place paused. */
  const closeOut = () => { setPausedAt(screen); setToast(true); go('home'); };
  /** "Continue": back to the question the cross left, or the first one still open. */
  const resume = () => {
    const at = pausedAt;
    setPausedAt(null);
    setToast(false);
    if (!at) return;
    go([...list, 'kind', 'now'].includes(at) ? at : firstAsked(settings) || 'create');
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
    rememberPlace('opening', tripsStore.getActiveId(), null);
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
  /**
   * The one entrance (K1 Plan round 1, owner note 73 b): every door that
   * plans a trip starts it here, on Plan home and from another tab alike.
   * The style answers what it holds, Explore prefills When and From, a
   * door's seed pins what it fixes (seedToSettings: style < Explore < seed);
   * then the flow asks only what is still open. What a door may carry
   * (tell, text, fast, seed, group, kindSheet): lib/plan/startDoor.js.
   */
  const tellNext = useRef(false);
  // K1 (control audit P19): "Surprise me" is the fast path, straight to the
  // priced trips; quickStop and the trip-kind sheet still guard it.
  const fastNext = useRef(false);
  const startTrip = (door = {}) => {
    // T1103 (G12, P-33): the choice between a new trip and the one under
    // way is asked only when a trip is under way today.
    const d = startDoor(door, { underWay: tripUnderWay(trips, todayISO()) });
    // A group door with nothing to seed (no id) does nothing, as Vrienden's event did.
    if (!d) return;
    fastNext.current = d.fast;
    // Another trip drops a paused run (its answers stay in that trip's draft).
    setPausedAt(null);
    setToast(false);
    // Naar and the booked chip open Tell (its typed sentence and upload) even with no line.
    tellNext.current = d.tell;
    setTellRun(d.tell);
    tripsStore.startNew();
    const style = app?.travelStyles?.active || null;
    const base = seedToSettings(d.seed || {}, { style, explore: exploreAnswers(app?.model || null) });
    const s = d.text ? normalizeSettings({ ...base, note: d.text }) : base;
    save(s);
    setKind('new');
    const ask = d.kindSheet;
    setKindAsked(ask);
    if (ask) { go('kind'); return; }
    afterKind(s);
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
    const resume = stopResume.current;
    const k = nextAfterAnswer(l, id, s, resume);
    // A trip under way keeps its Create screen (it names a trip already
    // travelled); a new trip goes straight to its priced trips.
    if (k === 'create' && s.kind !== 'now') { quickCreate(s, resume || 'ask'); return; }
    stopResume.current = null;
    go(k);
  };
  // Back passes over what was never asked (held by the style, the words or
  // the source page), and over Tell when the run did not open on it.
  const back = () => {
    stopResume.current = null;
    let k = prevScreen(list, screen);
    while (k && (k === 'tell' ? !(tellRun || (settings.note || '').trim()) : !askOpen(settings, k))) k = prevScreen(list, k);
    go(k || (kindAsked ? 'kind' : 'home'));
  };

  // The opening is a page of its own on warm paper (T743): no map, no sheet.
  // K1 (checkpoint D1): "What do you want to plan?" and "On a trip now" are
  // sheets over it, not steps of their own.
  if (screen === 'home' || screen === 'kind' || screen === 'now') {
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
        {screen === 'kind' && (
          // Round 1b (comp v6-7): one tap goes on, no Ga verder; the cross closes.
          <KindSheet
            onClose={() => go('home')}
            now={tripOnNow(trips, todayISO())}
            onNow={() => { setKind('now'); go('now'); }}
            onNew={() => {
              setKind('new');
              const s = settings.kind !== 'new' ? normalizeSettings({ ...settings, kind: 'new' }) : settings;
              if (s !== settings) save(s);
              afterKind(s);
            }}
            onPast={() => (onAddPast ? onAddPast() : onNavigate('trips'))}
          />
        )}
        {screen === 'now' && (
          <OnTripSheet
            onBack={() => go('kind')}
            onClose={() => go('home')}
            onPick={(v) => {
              if (v !== 'add') { onNavigate('day'); return; }
              // T675: adding a trip under way asks where you are and until when.
              if (settings.kind !== 'now') save({ ...settings, kind: 'now' });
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
    // K1 (checkpoint D1): two groups, as the count reads: the basics, then
    // the fine-tune questions (the rest of the setup and the guide questions
    // the trip will ask). A trip under way has one list and no fork.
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
    // K1 (checkpoint D1): the count and the foot come from one place
    // (flowGraph stepCount, footOf), shared with the guide questions.
    if (screen === 'create') {
      // "On a trip: create" (checkpoint D1): the last question step, in the
      // same dress, counted as the last of its run ("On a trip, 7 of 7"); no
      // Style tab (a trip under way has none), the loud pill "Create trip".
      const at = createCount(settings, { tell });
      body = (
        <div className="pf-step pf-q pf-create" ref={stepRef} data-step="create" data-group={at?.group || ''}>
          <SheetHead
            onBack={back}
            backLabel={t('pf.backOne')}
            onClose={closeOut}
            closeLabel={t('pf.exit')}
            dashes={at ? { x: at.x, n: at.n } : null}
            count={at ? t(`pf.count.${at.group}`, { x: at.x, n: at.n }) : ''}
            onSettings={() => setSettingsOpen(true)}
            settingsRef={gearRef}
          />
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
    const at = stepCount(settings, screen, { tell });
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
      <div className="pf-step pf-q" ref={stepRef} data-step={screen} data-group={at?.group || ''}>
        <SheetHead
          onBack={back}
          backLabel={t('pf.backOne')}
          onClose={closeOut}
          closeLabel={t('pf.exit')}
          dashes={at ? { x: at.x, n: at.n } : null}
          count={at ? t(`pf.count.${at.group}`, { x: at.x, n: at.n }) : ''}
          onSettings={() => setSettingsOpen(true)}
          settingsRef={gearRef}
        />
        {/* The trip's style: the tab opens the Studio, where a pick is for this trip.
            K1 Plan round 1 (comp v5): on Tell the ticket's Stijl row is that door,
            and the ticket is the step's picture, so its title is for a screen reader. */}
        {settings.kind !== 'now' && screen !== 'tell' && <StyleTab styleId={settings.style || ''} />}
        <StepTitle text={q ? t(q.titleKey) : ''} className={screen === 'tell' && settings.kind !== 'now' ? 'sr-only' : ''} />
        {settings.kind !== 'now' && <StyleHeld settings={settings} save={save} />}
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
      </div>
    );
    }
  }

  return (
    <div className="pf" ref={sheetRef}>
      <PlanStage rail={rail} side={side} sheetLabel={t('pf.sheet')}>
        {body}
      </PlanStage>
      {settingsOpen && (
        <TripSettingsSheet anchorRef={gearRef} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}

const NO_TRIPS = [];

/**
 * The Plan home's trips (T809), ready to draw: the device's list, latest
 * first, then the account's trips that no device trip already carries.
 * Re-read whenever the list changes (open, new, delete).
 */
function useHomeTrips(destinations) {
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
    const towns = (ids) => [...new Set(ids.map((id) => dest[id]?.city).filter(Boolean))].slice(0, 2).join(', ');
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
  }, [destinations, plans, tick, bump, t]); // eslint-disable-line react-hooks/exhaustive-deps -- tick and bump re-read the device list
  return [list, removePlan];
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

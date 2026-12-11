import { TripSummary } from '../TripSummary.jsx';
import { BudgetCard } from './BudgetCard.jsx';
import { fromDraft } from '../flow/tripSettings.js';
import { plannerStore } from '../plannerStore.js';
import { PARTIAL_DOORS } from '../../lib/plan/doors.js';
import { scrollBehavior } from '../../lib/motion.js';
import { askAddCity } from './addCity.js';
import { staysFromImports } from '../flow/importStays.js';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { changeText } from './undoText.js';
import { TRIP_DRAFT_PLAN_ID } from '../dayPlanStore.js';

// Redo: the undo hand turned round.
const RedoGlyph = (p) => <span className="tpg-flip"><HouseIcon.undoSolid {...p} /></span>;
import { openJawPatch } from '../../lib/plan/openJaw.js';
import { cityLabel } from '../../lib/placeName.js';

export function TripPageSummary({
  carDelta, carTip, cardMap, data, fullMap, handleSave, handleStartOver, headCount, hist,
  onPlanDay, onPlanHome, renameTrip, renderItinerary, saveChip, saveStatus, saveTripSet, saved,
  setAskDays, setChipOpen, setFlightSheet, setSettingsOpen, setShareOpen, setToast,
  setTravelPaid, setTripTab, settingsGearRef, t, tp, trace, tripName, tripOrigin, tripSet,
  tripTab, assume = null, guesses = [], onCheck = null, toast = null, cityOf = null, inTrips = false,
  costAsk = null, onCostAskTaken = null,
}) {
  // More's Undo row says what it will undo while the change is fresh.
  const undoWhat = toast?.change && cityOf ? changeText(t, toast.change, cityOf) : '';
  return (
    <TripSummary
      inTrips={inTrips}
      costAsk={costAsk}
      onCostAskTaken={onCostAskTaken}
      assume={assume}
      guesses={guesses}
      onCheck={onCheck}
      onRename={renameTrip}
      onChip={(kind, ref) => {
        // The chip rises near the top first, so the editor hung from it
        // has the screen under it (T836).
        const el = ref?.current;
        if (el && el.getBoundingClientRect().top > window.innerHeight * 0.4) el.scrollIntoView({ block: 'start' });
        setChipOpen({ kind, ref });
      }}
      // T1003: the cost card's Flights row opens the same flight sheet as the Itinerary.
      onChangeFlight={tp.planned && tp.priced?.cartaFlight ? setFlightSheet : null}
      trace={trace}
      budgetCard={(
        <BudgetCard
          priced={tp.priced}
          party={headCount}
          nights={tp.plannedNights}
          budget={tripSet.guide?.budget}
          compact
          onSave={(b) => {
            const cur = fromDraft(plannerStore.getState());
            saveTripSet({ ...cur, guide: { ...cur.guide, budget: b } });
          }}
        />
      )}
      // T863: a trip from Find my flight first or I've booked part of it
      // offers the rest: the Itinerary's Add a stop, opened.
      onPlanRest={PARTIAL_DOORS.includes(tripSet.door) ? () => {
        setTripTab('itinerary');
        // K1 trip overview 5b: the route opens its add block on the ask (addCity.js).
        window.requestAnimationFrame(() => window.requestAnimationFrame(askAddCity));
      } : null}
      // K1 trip overview 5b (comp v4): a day pill opens that day in the day
      // planner (in the Reizen layer when the page is); the way-home pill
      // opens the last night's day.
      onOpenDay={onPlanDay && tp.planned ? (n) => {
        const nights = tp.stopDetails.map((s) => Math.max(0, Math.round(Number(s?.nights) || 0)));
        const total = nights.reduce((a, b) => a + b, 0);
        let left = Math.min(Math.max(1, n), total);
        for (let si = 0; si < nights.length; si++) {
          if (left <= nights[si]) { onPlanDay({ planId: tp.planId, stopIndex: si, dayIndex: left - 1 }); return; }
          left -= nights[si];
        }
      } : null}
      // T866: what the traveller booked is marked as booked on the route.
      booked={{
        flights: Boolean(tp.ownFlight?.booked),
        stays: tripSet.booked?.stays ? staysFromImports(tripSet.imports, data?.destinations || {}, tripSet.when).map((r) => r.id) : [],
      }}
      // T873: Ready to book writes the same fields as the Itinerary.
      book={{ onTravelPaid: setTravelPaid, onOwnStay: tp.setOwnStay, onOwnLeg: (i, mode, n) => tp.setOwnLeg(i, mode, n) }}
      carTip={carTip}
      // T887: the car the advice names, added with what it does to the total.
      onCar={carTip && carTip.verdict !== 'no' ? () => tp.setTransportPref('car') : null}
      carDelta={carDelta}
      // T888: Change your trip prices a move of the dates and saves it
      // the way the dates chip does, so Undo takes it back.
      quoteDelta={tp.quoteDelta}
      // G12 L11: fly home from the last stop; a pick sets the planner's return airport (undo keeps it).
      openJaw={tp.openJaw && tp.setReturnAnchorId ? {
        ...tp.openJaw,
        names: {
          in: cityLabel(data?.destinations?.[tp.openJaw.choice.firstId]?.city || ''),
          out: cityLabel(data?.destinations?.[tp.openJaw.choice.lastId]?.city || ''),
        },
        onPick: (which) => tp.setReturnAnchorId(openJawPatch(tp.openJaw.choice, which).returnAnchorId),
      } : null}
      onDates={(start, end) => saveChip('dates', { start, end })}
      onFlights={tp.planned && !tp.flight?.driving ? () => setFlightSheet('out') : null}
      onAddPaid={() => {
        // T839: what was paid goes in on the route, where each part is.
        setTripTab('itinerary');
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
          const el = document.getElementById('paid-out') || document.querySelector('#itin-fare-out button, .itin-bed .plan-paid button');
          el?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
          el?.focus?.({ preventScroll: true });
        }));
      }}
      name={tripName}
      tripStart={tp.tripStart}
      tripEnd={tp.tripEnd}
      party={{ adults: tp.groupSize, children: tp.children, babies: tp.babies }}
      stopDetails={tp.stopDetails}
      stayCosts={tp.stayCosts}
      stayTier={tp.stayTier}
      priced={tp.priced}
      flight={tp.flight}
      ownFlight={tp.ownFlight}
      driveLegs={tp.driveLegs}
      origin={tripOrigin}
      tab={tripTab}
      planKey={tp.planId || TRIP_DRAFT_PLAN_ID}
      onTab={setTripTab}
      history={tp.planned ? { canUndo: hist.canUndo, canRedo: hist.canRedo, undo: () => { hist.undo(); setToast(null); }, redo: () => { hist.redo(); setToast(null); } } : null}
      panels={{
        // K1, reel tabs v2: the export block left the Itinerary for the Share sheet.
        itinerary: renderItinerary(['route', 'tools', 'before']),
        // Reizen round 2 (L4): the receipt line by line left the Kosten tab.
        // T889: the Notes tab, the trip extras inline.
        notes: renderItinerary(['extras']),
      }}
      map={cardMap}
      mapFull={fullMap}
      onPlanHome={onPlanHome}
      onPlanDays={onPlanDay ? () => setAskDays(true) : null}
      onSettings={() => setSettingsOpen(true)}
      settingsRef={settingsGearRef}
      onExport={(ref) => setShareOpen({ ref: ref || null })}
      // K1, reel tabs v2: the heart on the photo saves (its word shows for
      // two seconds); More is a sheet of rows with a line under each, Undo
      // and Redo at every width, Start over asked in a sheet of ours.
      save={{
        saved,
        saving: tp.saveState === 'saving',
        label: tp.saveState === 'saving' ? t('trip.saving') : saved ? t('tp.save.saved') : tp.planId ? t('trip.updateTrip') : t('trip.saveTrip'),
        onClick: handleSave,
      }}
      moreItems={[
        tp.planned && { key: 'undo', className: 'trip-undo-item', label: t('saved.undo'), sub: hist.canUndo ? (undoWhat || '') : t('tp.more.undoNone'), Icon: HouseIcon.undoSolid, disabled: !hist.canUndo, onClick: () => { hist.undo(); setToast(null); } },
        tp.planned && { key: 'redo', className: 'trip-redo-item', label: t('tp.undo.redo'), sub: hist.canRedo ? '' : t('tp.more.redoNone'), Icon: RedoGlyph, disabled: !hist.canRedo, onClick: () => { hist.redo(); setToast(null); } },
        { key: 'settings', className: 'trip-settings-item', label: t('pf.settings'), sub: t('tf.tp.settingsSub'), Icon: HouseIcon.style, onClick: () => setSettingsOpen(true) },
        // With fewer than three stops there is no order to better: the row stays, dimmed, and says why.
        tp.planned && { key: 'replan', className: 'trip-plan-again-btn', label: t('tp.more.replan'), sub: t(tp.stopDetails.length >= 3 ? 'tp.more.replanSub' : 'tp.more.replanNone'), Icon: HouseIcon.shapeRoad, disabled: tp.stopDetails.length < 3, onClick: () => tp.optimizeRoute() },
        // K1 trip overview 5b (comp v4): Add a city left the route's line for this menu.
        tp.planned && onPlanDay && { key: 'city', className: 'trip-add-city-item', label: t('dayws.addCityMenu'), sub: t('rp5.addCitySub'), Icon: HouseIcon.plus, onClick: () => { setTripTab('itinerary'); window.requestAnimationFrame(() => window.requestAnimationFrame(askAddCity)); } },
        { key: 'over', className: 'trip-startover-btn', label: t('trip.startOver'), sub: t('tp.more.overSub'), Icon: HouseIcon.bin, danger: true, onClick: handleStartOver },
      ].filter(Boolean)}
      footer={(
        <>
          {saveStatus}
        </>
      )}
    />
  );
}

import { useEffect, useRef } from 'react';
import { CheckIcon, BookmarkIcon, CloseIcon, ChevronRightIcon } from '../../components/Icons.jsx';
import { Button, IconButton } from '../../components/ui/index.js';
import { DayStart } from './DayStart.jsx';
import { DayStrip } from '../trip/DayStrip.jsx';
import { DaySwitcher, DayStayBar } from '../DayWorkspaceChrome.jsx';
import { fmtDate as fmtDateFull } from '../../lib/dates.js';
import { StrokeText } from '../flow/PlanStage.jsx';
import { Dropdown } from '../../components/Dropdown.jsx';
import { DayGmaps, DayKit, DayExports } from '../DayOverview.jsx';
import { DayTripTransport } from '../DayTripTransport.jsx';
import { DayPlanPanel } from '../DayPlanPanel.jsx';
import { DayTownGuide } from './DayTownGuide.jsx';
import { DayNote } from '../trip/DayNote.jsx';
import { useTripDayStore } from '../trip/useTripDayStore.js';
import { TRIP_DRAFT_PLAN_ID } from '../dayPlanStore.js';
import '../TripSummary.css';
import './DayFlow.css';

export function DayBody({
  addBody, addCityId, addStandaloneCity, adding, aiPlan, allCityOptions, assignedItems,
  assignments, canMoveRow, cityAddOpen, dayBands, dayIdx, dayMonth, dayMoreItems,
  dayNumber, daySaveState, dayStepFree, dayTicketRows, dayTickets, dayTitle, dayTripFrom,
  dayTripView, days, detail, downloadIcsFile, downloadKmlFile, downloadPdf, dwellOf, fileBusy,
  flaggedLegs, flashRow, focusRow, gmapsParts, goToPlanDay, kitTools, moveAssigned,
  offPath, openAdd, optimizeNow, patchStandalone, pinnedWalksBlock, plan, planDays,
  removeStopWithUndo, routeState, rowRefs, saveToSavedTrips, scheduleShown, searchStay,
  setAddCityId, setCityAddOpen, setHoverRow,
  setStayQuery, setStayResults, setTripMode, shareDay, shareDayLink,
  shareState, startInfo, stayLabel, stayLeg, stayQuery, stayResults, staySearching, stop,
  stops, t, tripMode, walkKmDay, walkLeg, dayHighC = null, weekday = '', onFillDay = null,
  onDayCosts = null, shareInHead = false, bestAsk = null, onBestAsk = null,
  addAsSheet = false, kitReq = 0, noteReq = 0,
  // K1 trip overview 5b: an empty trip day's ideas (a DayIdeas element).
  dayIdeas = null, doneNames = null, nowDay = false, endNote = null,
}) {
  // Below 1024 px the places to add are a sheet over the day, so the day stays drawn under it.
  const addingPage = adding && !addAsSheet;
  // Judgement plan B2 (the approved "An empty day"): a trip's empty day ends
  // at "Add a stop". The note's offer, the costs row and the kit are rows of
  // the day's More, which shows them here; a note already written stays.
  // Judgement plan B4: a day with stops ends at "Add a stop" as well; the
  // costs row and the kit open from More on every day of a trip.
  const inTrip = Boolean(stop && !plan.standalone && planDays.length > 0);
  const hideExtras = inTrip;
  // Judgement plan B3: More's "Your day kit" shows the kit alone and scrolls
  // it into view; its scroll margin keeps its rows clear of the pinned pill.
  const kitRef = useRef(null);
  const showKit = !hideExtras || kitReq > 0;
  useEffect(() => {
    if (!kitReq) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => kitRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'end' }));
  }, [kitReq]);
  // Judgement trips 3 (the comp): the day's facts as one row of pills under
  // its name at every width; an empty day keeps its Plan and Add there.
  const glance = stop && !addingPage ? (
    <DayStart
      stops={assignedItems.length}
      walkKm={walkKmDay || 0}
      flagged={routeState === 'flagged' ? flaggedLegs : 0}
      route={routeState}
      leaveMin={scheduleShown && assignedItems.length ? scheduleShown.startMin : null}
      endMin={scheduleShown && assignedItems.length && Number.isFinite(scheduleShown.endMin) ? scheduleShown.endMin : null}
      highC={dayHighC}
      tickets={dayTickets}
      stayLabel={stayLabel}
      weekday={weekday}
      // In a trip "Fill this day" is a row of the head's More; a day plan
      // of its own has no More, so it keeps the button here.
      onPlan={onFillDay}
      drawn={Boolean(dayIdeas)}
    />
  ) : null;
  return (
    <>
      {/* K1, reel tabs v2 (checkpoint D2+D3): inside a trip the day strip
          of the trip page, the towns bracketed under their days and an empty
          day ringed; a tap opens that day. "All days" is the head's line. */}
      {stop && !plan.standalone && planDays.length > 0 && (
        <DayStrip
          stopDetails={stops}
          tripStart={stops[0]?.arrive_date || ''}
          chosen={dayNumber}
          home={false}
          empty={new Set(planDays.map((d, k) => (!(assignments?.[d.si]?.[d.di] || []).length ? k + 1 : 0)).filter(Boolean))}
          onDay={(d) => goToPlanDay(d.n - 1)}
        />
      )}

      <div className="dayws-titlebar">
        <h1 className="dayws-title"><StrokeText text={dayTitle} /></h1>
      </div>

      {stop && plan.standalone && planDays.length > 0 && (
        <DaySwitcher
          index={dayNumber - 1}
          total={planDays.length}
          label={t('itin.dayN', { n: dayNumber })}
          date={days[dayIdx] ? fmtDateFull(days[dayIdx], true) : ''}
          onPrev={() => goToPlanDay(dayNumber - 2)}
          onNext={() => goToPlanDay(dayNumber)}
          moreItems={dayMoreItems}
        />
      )}

      {/* Judgement plan B (the approved "One day"): the strip, the day's
          name, its facts, then the stops, at every width. */}
      {glance}

      {adding && addAsSheet && addBody}
      {addingPage ? addBody : (
        <>
          {plan.standalone && stop && (
            <DayStayBar
              stayLabel={stayLabel}
              editable={!!plan.standalone}
              query={stayQuery}
              onQuery={setStayQuery}
              onSearch={searchStay}
              searching={staySearching}
              results={stayResults}
              onPick={(r) => {
                patchStandalone((sp) => { sp.stayPoint = r; return sp; });
                setStayQuery('');
                setStayResults(null);
              }}
              onClear={() => {
                setStayQuery('');
                setStayResults(null);
                patchStandalone((sp) => { sp.stayPoint = null; return sp; });
              }}
              transportBlock={dayTripView ? (
                <DayTripTransport
                  fromDest={dayTripFrom}
                  toDest={dayTripView.toDest}
                  opts={dayTripView}
                  mode={tripMode}
                  onPickMode={setTripMode}
                />
              ) : null}
            />
          )}

          <DayPlanPanel
            items={assignedItems}
            dayNumber={dayNumber}
            city={stop?.dest?.city || ''}
            schedule={scheduleShown}
            endNote={endNote}
            weekday={weekday}
            bands={dayBands}
            legs={assignedItems.map((_, i) => walkLeg(i))}
            stayLeg={stayLeg}
            offPath={offPath}
            start={startInfo}
            stepFree={dayStepFree}
            dwellOf={dwellOf}
            onMove={moveAssigned}
            canMove={canMoveRow}
            onRemove={removeStopWithUndo}
            rowRefs={rowRefs}
            flashIdx={flashRow?.idx ?? null}
            onHoverRow={setHoverRow}
            focusIdx={focusRow}
            onAdd={openAdd}
            onBestRoute={optimizeNow}
            bestAsk={bestAsk}
            onBestAsk={onBestAsk}
            aiSummary={aiPlan?.summary || ''}
            walksBlock={pinnedWalksBlock}
            tickets={dayTicketRows}
            detail={detail}
            ideas={dayIdeas}
            doneNames={doneNames}
            nowDay={nowDay}
          />

          {/* K1 stage 7 (the comp): the day ends in two buttons, the day in
              Google Maps and Change this day, which opens the same day
              planner as the panel's Ask. */}
          {stop && !shareInHead && (
            <div className="dayws-acts">
              <DayGmaps parts={gmapsParts} dayNumber={stop && planDays.length > 0 ? dayNumber : null} />

            </div>
          )}

          {/* K1 stage 7: saving and the day's note in one quiet row after
              the stops, so the stops lead the sheet. The pace is a choice
              in the head's More (judgement trips 3). */}
          <div className="dayws-quiet">
            {/* In a trip, "Keep a copy as a day plan" is a row of the head's Share sheet (P58). */}
            {shareInHead && daySaveState !== 'saved' ? null : plan.standalone || daySaveState === 'saved' ? (
              <span className="day-save-status" title={t('dayws.autoSavedTitle')}><CheckIcon size={14} /> {t('dayws.saved')}</span>
            ) : (
              <Button size="sm" variant="quiet" className="dayws-save" iconStart={<BookmarkIcon size={16} />} onClick={saveToSavedTrips}>{t('dayws.saveDay')}</Button>
            )}
            {/* K1 step D, stage 6: the day's note moved here from the trip
                page's Days tab, which folded into the one day overview. */}
            {/* Judgement plan B3: in a trip the note's offer is More's "Add a note". */}
            {inTrip && (
              <DayOwn planKey={plan.id || TRIP_DRAFT_PLAN_ID} dayNum={dayNumber} door={false} openReq={noteReq} />
            )}
          </div>

          {stop && cityAddOpen && (
            <div className="dayws-daybar">
              {/* K1, reel tabs v2 (P57): the towns are the day strip's brackets. */}
              {cityAddOpen && plan.standalone && (
                <div className="dayws-city-add">
                  <Dropdown
                    value={addCityId}
                    onChange={setAddCityId}
                    options={allCityOptions}
                    placeholder={t('dayws.cityPickPlaceholder')}
                    searchPlaceholder={t('dayws.cityPickSearch')}
                  />
                  <Button size="sm" onClick={() => { addStandaloneCity(); setCityAddOpen(false); }} disabled={!addCityId}>{t('dayws.cityAdd')}</Button>
                  <IconButton label={t('shape.close')} onClick={() => { setCityAddOpen(false); setAddCityId(''); }}><CloseIcon size={16} /></IconButton>
                </div>
              )}
            </div>
          )}

          {/* K1 stage 7: the day's receipt, a quiet row at the end of the
              day. No figure on it: the owner took the "a day" price off the
              day page, not the receipt behind it. */}
          {onDayCosts && !hideExtras && (
            <Button variant="quiet" className="dayws-costs-row" onClick={onDayCosts} aria-haspopup="dialog"
              iconEnd={<ChevronRightIcon size={18} />}>{t('dayws.dayCostsRow')}</Button>
          )}

          {/* House style (G1): the day's kit, its town and its exports;
              a column of their own beside the list on a tablet. */}
          {showKit && <div className="dayws-aside" ref={kitRef}>
            <DayKit tools={kitTools} />

            {/* T898: the town's guide is about the town, not the day: one
                closed block after the day, without the empty questions. */}
            {stop?.dest && (
              <DayTownGuide
                dest={stop.dest}
                destId={stop.destination_id}
                month={dayMonth}
                folded
              />
            )}

            {!shareInHead && <DayExports
              onPdf={downloadPdf}
              onShareLink={shareDayLink}
              onShareText={shareDay}
              onIcs={downloadIcsFile}
              onKml={downloadKmlFile}
              busy={fileBusy}
              note={shareState === 'copied' ? t('day.copied') : shareState === 'linked' ? t('dayws.linkCopied') : ''}
            />}
          </div>}
        </>
      )}
    </>
  );
}

/** A day's own note (T851), read and written where the Days tab kept it. */
function DayOwn({ planKey, dayNum, door = true, openReq = 0 }) {
  const store = useTripDayStore(planKey);
  return (
    <div className="dayws-own">
      <DayNote day={dayNum} store={store} door={door} openReq={openReq} />
    </div>
  );
}

import { CheckIcon, BookmarkIcon, CloseIcon, ChevronRightIcon } from '../../components/Icons.jsx';
import { Button, Chip, IconButton, Segmented } from '../../components/ui/index.js';
import { DayStart } from './DayStart.jsx';
import { DayStrip } from '../trip/DayStrip.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { DaySwitcher, DayStayBar } from '../DayWorkspaceChrome.jsx';
import { fmtDate as fmtDateFull } from '../../lib/dates.js';
import { StrokeText } from '../flow/PlanStage.jsx';
import { dayAiPreset, fromDraft } from '../flow/tripSettings.js';
import { plannerStore } from '../plannerStore.js';
import { Dropdown } from '../../components/Dropdown.jsx';
import { DaySummary, DayGmaps, DayKit, DayExports } from '../DayOverview.jsx';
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
  assignments, canMoveRow, cityAddOpen, data, dayBands, dayIdx, dayMonth, dayMoreItems,
  dayNumber, daySaveState, dayStepFree, dayTicketRows, dayTickets, dayTitle, dayTripFrom,
  dayTripView, days, detail, downloadIcsFile, downloadKmlFile, downloadPdf, dwellOf,
  flaggedLegs, flashRow, focusRow, gmapsParts, goToPlanDay, isNarrow, kitTools, moveAssigned,
  offPath, openAdd, optimizeNow, patchStandalone, pinnedWalksBlock, plan, planDays,
  removeStopWithUndo, routeState, rowRefs, saveToSavedTrips, scheduleShown, searchStay,
  setAddCityId, setAiOpen, setBotPreset, setCityAddOpen, setDetail, setHoverRow,
  setStayQuery, setStayResults, setTripMode, shareDay, shareDayLink,
  shareState, startInfo, stayLabel, stayLeg, stayQuery, stayResults, staySearching, stop,
  stops, t, tripMode, walkKmDay, walkLeg, dayPace = 'balanced', onDayPace = null,
  onDayCosts = null, shareInHead = false,
}) {
  const askDay = () => { setBotPreset(plan.standalone ? null : dayAiPreset(fromDraft(plannerStore.getState()))); setAiOpen(true); };
  // Start your day and the time summary as one compact row: under the head
  // on a wide screen, after the stops on a phone (the strip already says the
  // hours there). An empty day keeps its Plan and Add on top everywhere.
  const glanceFirst = !isNarrow || assignedItems.length === 0;
  const glance = stop && !adding ? (
    <div className="dayws-glance">
      <DayStart
        leaveMin={scheduleShown && assignedItems.length ? scheduleShown.startMin : null}
        first={assignedItems[0] ? { name: assignedItems[0].name, arriveMin: scheduleShown?.rows?.[0]?.arriveMin ?? null } : null}
        highC={dayMonth ? (data?.destinations?.[stop.destination_id]?.taste?.tmax_by_month?.[dayMonth - 1] ?? stop.dest?.taste?.tmax_by_month?.[dayMonth - 1] ?? null) : null}
        tickets={dayTickets}
        // Stage 7: no day price on a day page (owner note).
        dayCost={null}
        stayLabel={stayLabel}
        onPlan={() => { setBotPreset(plan.standalone ? { autoRun: true } : { ...dayAiPreset(fromDraft(plannerStore.getState())), autoRun: true }); setAiOpen(true); }}
        onAdd={() => openAdd('end')}
      />
      {assignedItems.length > 0 && (
        <DaySummary
          schedule={scheduleShown}
          stops={assignedItems.length}
          walkKm={walkKmDay || 0}
          route={routeState ? { state: routeState, flagged: flaggedLegs } : null}
        />
      )}
    </div>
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

      {glanceFirst && glance}

      {adding ? addBody : (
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
            onAskCarta={askDay}
            canBestRoute={assignedItems.length >= 2}
            aiSummary={aiPlan?.summary || ''}
            walksBlock={pinnedWalksBlock}
            tickets={dayTicketRows}
            detail={detail}
            onDetail={setDetail}
            // K1 stage 7 (the comp): the stops follow the head on every width.
            headAfter
          />

          {!glanceFirst && glance}

          {/* K1 stage 7 (the comp): the day ends in two buttons, the day in
              Google Maps and Change this day, which opens the same day
              planner as the panel's Ask. */}
          {stop && !shareInHead && (
            <div className="dayws-acts">
              <DayGmaps parts={gmapsParts} dayNumber={stop && planDays.length > 0 ? dayNumber : null} />

            </div>
          )}

          {/* K1, reel tabs v2 (P54): one pinned door to Ask Viantra, named in
              words with its drawn speech mark; it opens the same day planner
              the panel's Ask and "Change this day" opened. */}
          {stop && (
            <div className="day-ask">
              <Button variant="primary" go className="day-ask-go" data-foot="main" haptic="tick" onClick={askDay}
                iconStart={<HouseIcon.ask size={22} />}>
                <span className="day-ask-t">{t('day.ask')}<small>{t(assignedItems.length ? 'day.askSub' : 'day.askEmpty')}</small></span>
              </Button>
            </div>
          )}

          {/* K1 stage 7: saving, the pace and the day's note in one quiet
              row after the stops, so the stops lead the sheet. */}
          <div className="dayws-quiet">
            {/* In a trip, "Keep a copy as a day plan" is a row of the head's Share sheet (P58). */}
            {shareInHead && daySaveState !== 'saved' ? null : plan.standalone || daySaveState === 'saved' ? (
              <span className="day-save-status" title={t('dayws.autoSavedTitle')}><CheckIcon size={14} /> {t('dayws.saved')}</span>
            ) : (
              <Button size="sm" variant="quiet" className="dayws-save" iconStart={<BookmarkIcon size={16} />} onClick={saveToSavedTrips}>{t('dayws.saveDay')}</Button>
            )}
            {/* K1 step D, stage 6: the day's note and pace moved here from the
                trip page's Days tab, which folded into the one day overview. */}
            {stop && !plan.standalone && planDays.length > 0 && (
              <DayOwn planKey={plan.id || TRIP_DRAFT_PLAN_ID} dayNum={dayNumber} pace={dayPace} onPace={onDayPace} t={t} />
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
          {onDayCosts && (
            <Button variant="quiet" className="dayws-costs-row" onClick={onDayCosts} aria-haspopup="dialog"
              iconEnd={<ChevronRightIcon size={18} />}>{t('dayws.dayCostsRow')}</Button>
          )}

          {/* House style (G1): the day's kit, its town and its exports;
              a column of their own beside the list on a tablet. */}
          <div className="dayws-aside">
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
              note={shareState === 'copied' ? t('day.copied') : shareState === 'linked' ? t('dayws.linkCopied') : ''}
            />}
          </div>
        </>
      )}
    </>
  );
}

/** A day's own note and pace (T851), read and written where the Days tab kept them. */
function DayOwn({ planKey, dayNum, pace, onPace, t }) {
  const store = useTripDayStore(planKey);
  return (
    <div className="dayws-own">
      {onPace && (
        <Segmented size="sm" label={t('tp.pace.label', { n: dayNum })} value={pace} onChange={onPace}
          options={['relaxed', 'balanced', 'packed'].map((v) => ({ value: v, label: t(`tp.pace.${v}`) }))} />
      )}
      <DayNote day={dayNum} store={store} />
    </div>
  );
}

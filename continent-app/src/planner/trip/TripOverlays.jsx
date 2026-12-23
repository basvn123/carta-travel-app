import { ChipEditor } from './ChipEditor.jsx';
import { ShareSheet } from './ShareSheet.jsx';
import { fromDraft } from '../flow/tripSettings.js';
import { plannerStore } from '../plannerStore.js';
import { scrollBehavior } from '../../lib/motion.js';
import { DayTripPicker } from './DayTripPicker.jsx';
import { NO_DESTINATIONS } from './tripPlannerConsts.js';
import { SwapCity } from './SwapCity.jsx';
import { ChangeFlight } from './ChangeFlight.jsx';
import { PAID_OPEN_EVENT } from '../PlanTotal.jsx';
import { TripUndoToast } from './TripUndoToast.jsx';
import { TripSettingsSheet } from '../flow/TripSettingsSheet.jsx';
import { DaysPrompt } from '../flow/DaysPrompt.jsx';
import { KeepTripChoice } from './KeepTripChoice.jsx';
import { shiftIso } from './changeFlight.js';
import { cityLabel } from '../../lib/placeName.js';

// The home airport's swept file (homeCandidates' own lookup), or null.
const flightFileFor = (data, home) => (home ? data?.flightsBy?.[home] || (data?.flights?.from === home ? data.flights : null) : null);
// IATA to town: the home airports by their own row, the first and last stop by their airport.
function flightTowns(data, stopDetails) {
  const out = {};
  for (const [k, v] of Object.entries(data?.meta?.origins || {})) if (v?.city) out[k] = v.city;
  for (const st of [stopDetails?.[0], stopDetails?.[stopDetails.length - 1]]) {
    const iata = st?.dest?.anchor_airport;
    if (iata && st.dest.city && !out[iata]) out[iata] = cityLabel(st.dest.city);
  }
  return out;
}

export function TripOverlays({
  applySettings, askDays, chipOpen, cityOf, closeToast, data, dayTripAt, downloadPdf,
  flightSheet, hist, keepAccountTrip, keepChoice, keepDeviceTrip, onPlanDay, saveChip,
  saveNotice, saveTripSet, setAskDays, setChipOpen, setDayTripAt, setFlightSheet, setKeepChoice,
  setSelectedStop, setSettingsOpen, setShareOpen, setSwapAt, setToast, setTripTab,
  settingsGearRef, settingsOpen, shareOpen, sharePayload, swapAt, t, toast, tp, tripName,
  tripSet, shareExports = null,
}) {
  return (
    <>
      {saveNotice && (
        <div className="trip-save-toast" role="status">{saveNotice}</div>
      )}

      {chipOpen && (
        <ChipEditor
          kind={chipOpen.kind}
          anchorRef={chipOpen.ref}
          trip={{
            tripStart: tp.tripStart, tripEnd: tp.tripEnd, stops: tp.stops, stopDetails: tp.stopDetails,
            plannedNights: tp.plannedNights, party: { adults: tp.groupSize, children: tp.children, babies: tp.babies },
          }}
          quoteDelta={tp.quoteDelta}
          onSave={(v) => saveChip(chipOpen.kind, v)}
          onClose={() => { const el = chipOpen.ref?.current; setChipOpen(null); el?.focus?.(); }}
        />
      )}

      {shareOpen && (
        <ShareSheet
          anchorRef={shareOpen.ref}
          title={tripName || t('itin.myTrip')}
          visibility={tripSet.trip?.visibility || 'private'}
          onVisibility={(v) => {
            const cur = fromDraft(plannerStore.getState());
            saveTripSet({ ...cur, trip: { ...cur.trip, visibility: v } });
          }}
          sharePayload={sharePayload}
          onPdf={downloadPdf}
          exports={shareExports}
          onClose={() => { const el = shareOpen.ref?.current; setShareOpen(null); el?.focus?.(); }}
        />
      )}

      {dayTripAt != null && tp.stopDetails[dayTripAt] && (
        <DayTripPicker
          stop={tp.stopDetails[dayTripAt]}
          destinations={data?.destinations || NO_DESTINATIONS}
          cost={(id, day) => tp.quoteDelta({
            stops: tp.stops.map((s, j) => (j === dayTripAt ? { ...s, dayTrips: [...(s.dayTrips || []), { destinationId: id, day }] } : s)),
          })}
          onPick={(id, day) => {
            const s = tp.stops[dayTripAt];
            tp.setStopDayTrips(dayTripAt, [...(s.dayTrips || []), { destinationId: id, day }]);
            setDayTripAt(null);
          }}
          onClose={() => setDayTripAt(null)}
        />
      )}

      {swapAt != null && tp.stopDetails[swapAt] && (
        <SwapCity
          stop={tp.stopDetails[swapAt]}
          destinations={data?.destinations || NO_DESTINATIONS}
          exclude={tp.stops.map((s) => s.destinationId)}
          delta={(id) => tp.quoteDelta({ stops: tp.stops.map((s, j) => (j === swapAt ? { ...s, destinationId: id } : s)) })}
          onPick={(id) => { tp.swapStop(swapAt, id); setSelectedStop(null); setSwapAt(null); }}
          onClose={() => setSwapAt(null)}
        />
      )}

      {flightSheet && (
        <ChangeFlight
          dir={flightSheet}
          cartaFlight={tp.priced?.cartaFlight}
          answers={tp.liveAnswers}
          prefs={tp.flightPrefs}
          onPrefs={tp.setFlightPrefs}
          onPick={tp.setFlightPick}
          // L7: the sweep's file the trip is priced from, the towns for the
          // title, and a flight on another day moves the trip's dates.
          file={flightFileFor(data, tp.priced?.cartaFlight?.home)}
          towns={flightTowns(data, tp.stopDetails)}
          people={tp.groupSize + tp.children + tp.babies}
          minBack={(() => {
            const last = tp.stopDetails[tp.stopDetails.length - 1];
            return last?.departDate && last.nights > 1 ? shiftIso(last.departDate, 1 - last.nights) : (last?.departDate || '');
          })()}
          onMove={(way, k) => {
            if (!k || !tp.tripStart || !tp.tripEnd) return;
            const lastIndex = tp.stopDetails.length - 1;
            if (way === 'out') saveChip('dates', { start: shiftIso(tp.tripStart, k), end: shiftIso(tp.tripEnd, k) });
            else saveChip('dates', { start: tp.tripStart, end: shiftIso(tp.tripEnd, k), option: { kind: 'stop', index: lastIndex, nights: Math.max(1, (tp.stopDetails[lastIndex]?.nights || 1) + k) } });
          }}
          onOwnFare={(dir) => {
            setFlightSheet(null);
            setTripTab('itinerary');
            // The route shows no Own fare row beside a pass until it is asked for: ask.
            // After the sheet has closed and handed the focus back, so the field keeps it.
            const id = dir === 'back' ? 'paid-back' : 'paid-out';
            const later = (fn) => window.requestAnimationFrame(() => window.requestAnimationFrame(fn));
            later(() => {
              window.dispatchEvent(new CustomEvent(PAID_OPEN_EVENT, { detail: { id } }));
              later(() => {
                const el = document.getElementById(id);
                el?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
                el?.focus?.({ preventScroll: true });
              });
            });
          }}
          onClose={() => setFlightSheet(null)}
        />
      )}

      {toast && (
        <TripUndoToast
          change={toast.change}
          note={toast.note}
          cityOf={cityOf}
          onUndo={hist.canUndo ? () => { hist.undo(); setToast(null); } : null}
          onClose={closeToast}
        />
      )}

      {settingsOpen && (
        <TripSettingsSheet anchorRef={settingsGearRef} onClose={() => setSettingsOpen(false)} onSaved={applySettings} planned groupStyle={tp.styleOverride || null}
          groupAt={tp.styleOverride ? { destId: tp.stops[0]?.destinationId || null, start: tp.tripStart || null, end: tp.tripEnd || null } : null} />
      )}

      {askDays && (
        <DaysPrompt
          // L9: `askDays` is true for every day or { stopIndex, dayIndex, n, date, town } for one.
          day={typeof askDays === 'object' ? askDays : null}
          onClose={() => setAskDays(false)}
          onPlan={(how, scope) => {
            setAskDays(false);
            // K1 Reizen round 2 (L9): one day opens on itself, filled by
            // Viantra, with Ask Viantra beside it, or on its add-stop sheet.
            if (scope === 'day' && typeof askDays === 'object') {
              const at = { planId: tp.planId, stopIndex: askDays.stopIndex, dayIndex: askDays.dayIndex };
              onPlanDay(how === 'carta' ? { ...at, fill: true } : how === 'bot' ? { ...at, bot: true } : { ...at, addStop: true });
              return;
            }
            // T674: Viantra plans: the first day opens with the plan at work;
            // planning yourself: the days overview with the ideas. T896: the
            // Viantra bot: the first day with the bot open beside it.
            onPlanDay(how === 'carta'
              ? { planId: tp.planId, stopIndex: 0, dayIndex: 0, autoFill: true }
              : how === 'bot'
                ? { planId: tp.planId, stopIndex: 0, dayIndex: 0, bot: true }
                : { planId: tp.planId, stopIndex: 0, dayIndex: 0, overview: true });
          }}
        />
      )}

      {keepChoice && (
        <KeepTripChoice
          device={keepChoice.stored}
          account={keepChoice.account}
          onKeepDevice={keepDeviceTrip}
          onKeepAccount={keepAccountTrip}
          onClose={() => setKeepChoice(null)}
        />
      )}
    </>
  );
}

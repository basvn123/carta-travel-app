/**
 * The trip finder's engine run, as a hook (TF2, T797; stages rebuilt in T867).
 *
 * useTripFinder(settings) runs lib/recommend for the Help me choose answers
 * and reports each stage as it really finishes, so the searching screen's
 * stages tick on work, never on a timer:
 *
 *   flights   the home airport's swept flight file and the five layer
 *             indexes have arrived (or are known to be missing)
 *   stays     every candidate is priced by quoteTrip: its flight, stay,
 *             food and getting around in their slots. Pricing runs a slice
 *             at a time, and the best trips priced so far are handed out
 *             as `early`, so the first trips show under the stages while
 *             the rest are priced
 *   likes     the trips are ranked against the answers
 *
 * The run is memoised per answer set (the same key buildTrips uses), so
 * coming back to the screen with the same answers costs nothing. Every
 * input it reads already exists in the app: the catalogue and the
 * traveller's choices from the first-run context, the country insights,
 * the saved taste. The trade-off levers (T803) are gone (T868).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFirstRun } from '../../lib/firstRunContext.js';
import { useCountryInsights } from '../../hooks/useCountryInsights.js';
import { useTaste } from '../../browse/WhyItMatches.jsx';
import { loadFlightFile } from '../../lib/flights/flightData.js';
import { loadTrailsIndex } from '../../lib/trails.js';
import { loadBeachIndex } from '../../lib/beaches.js';
import { loadLakeIndex } from '../../lib/lakes.js';
import { loadMountainIndex } from '../../lib/mountains.js';
import { loadCyclingIndex } from '../../lib/cycling.js';
import { todayISO } from '../../lib/dates.js';
import { engineOriginCode } from '../../lib/airportReach.js';
import { EARLY, priceInSlices } from './priceSlices.js';
import { flightRows, knowTrip } from '../../lib/recommend/doorTrips.js';
import { bookedTrip } from '../../lib/plan/doors.js';
import { checkedWindows, levers } from '../../lib/recommend/alternatives.js';
import { candidateBound, floorHelps, pullRange, pullRoom, rankTrips } from '../../lib/recommend/rank.js';
import { pinTop, pricingOrder } from '../../lib/recommend/early.js';
import { priceFloor, quoteData, repriceTrip } from '../../lib/recommend/trips.js';
import { useLiveDay } from '../../lib/flights/useLiveFlights.js';
import { exactDayLive, exactDayNote, exactDayQueries, flightOpen } from '../../lib/flights/exactDay.js';
import { receiptDiff, receiptOfTrip } from '../../lib/price/receiptDiff.js';
import { budgetSplit } from '../../lib/recommend/budgetCompass.js';
import { readSkips } from '../../lib/recommend/keptStore.js';
import { useTasteVerdicts, verdictsKey } from '../../lib/taste/store.js';
import { keptRecord } from '../../lib/recommend/kept.js';
import { keep, unkeep, useKept } from '../../lib/recommend/keptStore.js';
import { planOf } from './planOf.js';
import { firstPlace, tripName } from './finderText.js';

export const STAGES = ['flights', 'stays', 'likes'];

const NO_STAGES = Object.freeze({ flights: false, stays: false, likes: false });

/** The home airport the catalogue is priced from, as the engine's origin. */
export function originOf(data) {
  // T874: a ticked airport when the traveller ticked any (airportReach.js).
  const code = engineOriginCode(data);
  const rec = code ? data?.meta?.origins?.[code] : null;
  if (!code) return null;
  return { iata: code, lat: rec?.lat ?? null, lon: rec?.lon ?? null, name: rec?.city || code };
}

/** Layer indexes, each null when it fails: a missing layer is one less reason. */
function loadLayers() {
  const safe = (p) => Promise.resolve(p).catch(() => null);
  return Promise.all([loadTrailsIndex(), loadBeachIndex(), loadLakeIndex(), loadMountainIndex(), loadCyclingIndex()].map(safe))
    .then(([trails, beaches, lakes, mountains, cycling]) => ({ trails, beaches, lakes, mountains, cycling }));
}

/**
 * The answers a run depends on. Settings saved before T868 may still carry
 * the old levers (settings.guide.levers); they never change a run.
 */
export function answersOf(settings) {
  const guide = { ...settings.guide };
  delete guide.levers;
  return { ...settings, guide };
}

/** The list's own key for one answer set: its skips, sort, ticks and view (TripsForYou). */
export const answersKey = (s) => JSON.stringify([answersOf(s).guide, s.when, s.party, s.priority, s.from, s.places]);

/**
 * G12 early results: the cards shown before pricing ended, per finder run
 * key, so the same answers come back to the same top cards in the same
 * slots: { ids, trips (id -> the trip as first shown, so its figures never
 * change under the traveller's finger) }.
 */
const PINS = new Map();
const PINS_SIZE = 8;
const pinsFor = (key) => PINS.get(key) || { ids: [], trips: new Map() };
const keepPins = (key, pins) => {
  if (!PINS.has(key) && PINS.size >= PINS_SIZE) PINS.delete(PINS.keys().next().value);
  PINS.set(key, pins);
};
/** How often the "n trips still to price" count may repaint the list (ms). */
const LEFT_EVERY_MS = 400;
const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * The record a heart keeps (T806): the card's name and photo as they read
 * now, the plan "Plan this trip" would hand over, and the flight looked up
 * in the same swept file the trip was priced with (kept.js).
 */
export function keepRecordOf(trip, { destinations, lang, origin = null, file = null }) {
  return keptRecord(trip, {
    name: tripName(trip, destinations, lang),
    image: firstPlace(trip, destinations)?.image?.url || null,
    origin,
    plan: planOf(trip),
    file,
  });
}

/**
 * The heart, for the card and the preview alike (T810, T811): whether a
 * trip is kept, and a toggle that keeps it (keepRecordOf) or lets it go.
 */
export function useKeepTrip({ destinations, lang, keepWith = null }) {
  const kept = useKept();
  const isKept = (id) => kept.some((r) => r.id === id);
  const toggle = (trip) => {
    if (isKept(trip.id)) unkeep(trip.id);
    else keep(keepRecordOf(trip, { destinations, lang, ...(keepWith || {}) }));
  };
  return { isKept, toggle };
}

/**
 * The ranker's taste lean for the verdicts (lib/taste/profile.js), loaded
 * on demand so the taxonomy stays out of the finder's chunk; null without a
 * verdict or when the module fails to load (the trips rank as before).
 */
async function tasteLeanFor(verdicts) {
  if (!Object.keys(verdicts || {}).length) return null;
  try {
    const { tasteWeights, tasteLeanOf } = await import('../../lib/taste/profile.js');
    return tasteLeanOf(tasteWeights(verdicts));
  } catch { return null; }
}

/** Yield to the browser so a finished stage is painted before the next one runs. */
const nextFrame = () => new Promise((r) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(r, 0));
  else setTimeout(r, 0);
});

/**
 * The finder for one answer set.
 * Returns { stages, early, trips, error, input, data, origin, stayTier }: `early` is
 * the best few trips priced so far (null until a slice is priced),
 * `trips` is null until ranked, then the ranked list (possibly empty);
 * `error` is set when the engine threw. G12 early results: `shown` is the
 * top cards settled so far, in their slots (empty until rank 1 settles),
 * and `left` how many trips are still to price (0 when done).
 */
export function useTripFinder(settings) {
  const firstRun = useFirstRun();
  const data = firstRun?.data || null;
  const choices = firstRun?.choices || {};
  const countryInsights = useCountryInsights();
  const taste = useTaste();
  // The Yes and Not me on the taste chips (T1215, T1152-c), node and verdict only.
  const { verdicts } = useTasteVerdicts();
  const verdictKey = verdictsKey(verdicts);
  const [run, setRun] = useState({ key: null, stages: NO_STAGES, early: null, shown: null, left: null, priced: 0, total: null, last: null, trips: null, error: null, input: null });
  const runId = useRef(0);

  const origin = useMemo(() => originOf(data), [data]);
  const lifestyle = choices.lifestyle || data?.meta?.defaults?.lifestyle || null;
  const stayTier = choices.stay_tier || null;
  // The answer set this run is for; a new one restarts the stages.
  const answers = answersOf(settings);
  const key = useMemo(() => JSON.stringify([answers.guide, settings.when, settings.party, settings.priority, settings.places, settings.way, settings.booked, settings.imports, settings.avoidIso2, origin?.iata, stayTier, lifestyle, taste, choices.baggage_key,
    choices.extras || null, (data?.meta?.home_airports || []).map((a) => a.iata), verdictKey]),
  [settings, origin, stayTier, lifestyle, taste, data, verdictKey, choices.extras]); // eslint-disable-line react-hooks/exhaustive-deps -- answers is settings without old levers

  useEffect(() => {
    if (!data?.destinations || countryInsights == null) return undefined;
    const id = ++runId.current;
    const alive = () => runId.current === id;
    setRun({ key, stages: NO_STAGES, early: null, shown: null, left: null, priced: 0, total: null, last: null, trips: null, error: null, input: null });
    (async () => {
      try {
        const [flights, layerIndexes] = await Promise.all([
          origin ? loadFlightFile(origin.iata).catch(() => null) : null,
          loadLayers(),
        ]);
        if (!alive()) return;
        const input = {
          data, countryInsights, layerIndexes, settings: answers, taste, origin, flights,
          lifestyle, stayTier, today: todayISO(),
          // The traveller's bag prices the flight (lib/recommend/trips.js).
          baggage: choices.baggage_key || null,
          // K1 round 4: the style's souvenirs and margin, as the planner adds them.
          extras: choices.extras || null,
          // G12 L10: a booked flight is the traveller's own fare on every trip.
          ownFlight: bookedOwnFlight(answers, data.destinations),
        };
        // The taxonomy only loads when the traveller gave a verdict.
        const tasteLean = await tasteLeanFor(verdicts);
        if (!alive()) return;
        const rank = (trips) => rankTrips(trips, { settings: answers, taste, data, tasteLean });
        setRun((r) => ({ ...r, input, stages: { ...r.stages, flights: true } }));
        await nextFrame();
        if (!alive()) return;
        // G12 early results (owner decision 2026-11-25): the trips with the
        // best reachable score are priced first, and a top card shows once no
        // trip still to price can take its slot (lib/recommend/early.js).
        const rankOpts = { settings: answers, taste, data, tasteLean };
        // The owner's "go on" (2026-11-25): each candidate's price floor
        // (its beds and days, exact before pricing, and the cheapest swept
        // fare each way) narrows the budget sink and the price pull, so rank 1
        // can settle early under a budget and with price first too. Measured
        // on an emulated phone, computing every floor up front delayed the
        // first slice (about 1 s at 6x CPU), so the floors are only computed
        // when they can narrow something (rank.js floorHelps) and only while
        // rank 1 is not yet settled by the plain bounds; both are true
        // bounds, so either proof holds.
        // Switched OFF (G12, 2026-11-25): on the emulated phone the floors
        // gave no gain at 4x and were slower at 6x (price first 9.8 -> 20.3 s
        // median, one run 47.5 s; progress.md "Early results 2"). The proof
        // and its tests stay; turn this on once a floor is cheap enough
        // (computed in steps or off the main thread).
        const PRICE_FLOORS = false;
        const qdata = quoteData(input);
        const floors = PRICE_FLOORS && floorHelps(answers);
        const bounds = new Map();
        const boundOf = (c) => {
          if (!bounds.has(c)) bounds.set(c, candidateBound(c, rankOpts));
          return bounds.get(c);
        };
        const tight = new Map();
        const tightOf = (c) => {
          if (!tight.has(c)) tight.set(c, candidateBound(c, { ...rankOpts, floor: priceFloor(c, input, qdata) }));
          return tight.get(c);
        };
        const room = pullRoom(answers);
        const listKey = answersKey(settings);
        // The list shows the trips under a ceiling and not skipped (TripsForYou), so the slots are settled on those.
        const visible = (ranked) => {
          const skips = new Set(readSkips(listKey));
          return budgetSplit(ranked, answers.guide?.budget).list.filter((x) => !skips.has(x.id));
        };
        let pins = pinsFor(key);
        let pushedAt = 0;
        const built = await priceInSlices(input, {
          alive,
          order: (cands) => pricingOrder(cands.map(boundOf)),
          onSome: (some, pending) => {
            if (!alive()) return;
            const ranked = rank(some);
            let ids = pinTop(visible(ranked), pending.map(boundOf), { pinned: pins.ids, room });
            if (floors && !ids.length) {
              const later = pending.map(tightOf);
              ids = pinTop(visible(ranked), later, { pinned: pins.ids, room, pull: pullRange(ranked, later, answers) });
            }
            const grew = ids.length > pins.ids.length;
            if (grew) {
              const trips = new Map(pins.trips);
              for (const id of ids) if (!trips.has(id)) trips.set(id, ranked.find((x) => x.id === id));
              pins = { ids, trips };
              keepPins(key, pins);
            }
            // Before the first card the searching screen's photos follow every
            // slice, as before; after it the count repaints at most every LEFT_EVERY_MS.
            if (!grew && pins.ids.length && clock() - pushedAt < LEFT_EVERY_MS) return;
            pushedAt = clock();
            const shown = pins.ids.map((id) => pins.trips.get(id));
            // K1 step D (the ranking moment): how many are priced of how many, and the trip priced last, for the photo that slides in.
            setRun((r) => ({ ...r, early: ranked.slice(0, EARLY), shown, left: pending.length, priced: some.length, total: some.length + pending.length, last: some.findLast(Boolean) || null }));
          },
        });
        if (!built || !alive()) return;
        setRun((r) => ({ ...r, stages: { ...r.stages, stays: true } }));
        await nextFrame();
        if (!alive()) return;
        // A shown card keeps the object it was first shown as, so its match
        // and figures never change when the rest of the list arrives.
        const trips = rank(built).map((x) => pins.trips.get(x.id) || x);
        const shown = pins.ids.map((id) => pins.trips.get(id));
        setRun((r) => ({ ...r, trips, shown, left: 0, priced: r.total ?? built.length, total: r.total ?? built.length, early: trips.slice(0, EARLY), stages: { ...r.stages, likes: true } }));
      } catch (error) {
        if (alive()) setRun((r) => ({ ...r, trips: [], error }));
      }
    })();
    return () => { runId.current += 1; };
  }, [key, data, countryInsights]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` stands for the answers, origin, stay tier, Lifestyle, taste and verdicts

  const fresh = run.key === key;
  return {
    stages: fresh ? run.stages : NO_STAGES,
    early: fresh ? run.early : null,
    shown: fresh ? run.shown : null,
    left: fresh ? run.left : null,
    priced: fresh ? run.priced : 0,
    total: fresh ? run.total : null,
    last: fresh ? run.last : null,
    key,
    trips: fresh ? run.trips : null,
    error: fresh ? run.error : null,
    input: fresh ? run.input : null,
    data,
    origin,
    // The stay type the trips are priced at, known before the run starts,
    // so the searching screen names it from its first frame.
    stayTier,
  };
}

/** G12 L10: the booked flight as the engine's own flight (doors.js bookedTrip), or null. */
function bookedOwnFlight(settings, destinations) {
  if (!settings?.booked?.flights) return null;
  return bookedTrip(settings, destinations)?.selection?.ownFlight || null;
}

/**
 * A door's own run (T864, T865): the same inputs the finder reads (the home
 * airport's swept file, the layer indexes, the catalogue, the choices),
 * then Find my flight first's rows (`kind` 'flight', lib/recommend
 * doorTrips flightRows) or I know where's one trip ('know', knowTrip).
 * Stages tick on real work: 'flights' when the files are in, 'priced' when
 * the trips are priced.
 *
 *   -> { stages: { flights, priced }, result (rows | trip | null), error, origin, data }
 */
export function useDoorRun(settings, kind) {
  const firstRun = useFirstRun();
  const data = firstRun?.data || null;
  const choices = firstRun?.choices || {};
  const countryInsights = useCountryInsights();
  const taste = useTaste();
  const origin = useMemo(() => originOf(data), [data]);
  const lifestyle = choices.lifestyle || data?.meta?.defaults?.lifestyle || null;
  const stayTier = choices.stay_tier || null;
  const [run, setRun] = useState({ key: null, stages: { flights: false, priced: false }, result: undefined, error: null });
  const key = JSON.stringify([kind, settings.guide, settings.when, settings.party, settings.priority, settings.places, settings.way, origin?.iata,
    stayTier, lifestyle, choices.baggage_key, choices.extras || null, (data?.meta?.home_airports || []).map((a) => a.iata), Object.keys(data?.flightsBy || {})]);
  useEffect(() => {
    if (!data?.destinations || countryInsights == null) return undefined;
    let alive = true;
    setRun({ key, stages: { flights: false, priced: false }, result: undefined, error: null });
    (async () => {
      try {
        const [flights, layerIndexes] = await Promise.all([
          origin ? loadFlightFile(origin.iata).catch(() => null) : null,
          loadLayers(),
        ]);
        if (!alive) return;
        setRun((r) => ({ ...r, stages: { ...r.stages, flights: true } }));
        await nextFrame();
        if (!alive) return;
        const input = { data, countryInsights, layerIndexes, settings: answersOf(settings), taste, origin, flights, lifestyle, stayTier, baggage: choices.baggage_key || null, extras: choices.extras || null, today: todayISO() };
        const result = kind === 'flight' ? flightRows(input) : knowTrip(input);
        // G12 L6: the input stays beside the result, so the place lander can
        // price its levers and alternatives on the same engine and files.
        setRun((r) => ({ ...r, result, input, stages: { flights: true, priced: true } }));
      } catch (error) {
        if (alive) setRun((r) => ({ ...r, result: null, error }));
      }
    })();
    return () => { alive = false; };
  }, [key, data, countryInsights]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` stands for the answers, origin, choices and airports
  const fresh = run.key === key;
  return {
    stages: fresh ? run.stages : { flights: false, priced: false },
    result: fresh ? run.result : undefined,
    error: fresh ? run.error : null,
    input: fresh ? run.input || null : null,
    origin,
    data,
  };
}

/**
 * G12 L13, R3: the found trip's levers (one bed tier down, a nearby base,
 * a cheaper checked week), priced on the trip's own engine input after the
 * page has painted, and how many checked flight windows exist (another
 * month needs two). -> { levers: [], windows, ready }
 */
export function useFoundMore(trip, input) {
  const [state, setState] = useState({ id: null, levers: [], windows: 0 });
  useEffect(() => {
    if (!trip || !input) return undefined;
    let live = true;
    const id = setTimeout(() => {
      const lv = levers(trip, input);
      const windows = checkedWindows(trip, input).length;
      if (live) setState({ id: trip.id, levers: lv, windows });
    }, 60);
    return () => { live = false; clearTimeout(id); };
  }, [trip, input]);
  const fresh = Boolean(trip) && state.id === trip.id;
  return { levers: fresh ? state.levers : [], windows: fresh ? state.windows : 0, ready: fresh };
}

/**
 * The loader's clock: true once the trips exist and the loader has stood
 * at least `minMs` (so it can be read), or at once after a skip.
 */
export function useLoaderDone(ready, minMs = 1200) {
  const start = useRef(Date.now());
  const [skipped, setSkipped] = useState(false);
  const [aged, setAged] = useState(false);
  useEffect(() => {
    const left = minMs - (Date.now() - start.current);
    if (left <= 0) { setAged(true); return undefined; }
    const id = setTimeout(() => setAged(true), left);
    return () => clearTimeout(id);
  }, [minMs]);
  return { done: ready && (aged || skipped), skip: () => { if (ready) setSkipped(true); } };
}

/**
 * T855: the found trip's flight looked up live on its exact days
 * (lib/flights/exactDay.js). At most the two searches of the trip on view,
 * asked 400 ms after it opens (a trip skipped past at once spends none of
 * the 20 uncached searches a minute an address gets); answers are held for
 * the session by useLiveFlights. When they come in, the trip is priced
 * again through quoteTrip and handed to onEdit; returns the line to show.
 */
export function useExactDayFlights(trip, onEdit, money) {
  const queries = exactDayQueries(trip);
  const facts = trip?.slots?.find((s) => s.id === 'flight')?.pick?.facts || null;
  const [armed, setArmed] = useState(null);
  useEffect(() => {
    const id = setTimeout(() => setArmed(trip?.id || null), 400);
    return () => clearTimeout(id);
  }, [trip?.id]);
  const asked = armed === trip?.id ? queries : null;
  const out = useLiveDay(asked?.[0] || null);
  const back = useLiveDay(asked?.[1] || null);
  const done = useRef({ id: null, diff: null, facts: null });
  const [, bump] = useState(0);
  const loading = Boolean(asked) && (out.status === 'loading' || back.status === 'loading');
  useEffect(() => {
    if (!asked || loading) return;
    const live = exactDayLive(asked, [out.answer, back.answer]);
    if (!live.length || done.current.id === trip.id) return;
    const next = repriceTrip(trip, live);
    // An open slot that found no flight both ways stays open, without a word or a new total.
    if (flightOpen(trip) && flightOpen(next)) { done.current = { id: trip.id, diff: null, facts: null }; return; }
    done.current = { id: trip.id, diff: receiptDiff(receiptOfTrip(trip), receiptOfTrip(next)), facts };
    onEdit(next);
    bump((n) => n + 1);
  }, [asked, loading, out.answer, back.answer]); // eslint-disable-line react-hooks/exhaustive-deps -- once per trip, on its answers
  if (done.current.id === trip?.id && done.current.diff) {
    return exactDayNote({ facts: done.current.facts, statuses: [], diff: done.current.diff, money });
  }
  if (!asked) return queries ? exactDayNote({ facts, statuses: ['loading'], diff: null, money }) : null;
  // An unfinished list prices nothing, so for the line it is a search that failed: the kept fare names its own day.
  const heard = (q) => (q.answer?.partial ? 'error' : q.status);
  return exactDayNote({ facts, statuses: [heard(out), heard(back)], diff: null, money });
}


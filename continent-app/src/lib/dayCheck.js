/**
 * Can this day really be walked and visited: open, reachable, in time (E8, rows I-3 and V-10).
 *
 * Judges a day somebody else made (the draft, Gemini, a traveller's own edits)
 * and changes nothing. A reason code is never renamed or reused.
 *
 *   dayCheck(day, options) -> { version, verdict, issues, stops, endMin, homeMin, estimated, counts }
 *
 *   closed_day  closed_at_time  hours_unknown      the place itself
 *   leg_too_short  leg_too_far  leg_unreachable    the way between two stops
 *   walk_total                                     all the walking of the day
 *   no_position  not_a_place                       a stop that is no stop
 *   repeat_same_day  repeat_other_day              seen before
 *   out_of_order  ends_late  starts_early  lunch_late  empty_day
 *
 * Unknown is never open: without opening hours a museum answers "unknown" and
 * the verdict is at best "unsure".
 *
 * Pure: two pure modules, no React, no fetch, no storage, no Date.now(). Runs
 * in Node, in the browser and in an Edge Function.
 */
import { openFor, hoursOn, nextOpen, dateParts } from './openHours.js';
import { DAY, DAY_START_MIN, clockToMin, estimateLeg, paceOf, timeDay } from '../planner/daySchedule.js';

const DAY_NAMES = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
export const HOME_BY_MIN = 20 * 60;
export const HOME_BY_CHILD_MIN = 19 * 60;
// A child under this age sets the pace of the whole party.
export const SMALL_CHILD_AGE = 7;
const EARLIEST_VISIT_MIN = 7 * 60;
const LEG_SLACK_MIN = 2;
const DEFAULT_DWELL_MIN = 40;
const LUNCH_GAP_MIN = 30;

// Kinds nobody can shut the door of. Short on purpose: "Square" is the catalogue's
// catch-all (the Louvre was one), so it is not here and reads by its name instead.
const ALWAYS_OPEN = new Set([
  'Bridge', 'Peak', 'Nature reserve', 'National park', 'Canyon', 'River', 'Island', 'Village', 'Town', 'Glacier', 'Cliffs',
  'Viewpoint', 'Waterfall', 'Beach', 'Lake', 'Dunes', 'Monument', 'Memorial', 'Statue', 'Sculpture', 'Fountain', 'Gate', 'City gate', 'Geyser',
]);
const ALWAYS_OPEN_NAME = /\b(squares?|plazas?|pla[cç]a|piazza|piazzetta|largo|platz|marktplatz|plein|markt|n[aá]m[eě]st[ií]|rynek|trg|torg|torget|tori|t[eé]r|streets?|stra(?:ss|ß)e|rue|via|calle|gasse|promenade|boulevard|boardwalk|quay|bridge|statue|monument|memorial|fountain|fontana|fontaine|obelisk|column|viewpoint|mirador|belvedere|harbou?r|old town|city walls?)\b/i;

/** Does a stop have a door that can be shut. */
export function hasDoor(stop) {
  if (ALWAYS_OPEN.has(stop?.kind)) return false;
  return !((stop?.kind === 'Square' || !stop?.kind) && ALWAYS_OPEN_NAME.test(text(stop?.name)));
}

const TRANSPORT = /\b(airports?|aeropuerto|a[eé]roporto?|a[eé]roport|flughafen|lufthavn|aerodrome|airfield|heliport|air base|bus stop|bus ?stations?|busstation|busbahnhof|autoosta|autogara|tram stop|metro station|subway station|ferry terminal|park and ride|car park|parking)\b/i;
const STATION = /\bstation$|\b(railway station|train station|gare d[eu']|bahnhof|hauptbahnhof|stazione (?:di|ferroviaria)|estaci[oó]n de|dworzec|n[aá]dra[zž][ií])\b/i;
const SHOP = /\b(apartments?|aparthotel|hostels?|hotels?|guest ?house|supermarket|restaurants?|ristorante|pizzeria|shopping (?:cent(?:er|re)|mall)|retail park|car dealer|petrol station|gas station|campsite|camping)\b/i;
const SERVICE = /\b(sjukhus|sygehus|sykehus|sairaala|ziekenhuis|(?:amts|bezirks|land)gericht|(?:general)?staatsanwaltschaft|court of appeal|verwaltungsgeb[aä]ude|sparkasse|post office building|hospital|h[oô]pital|clinic|krankenhaus|klinikum|ospedale|szpital|embassy|consulate|police station|fire station|prison|barracks|power (?:station|plant)|kraftwerk|sewage|water ?works|reservoirs?|r[eé]servoirs?|(?:primary|secondary|high|elementary) school|kindergarten|town hall annex|office (?:building|tower|park)|business park|industrial estate)\b/i;
// Nobody visits a school or a parish, listed or not; the parish church is another entry.
const SCHOOL = /(?:\bschool|\bgymnasium|ģimnāzija|\blyc[eé]e|\bkindergarten)$|^(?:lyc[eé]e|collège|[eé]cole|escola|escuela|christelijk gymnasium)\b|[a-z]{3}(?:school|schule|skola|skole)\b|\bcampus\b/i;
const AREA = /\b(?:arch)?(?:diocese|bishopric) of\b|\p{L}*församling$|\b(?:parish|socken|sogn|municipality|gemeente|landkreis|census-designated place)(?:$|,)|^(?:comune|commune|municipality|municipio) (?:di|de|of)\b/iu;
// The catalogue holds articles too: "Second Siege of Missolonghi" is a year, not a door.
const EVENT = /\b(?:battle|siege|attack|massacre|treaty|earthquake|bombing|bombardment|uprising) (?:of|on|in)\b/i;
const MARKS_EVENT = /\b(?:memorial|monument|museum|field|park|cemetery|obelisk|column|cross|panorama|visitor)\b/i;
// "immeuble, 10, rue Dominique-Grenet": a listed front door with people behind it.
const HOME = /^(?:immeubles?|apartment building|block of flats|residential building|wohnhaus|wohngebäude|mietshaus)\b/i;
const GONE = /\b(?:was|were) (?:a|an|the)\b[^.]{0,180}\b(?:demolished|destroyed|burn(?:ed|t) down|torn down|dismantled|pulled down)\b|\b(?:no longer (?:exists|stands)|has been demolished|was demolished in|now demolished)\b/i;
const REBUILT = /\b(rebuilt|reconstructed|restored|ruins?|remains|museum)\b/i;

// The day comes from a bot or an old plan, and one odd field may not cost the whole check: what is
// no text is no text, what is no number is no number, and the check says "unknown" about it.
const text = (v) => (typeof v === 'string' ? v : Number.isFinite(v) ? String(v) : '');
const num = (v, missing) => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return Number.isFinite(n) ? n : missing;
};
const listOf = (v) => (Array.isArray(v) ? v : []);

const plain = (s) => text(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Why a stop is not a place to visit, or null.
 * 'transport' | 'shop' | 'service' | 'private' | 'area' | 'event' | 'gone' | 'town' | 'season'. A listed
 * building keeps its place: Antwerp's station and Barcelona's hospital are sights.
 */
export function notAPlace(stop, { town = null, month = null } = {}) {
  const name = text(stop?.name);
  if (town && plain(name) === plain(town)) return 'town';
  const listed = Boolean(stop?.heritage);
  if (TRANSPORT.test(name) || stop?.kind === 'Airport') return 'transport';
  if (!listed && STATION.test(name)) return 'transport';
  if (!listed && SHOP.test(name) && !/\bmuseum\b/i.test(name)) return 'shop';
  if (!listed && SERVICE.test(name) && !/\b(museum|former|old)\b/i.test(name)) return 'service';
  if (SCHOOL.test(name.trim())) return 'service';
  if (AREA.test(name.trim())) return 'area';
  if (HOME.test(name)) return 'private';
  if (EVENT.test(name) && !MARKS_EVENT.test(name)) return 'event';
  const desc = text(stop?.desc);
  if (GONE.test(desc) && !REBUILT.test(desc)) return 'gone';
  // A ski run without snow is a field: December to March, and April only up high (not known here).
  if (stop?.kind === 'Skiing' && month && month > 3 && month < 12) return 'season';
  return null;
}

/** The stable key a repeat is found by: the given id, else the name and the place to 4 decimals. */
export function stopKey(stop) {
  const id = text(stop?.id);
  if (id) return id;
  const at = (v) => (Number.isFinite(v) ? v.toFixed(4) : '');
  return `${plain(stop?.name)}|${at(stop?.lat)}|${at(stop?.lon)}`;
}

/** The party as the clock reads it. */
export function partyPace({ size = 2, kidAges = [], stepFree = false } = {}) {
  // One age that is not in a list is still a child.
  const ages = Array.isArray(kidAges) ? kidAges : [kidAges];
  return { groupSize: num(size, 2), stepFree, smallChild: ages.some((a) => num(a, SMALL_CHILD_AGE) < SMALL_CHILD_AGE) };
}

const placed = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon);
const CROSSES = new Set(['unrouted', 'unreachable', 'detour']);
const LEVEL_RANK = { fail: 0, warn: 1, unknown: 2 };

function timesOf(day, stops, legs, stayMin, homeLegMin, startMin) {
  const given = stops.map((s) => (Number.isFinite(s?.arriveMin) ? s.arriveMin : clockToMin(text(s?.arrive))));
  const dwell = stops.map((s) => (Number.isFinite(s?.dwellMin) ? Math.max(0, s.dwellMin) : DEFAULT_DWELL_MIN));
  if (stops.length && given.every((m) => m != null)) {
    return stops.map((s, i) => ({ arriveMin: given[i], departMin: Number.isFinite(s.departMin) ? s.departMin : given[i] + dwell[i] }));
  }
  return timeDay({
    items: stops, legMin: (i) => legs[i]?.min ?? null, dwellMin: (s) => dwell[stops.indexOf(s)],
    stayLegMin: stayMin, returnLegMin: homeLegMin, startMin,
  }).rows;
}

/**
 * day      { date, startMin, stops: [{ id, name, lat, lon, kind, dwellMin, arriveMin | arrive, departMin,
 *            hours, heritage, desc }], legs: [{ min, km, mode, status }], stay, stayLeg, returnLeg }
 * options  { party: { size, kidAges, stepFree }, endBy, town, otherDays: [[id]], maxLegKm }
 * Everything but `stops` may be left out: a day without times is timed here, a leg without
 * minutes is estimated, a stop without `hours` is "unknown". Odd input never throws.
 */
export function dayCheck(day, options = {}) {
  const stops = listOf(day?.stops).map((s) => s || {});
  const { party = {}, otherDays = [] } = options || {};
  const town = text(options?.town);
  const iso = text(day?.date);
  const pace = partyPace(party || {});
  const key = paceOf(pace);
  const endBy = Number.isFinite(options?.endBy) ? options.endBy : pace.smallChild ? HOME_BY_CHILD_MIN : HOME_BY_MIN;
  const maxLegKm = Number.isFinite(options?.maxLegKm) ? options.maxLegKm : DAY.maxWalkKm[key];
  const startMin = Number.isFinite(day?.startMin) ? day.startMin : DAY_START_MIN;
  const date = dateParts(iso);
  const issues = [];
  const add = (code, level, stop = null, leg = null, data = {}) => issues.push({ code, level, stop, leg, data });

  if (!stops.length) {
    add('empty_day', 'fail');
    return { version: 1, verdict: 'fail', issues, stops: [], endMin: startMin, homeMin: startMin, estimated: false, counts: { fail: 1, warn: 0, unknown: 0 } };
  }

  // Legs: the given one, else an estimate from the coordinates.
  let estimated = false;
  const legOf = (given, a, b) => {
    if (given && Number.isFinite(given.min)) return given;
    estimated = true;
    return estimateLeg(a, b, pace);
  };
  const legs = stops.slice(1).map((s, i) => legOf(day.legs?.[i], stops[i], s));
  const first = stops[0];
  const last = stops[stops.length - 1];
  const stayLeg = day.stay || day.stayLeg ? legOf(day.stayLeg, day.stay, first) : null;
  const returnLeg = day.stay || day.returnLeg ? legOf(day.returnLeg, last, day.stay) : null;
  const rows = timesOf(day, stops, legs, stayLeg?.min || 0, returnLeg?.min || 0, startMin);

  // The stops themselves.
  const seen = new Map();
  const elsewhere = new Map();
  listOf(otherDays).forEach((ids, d) => listOf(ids).forEach((id) => elsewhere.set(text(id), d)));
  const states = stops.map((s, i) => {
    const { arriveMin, departMin } = rows[i];
    if (!placed(s)) add('no_position', 'fail', i);
    const why = notAPlace(s, { town, month: date?.month ?? null });
    if (why) add('not_a_place', 'fail', i, null, { why });
    const k = stopKey(s);
    if (seen.has(k)) add('repeat_same_day', 'fail', i, null, { first: seen.get(k) });
    else seen.set(k, i);
    if (elsewhere.has(k)) add('repeat_other_day', 'warn', i, null, { day: elsewhere.get(k) });
    if (arriveMin < EARLIEST_VISIT_MIN) add('starts_early', 'warn', i, null, { atMin: arriveMin });
    const hours = text(s.hours);
    const state = openFor(hours, iso, arriveMin, departMin);
    if (state === 'open') return { open: 'open', arriveMin, departMin };
    if (state === 'closed_day') {
      add('closed_day', 'fail', i, null, { day: DAY_NAMES[date.weekday], nextOpen: nextOpen(hours, iso) });
      return { open: 'closed', arriveMin, departMin };
    }
    if (state === 'closed_at_time') {
      add('closed_at_time', 'fail', i, null, { open: hoursOn(hours, iso).spans, needMin: departMin - arriveMin });
      return { open: 'closed', arriveMin, departMin };
    }
    if (!hasDoor(s)) return { open: 'always', arriveMin, departMin };
    add('hours_unknown', 'unknown', i, null, { why: !s.hours ? 'none' : date ? 'unreadable' : 'no_date' });
    return { open: 'unknown', arriveMin, departMin };
  });

  // The way between them.
  let footKm = 0;
  const judgeLeg = (leg, index, haveMin) => {
    if (!leg) return;
    const walk = leg.mode !== 'ride' && leg.mode !== 'ferry' && leg.mode !== 'car' && leg.mode !== 'transit';
    const km = num(leg.km, 0);
    if (walk && CROSSES.has(leg.status)) add('leg_unreachable', 'fail', null, index, { status: leg.status });
    if (walk) {
      footKm += km;
      if (km > maxLegKm) add('leg_too_far', 'warn', null, index, { km: Math.round(km * 10) / 10, maxKm: maxLegKm });
    }
    const needMin = walk && km ? Math.round((km / DAY.walkKmh[key]) * 60) : leg.min;
    if (haveMin != null && haveMin + Math.max(LEG_SLACK_MIN, Math.round(needMin * 0.1)) < needMin) {
      add('leg_too_short', 'fail', null, index, { haveMin, needMin, km: Math.round(km * 10) / 10 });
    }
  };
  judgeLeg(stayLeg, null, null);
  rows.slice(1).forEach((r, i) => {
    const haveMin = r.arriveMin - rows[i].departMin;
    if (haveMin < 0) add('out_of_order', 'fail', i + 1, null, { byMin: -haveMin });
    else judgeLeg(legs[i], i, haveMin);
  });
  judgeLeg(returnLeg, null, null);
  const maxDayKm = DAY.maxDayWalkKm[key];
  if (footKm > maxDayKm) add('walk_total', 'warn', null, null, { km: Math.round(footKm * 10) / 10, maxKm: maxDayKm });

  // The day as a whole.
  const endMin = rows[rows.length - 1].departMin;
  const homeMin = endMin + (returnLeg?.min || 0);
  if (homeMin > endBy) {
    let dropLast = 1;
    while (dropLast < stops.length) {
      const s = stops.length - 1 - dropLast;
      const back = day.stay ? estimateLeg(stops[s], day.stay, pace)?.min || 0 : 0;
      if (rows[s].departMin + back <= endBy) break;
      dropLast += 1;
    }
    add('ends_late', 'fail', stops.length - 1, null, { homeMin, endBy, overMin: homeMin - endBy, dropLast: Math.min(dropLast, stops.length) });
  }
  if (rows[0].arriveMin <= 12 * 60 && endMin >= DAY.lunchUntilMin) {
    const eats = rows.slice(1).some((r, i) => {
      const from = rows[i].departMin;
      return from >= DAY.lunchFromMin && from <= DAY.lunchUntilMin && r.arriveMin - from - (legs[i]?.min || 0) >= LUNCH_GAP_MIN;
    });
    if (!eats) add('lunch_late', 'warn');
  }

  const counts = { fail: 0, warn: 0, unknown: 0 };
  issues.forEach((x) => { counts[x.level] += 1; });
  const when = (x) => (x.stop != null ? rows[x.stop].arriveMin : x.leg != null ? rows[x.leg].departMin : endMin);
  issues.sort((a, b) => (LEVEL_RANK[a.level] - LEVEL_RANK[b.level]) || (when(a) - when(b)));
  return {
    version: 1, verdict: counts.fail ? 'fail' : counts.unknown ? 'unsure' : 'ok',
    issues, stops: states, endMin, homeMin, estimated, counts,
  };
}

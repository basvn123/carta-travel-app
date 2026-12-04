/**
 * flowGraph.js, which screen comes next in the trip planner (T653).
 *
 * The planner is a short run of one-question screens, then the planning
 * itself, then an optional run about the days. Which screens a trip gets
 * depends on its answers, mostly on what is already booked:
 *
 *   first     T1103 (G12): a new trip from the Plan opening asks only tell, who,
 *             when and from (firstSetup), is made with its defaults and opens on
 *             its priced trips; the rest of setup and guide refine them there
 *   setup     tell (free text and files, skippable), booked, who, sleep, priority, when, from, way, airports
 *             (when, from and the way there drop out when bookings fix them; airports
 *             only when the way there may fly, T860), then create
 *   guide     persona (how they like to travel; it weighs the trip
 *             finder's places, lib/recommend/persona.js), shape, likes,
 *             weather, reach, around (how they get around on
 *             the trip; not with their own car or a booked rental), avoid,
 *             budget, pick, then how
 *             (owner, plan flow walk 2026-10-30, in place of T863's four
 *             doors: the whole trip at once or the flights first), then
 *             trips: the loader and the priced trips the answers lead to
 *             (TF2, T797), the one screen of the run that is not a question.
 *             The flights first leave the run for their own screen.
 *   plan      G12 L14: the planning engine's own steps (the old wizard's
 *             Where, Stay, Getting, Finish) are folded; every door lands
 *             on a priced trip, so the plan run is the guide alone
 *   days      days?, then the day rhythm, then guide or plan yourself
 *
 * Every function is pure: same settings in, same screen list out. Screen ids
 * are strings: 'booked', 'g:likes', 'p:Where', 'r:pace' and so on.
 */
import { datesFromBookings } from './tripSettings.js';
import { missingEssentials } from '../../lib/plan/seed.js';

export const SETUP = ['tell', 'booked', 'who', 'sleep', 'priority', 'when', 'from', 'way', 'airports'];
/** T860: the ways there that may fly, so the airports in reach are asked. */
export const FLYING_WAYS = ['', 'any', 'plane'];
/** A trip already under way (T675): where the traveller is now and until
 *  when stand in for When and Where from; the way there is behind them. */
export const NOW_SETUP = ['tell', 'booked', 'who', 'sleep', 'priority', 'nowWhere', 'nowUntil'];
// G12: no 'g:persona': the personas follow from the other answers
// (tripSettings tripPersonas), the question is cut.
export const GUIDE = ['g:shape', 'g:likes', 'g:weather', 'g:reach', 'g:around', 'g:avoid', 'g:budget', 'g:pick', 'g:how', 'g:trips'];
/** The help-me-choose screen that answers rather than asks (T797). */
export const TRIPS_SCREEN = 'g:trips';
/** G12 L6: the place lander, a known place's priced found trip (TripFlow phase). */
export const KNOW_SCREEN = 'know';
/**
 * G12 L6 (decision §3.2 S5, S6, S9): where the trips open. With a place
 * named (a place page, typed towns, Saved's hearts) the answers land on that
 * place's priced found trip; with none, on Trips for you.
 */
export function landingOf(settings) {
  return (settings?.places || []).some((p) => p && (p.kind === 'place' || p.kind === 'country')) ? KNOW_SCREEN : TRIPS_SCREEN;
}
// Getting around is asked once (g:around) and the day goal is read from the
// Plan your days moods (tripSettings aroundOf, goalOfGoals): neither is a
// days question of its own any more.
export const RHYTHM_SCREENS = ['r:mornings', 'r:pace', 'r:detail', 'r:food'];
/** T863: the four doors (how much Viantra plans), the trip settings' TRIP_DOORS. */
export const DOORS = ['guide', 'flight', 'know', 'booked'];

/** The setup questions this trip is asked, in order. */
export function setupScreens(s) {
  if (s.kind === 'now') return NOW_SETUP;
  return SETUP.filter((id) => {
    if (id === 'when') return !datesFromBookings(s);
    if (id === 'from' || id === 'way') return !s.booked.flights;
    if (id === 'airports') return !s.booked.flights && FLYING_WAYS.includes(s.way || '');
    return true;
  });
}

/**
 * T1103 (ROADMAP G12, audit P-33): the questions a new trip asks before its
 * first priced trips. Who, when and from are what the prices hang on (the
 * party, the dates, the airport); Tell Viantra can answer all three in one
 * sentence. What is booked, where they sleep, what matters most, the way
 * there and the airports keep their defaults and refine the trips from the
 * trips screen and the trip settings. A trip under way keeps its own run.
 */
export const FIRST_SETUP = ['tell', 'who', 'when', 'from'];

export function firstSetup(s) {
  const all = setupScreens(s);
  return s.kind === 'now' ? all : all.filter((id) => FIRST_SETUP.includes(id));
}

// G12 plan rethink, the question rule (decision §12, owner, binding): "for
// every question, check whether the travel style captures it; if not, keep
// the question". The questions a style holds are the ones it marks with the
// source 'style' (lib/travelStyles STYLE_ANSWERS, plus the way there,
// styleSeed withStyle); SETUP_SKIP and GUIDE_SKIP pass them over. That mark
// is the single source, so no list of held ids is kept here (G12 judge
// round 3: a second list could drift from it).

/** Children counted without an age each: the one party gap that stops the flow (decision §1.3). */
export function kidAgesMissing(s) {
  return s.party.kids > 0 && s.party.kidAges.length < s.party.kids;
}

/**
 * G12 judge round 3: "Show the trips now" may skip every question except
 * the two that stop the flow (decision §1.3, lib/plan/seed missingEssentials):
 * children without ages, and no origin at all. The question screen to go to
 * first ('ages' before 'from', the setup's order), or null when the trip
 * can be made and priced.
 *   opts: { origin, airports } as missingEssentials
 */
export function quickStop(s, opts = {}) {
  const missing = missingEssentials(s, opts);
  if (missing.includes('kidAges')) return 'ages';
  if (missing.includes('from')) return 'from';
  return null;
}

/**
 * The setup a new trip asks after the door (G12 §12). Tell is the door's
 * own line, so it is not a step here (a typed line still opens it). Kid
 * ages follow Who whenever there are children: a style knows how many come,
 * never how old they are. A trip under way keeps its own run.
 */
export function askedSetup(s) {
  if (s.kind === 'now') return NOW_SETUP.filter((id) => id !== 'tell');
  const list = setupScreens(s).filter((id) => id !== 'tell');
  if (s.party.kids > 0) list.splice(list.indexOf('who') + 1, 0, 'ages');
  // K1 (reel tabs v2, checkpoint D1, decision 1 A, owner 2026-12-01): the
  // basics first, so the trips can be shown after From; where you sleep and
  // what matters most move behind them. Which questions are asked, and every
  // skip rule, are unchanged. Way back (B): return `list` as it is.
  return [...list.filter((id) => BASICS.includes(id)), ...list.filter((id) => !BASICS.includes(id))];
}

/** Whether question `id` is still to ask: kid ages while one is missing, else not given by words, a seed pin or the style. */
export function askOpen(s, id) {
  if (id === 'ages') return kidAgesMissing(s);
  return !givenBy(s, id, SETUP_SKIP);
}

/** The next question in `list` after `id` still to ask (stop ends the walk early). */
export function nextAsked(list, id, s, stop = null) {
  let k = nextScreen(list, id);
  while (k && k !== stop && !askOpen(s, k)) k = nextScreen(list, k);
  return k;
}

/**
 * G12 browser pass: the screen after `id` when `resume` holds the mode a
 * quickStop interrupted (the trips were already asked for, by the last
 * question or Show the trips now, and Ages or From stood in the way). Once
 * answered the walk returns to the trips ('create') instead of walking on
 * from the stop's place, which re-asked When, From and the airports after a
 * style switch added children. Without `resume` it is nextAsked.
 */
export function nextAfterAnswer(list, id, s, resume = null) {
  if (resume) return 'create';
  return nextAsked(list, id, s, 'create') || 'create';
}

/**
 * K1 (reel tabs v2, checkpoint D1): the questions come in two groups. The
 * basics are what a price hangs on (what is booked, who, the children's
 * ages, when, from where); after the last of them the trips can be shown.
 * Everything else fine-tunes them: the rest of the setup, then the
 * help-me-choose questions, which TripFlow walks once the trip is made.
 */
export const BASICS = ['booked', 'who', 'ages', 'when', 'from'];

/** Ages keep their place in the count once given, so "3 of 5" does not turn into "3 of 4". */
function counted(s, id) {
  if (id === 'ages') return s.party.kids > 0 && (kidAgesMissing(s) || s.answered.includes('ages'));
  return askOpen(s, id);
}

/** The basics this trip is asked, in the walk's order. Tell leads them when a line was typed (`tell`). */
export function basicsOf(s, { tell = false } = {}) {
  if (s.kind === 'now') return [];
  const list = askedSetup(s).filter((id) => BASICS.includes(id) && counted(s, id));
  return tell ? ['tell', ...list] : list;
}

/** The fine-tune questions: the open setup ones past the basics, then the open help-me-choose ones. */
export function fineOf(s) {
  if (s.kind === 'now') return [];
  return [...askedSetup(s).filter((id) => !BASICS.includes(id) && askOpen(s, id)), ...openGuideQuestions(s)];
}

/** A trip under way has one run and no fork: its open questions, Tell first when typed. */
function nowRun(s, tell) {
  const list = askedSetup(s).filter((id) => askOpen(s, id));
  return tell ? ['tell', ...list] : list;
}

/**
 * Where question `id` stands: { group: 'basics' | 'fine' | 'now', x, n }, or
 * null for a question outside the count (one the style holds, reopened).
 * PlanFlow and TripFlow both call it, so the count is one count.
 */
export function stepCount(s, id, { tell = false } = {}) {
  const groups = s.kind === 'now'
    ? [['now', nowRun(s, tell)]]
    : [['basics', basicsOf(s, { tell })], ['fine', fineOf(s)]];
  for (const [group, list] of groups) {
    const i = list.indexOf(id);
    if (i >= 0) return { group, x: i + 1, n: list.length };
  }
  return null;
}

/**
 * The Create step's count (K1, checkpoint D1): on a trip under way it is the
 * last step of the run and reads as the last question ("On a trip, 7 of 7");
 * null for a new trip, whose Create step stands outside the count.
 */
export function createCount(s, { tell = false } = {}) {
  if (s.kind !== 'now') return null;
  const n = nowRun(s, tell).length;
  return n ? { group: 'now', x: n, n } : null;
}

/**
 * What the foot of question `id` offers:
 *   main    'next' (to nextId), 'show' (the trips), 'flights' (flights first) or 'create'
 *   quiet   'fine' (on the last basic: walk the fine-tune questions first),
 *           'show' (on a fine-tune question: the trips now) or null
 *   group   as stepCount
 * opts: tell; resume (a quickStop interrupted "show": the answer returns to
 * the trips); returnTo (a question reopened from the trips); pickedHow (the
 * answer chosen on g:how, 'flight' opens the flights).
 */
export function footOf(s, id, { tell = false, resume = null, returnTo = null, pickedHow = '' } = {}) {
  const at = stepCount(s, id, { tell });
  const group = at ? at.group : null;
  if (resume || returnTo) return { main: 'show', nextId: null, quiet: null, group };
  const after = (list) => list.slice(list.indexOf(id) + 1).find((k) => k === 'tell' || k.startsWith('g:') || askOpen(s, k)) || null;
  if (group === 'now') {
    const nextId = after(nowRun(s, tell));
    return { main: nextId ? 'next' : 'create', nextId, quiet: null, group };
  }
  if (group === 'basics') {
    const nextId = after(basicsOf(s, { tell }));
    if (nextId) return { main: 'next', nextId, quiet: null, group };
    return { main: 'show', nextId: null, quiet: fineOf(s).length ? 'fine' : null, group };
  }
  if (group === 'fine') {
    const nextId = after(fineOf(s));
    if (nextId) return { main: 'next', nextId, quiet: 'show', group };
    return { main: id === 'g:how' && pickedHow === 'flight' ? 'flights' : 'show', nextId: null, quiet: null, group };
  }
  return { main: 'next', nextId: null, quiet: null, group };
}

/** The first question of the setup still to ask, or null when the style, Explore pins and words hold them all. */
export function firstAsked(s) {
  return askedSetup(s).find((id) => askOpen(s, id)) || null;
}

/**
 * Whether one of these trips is under way today (its start on or before
 * today, its end on or after it). Only then does Start planning ask "a new
 * trip or the one you are on" (G12: skip the choice when nothing is in
 * progress). Dates are ISO days; a trip without both is not under way.
 */
export function tripUnderWay(trips, today) {
  return (trips || []).some((x) => x && x.start && x.end && x.start <= today && x.end >= today);
}

/** Whether the engine's steps follow the door. With stays booked the places
 *  are known, so the engine goes straight to the stays whatever the door. */
export function hasDoors(s) {
  return !s.booked.stays;
}

/**
 * The help-me-choose screens, the questions then the trips. Reach is moot
 * when flights are booked (they decide where the trip starts). T859: with
 * places named, the questions that choose where are moot too: the weather
 * and how far, and with a town named also what they like (the towns are
 * chosen). How the trip moves, what to avoid and the budget stay.
 */
export const WHERE_QUESTIONS = ['g:weather', 'g:reach'];
/** T874: the ways there that answer "how far" already (no flying). */
export const OVERLAND_WAYS = ['train', 'car'];
/**
 * No flying on this trip (owner, plan flow walk 2026-10-30: "travel by car,
 * then no questions with flights"): the way there is the train or the car,
 * or How far was answered "No flying". Every flight question and flight row
 * asks this one door.
 */
export function noFlying(s) {
  return OVERLAND_WAYS.includes(s.way || '') || s.guide?.reach === 'overland';
}

export function guideScreens(s) {
  const places = Array.isArray(s.places) ? s.places : [];
  const town = places.some((p) => p.kind === 'place');
  return GUIDE.filter((id) => {
    // Whole trip or flights first is moot without flying: the whole trip.
    if (id === 'g:how' && noFlying(s)) return false;
    // Getting around is answered by driving their own car there, or a
    // rental car already booked.
    if (id === 'g:around' && (s.way === 'car' || s.booked.car)) return false;
    if (id === 'g:reach' && s.booked.flights) return false;
    // T874: a train or car way there has said "no flying"; asking how far
    // to fly would ask it twice (and could contradict it).
    if (id === 'g:reach' && OVERLAND_WAYS.includes(s.way || '')) return false;
    if (places.length && WHERE_QUESTIONS.includes(id)) return false;
    // G12 §12: the shape is not asked once the place is known (Viantra
    // orders and sizes the named places, decision §3.2 S5/S6).
    if (places.length && id === 'g:shape') return false;
    if (town && id === 'g:likes') return false;
    return true;
  });
}

/** The help-me-choose questions alone, for the "3 of 7" position. */
export function guideQuestions(s) {
  return guideScreens(s).filter((id) => id !== TRIPS_SCREEN);
}

/** Everything after the trip home: the guide, when chosen. G12 L14: the
 *  engine's steps that followed it are folded (a door lands on a trip). */
export function planScreens(s, door = 'know') {
  const d = hasDoors(s) ? door : 'know';
  return d === 'guide' ? guideScreens(s) : [];
}

/** The days run: the question, the rhythm (answered ones skipped unless
 *  `all`), and the choice between Viantra planning and planning yourself. */
export function dayScreens(s, { all = false } = {}) {
  const rhythm = RHYTHM_SCREENS.filter((id) => all || !s.answered.includes(id));
  return ['daysAsk', ...rhythm, 'daysHow'];
}

/** The whole run for one trip and door, start to finish. */
export function fullFlow(s, door = 'know') {
  return [...setupScreens(s), 'create', 'tripHome', ...planScreens(s, door), ...dayScreens(s)];
}

/**
 * The sources the setup passes over (G12 plan rethink, decision §12): the
 * words, and what the page the trip was opened from fixed ('seed', a
 * PlanSeed pin). What Explore prefilled ('explore') is still asked, so one
 * tap confirms it; what the style gave is skipped by the guide walk
 * (GUIDE_SKIP) and, G12 B3, by the setup per the question rule (Who, the
 * bed, what matters most and the way there, when a style holds them).
 */
export const SETUP_SKIP = Object.freeze(['words', 'seed', 'style']);

/**
 * The screen Continue goes to after `id` (owner, plan flow walk 2026-10-30:
 * "Continue always goes to the next question"). Only a question the Tell
 * sentence answered, and not yet seen on its own screen, is passed over; a
 * question the traveller answered on its screen is never jumped, so going
 * back and on walks the questions in order. `stop` ends the walk early (the
 * create screen, the trips) even when it carries an answer.
 */
export function continueTo(list, id, s, stop = null, skip = SETUP_SKIP) {
  let k = nextScreen(list, id);
  while (k && k !== stop && givenBy(s, k, skip)) k = nextScreen(list, k);
  return k;
}

/** Whether question `id` was answered by one of `from` ('words', 'style'). */
export function givenBy(s, id, from) {
  return s.answered.includes(id) && from.includes(s.sources?.[id]);
}

/**
 * The help-me-choose walk passes over what the traveller's travel style
 * answered (lib/travelStyles.js) as well as Tell Viantra's words: the style is
 * their own earlier answer, shown on the trip's settings and one tap from
 * changing there. The Who screen of the setup is not passed over: it is
 * where the style is chosen for this trip.
 */
export const GUIDE_SKIP = ['words', 'style', 'seed'];

/** The first guide screen still open for this trip (the trips when none is). */
export function firstOpenGuide(s) {
  const list = guideScreens(s);
  return list.find((id) => id === TRIPS_SCREEN || !givenBy(s, id, GUIDE_SKIP)) || TRIPS_SCREEN;
}

/**
 * Where the guide walk opens: its first open question, or, when every one
 * is answered, where the trips land (G12 judge round 3: a known place opens
 * its found trip, landingOf, not the list).
 */
export function openingGuide(s) {
  const f = firstOpenGuide(s);
  return f === TRIPS_SCREEN ? landingOf(s) : f;
}

/** The guide questions still open (not given by words or the style). */
export function openGuideQuestions(s) {
  return guideQuestions(s).filter((id) => !givenBy(s, id, GUIDE_SKIP));
}

/** The screen after `id` in `list`, or null at the end. */
export function nextScreen(list, id) {
  const i = list.indexOf(id);
  return i >= 0 && i < list.length - 1 ? list[i + 1] : null;
}

/** The screen before `id` in `list`, or null at the start. */
export function prevScreen(list, id) {
  const i = list.indexOf(id);
  return i > 0 ? list[i - 1] : null;
}

/** Where `id` sits in `list`, for the step dots. */
export function progressOf(list, id) {
  const i = list.indexOf(id);
  return { index: i < 0 ? 0 : i, total: list.length };
}

/** The first setup question not answered yet, or 'create' when all are. */
export function firstOpenSetup(s) {
  return setupScreens(s).find((id) => id !== 'tell' && !s.answered.includes(id)) || 'create';
}

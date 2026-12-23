/**
 * tripSettings.js, every answer the planner asks for, in one place (T653).
 *
 * The new trip planner asks its questions one at a time (what is booked, who
 * is going, what matters most, when, from where, the help-me-choose answers,
 * the day rhythm) and keeps every answer here, so the gear icon can show them
 * all and change any of them later. Two answers are NOT stored here: where you
 * sleep and how you spend a day live in the app-wide choices (stay_tier and
 * lifestyle), because Explore and every price in the app read those too. The
 * settings sheet edits them in place rather than keeping a second copy.
 *
 * The planning engine (GuidedTripWizard and its steps) still reads the
 * plannerStore draft it always read. `draftPatch` writes the settings into
 * that draft, and `fromDraft` reads an older draft back, so a trip half
 * planned in the old wizard opens in the new flow with its answers kept.
 *
 * Plain JS with no React and no browser globals, so node tests can hold it.
 */

import SLOTS from '../../../config/slots.json' with { type: 'json' };
import RECOMMEND from '../../../config/recommend.json' with { type: 'json' };
import { isOn } from '../../lib/flags.js';
import { rule } from '../../lib/price/config.js';
import { exactWindow, monthsByNext } from '../../lib/tripDates.js';
import { QUIET, SIZES, TRADEOFF_DEFAULTS, derivePersonas } from '../../lib/travelStyles.js';
import { NO_FLIGHT_PREFS } from '../../lib/flights/flights.js';

const wholeWhen = (w) => (w.mode === 'exact' ? exactWindow(w) : w);

export const SETTINGS_VERSION = 1;

/** What can already be booked. "Nothing" is the absence of all four. */
export const BOOKED_KEYS = ['flights', 'stays', 'car', 'tickets'];

/** Who is going, as the first answer on the Who screen. Each one sets the
 *  party counts it implies; the steppers then change them. */
export const PARTY_KINDS = {
  solo: { adults: 1, kids: 0 },
  couple: { adults: 2, kids: 0 },
  friends: { adults: 4, kids: 0 },
  family: { adults: 2, kids: 2 },
  group: { adults: 6, kids: 0 },
};

/** What matters most. Sets how flights, stays and suggestions are ranked. */
export const PRIORITIES = ['price', 'balance', 'comfort'];

/** How the dates are known. */
export const WHEN_MODES = ['exact', 'months', 'any', 'unsure'];

/** The help-me-choose answers. `likes` are countryMatch TRIP_TYPES keys. */
export const TRIP_SHAPES = ['one', 'towns', 'road', 'countries', 'oneway'];
export const LIKES = ['beach', 'hiking', 'lakes', 'culture', 'city', 'food', 'nightlife', 'hidden', 'cycling', 'ski', 'wellness', 'islands'];
export const WEATHER = ['warm', 'mild', 'snow', 'any'];
export const REACH = ['short', 'any', 'overland'];
export const AVOID = ['crowds', 'transfers', 'car', 'heat'];
/** How a budget binds (G12 plan rethink): a guide, a ceiling, or a friends group's band. */
export const BUDGET_MODES = ['soft', 'cap', 'band'];
/**
 * How the traveller gets around on the trip itself (owner, plan flow walk
 * 2026-10-30): public transport, taxis, a hire car, or whatever fits. It
 * reaches the scoring (no car marks down places that need one, lib/match.js)
 * and the pricing (lib/recommend/candidates.js transportFor).
 */
export const AROUND = ['public', 'taxi', 'car', 'mix'];
/** How the traveller likes to travel, the persona (owner, 2026-10-30;
 *  config recommend.json persona, lib/recommend/persona.js). */
export const PERSONA_IDS = [...RECOMMEND.persona.ids];

/** The persona answer (T891): `personas` up to three ids ("mix" only
 *  alone), `personaMost` one of them or '', `persona` the lead one. */
export function personasOfRaw(g = {}) {
  const raw = Array.isArray(g.personas) ? g.personas : (g.persona ? [g.persona] : []);
  let personas = [...new Set(raw.filter((p) => PERSONA_IDS.includes(p)))];
  if (personas.length > 1) personas = personas.filter((p) => p !== 'mix');
  personas = personas.slice(0, 3);
  const personaMost = personas.length > 1 && personas.includes(g.personaMost) ? g.personaMost : '';
  return { personas, personaMost, persona: personaMost || personas[0] || '' };
}
/** T860: how they want to get there (the app's transport modes the question offers). */
export const WAYS = ['any', 'plane', 'train', 'car'];
/** T863: how much Viantra plans, the four doors: the whole trip, the flight
 *  first, a place the traveller knows, or around what they booked. */
export const TRIP_DOORS = ['guide', 'flight', 'know', 'booked'];
/** Question 7 (T796): the price lines Viantra may pick, from config/slots.json
 *  (every pickable slot that is live). The default is all of them. */
export const PICKABLE = SLOTS.slots.filter((r) => r.pickable && r.status === 'live').map((r) => r.id);
/** The day rhythm, asked after the trip is planned. */
export const RHYTHM = {
  mornings: ['early', 'slow', 'onthego'],
  pace: ['packed', 'balanced', 'slow'],
  detail: ['hour', 'parts', 'list'],
  goal: ['culture', 'relax', 'outdoors', 'food'],
  food: ['street', 'local', 'fine', 'cook'],
  around: ['walk', 'transit', 'taxi', 'car'],
  steps: [5000, 10000, 15000, 20000],
  // T896: what the days should hold more of (the plan-day moods) and what to
  // keep in mind, on the one Plan your days screen.
  goals: ['sights', 'beach', 'nature', 'food', 'museums', 'nightlife', 'shopping'],
  keep: ['walk', 'rest', 'cheap', 'events'],
};

export const VISIBILITY = ['private', 'friends', 'link'];

const clampInt = (v, lo, hi, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const someOf = (v, list) => (Array.isArray(v) ? [...new Set(v.filter((x) => list.includes(x)))] : []);
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** A fresh trip: nothing answered yet. `answered` lists the questions the
 *  traveller has actually given (or accepted) an answer to, so a default is
 *  never mistaken for a choice. */
export function defaultSettings() {
  return {
    version: SETTINGS_VERSION,
    answered: [],
    booked: { flights: false, stays: false, car: false, tickets: false },
    party: { kind: 'couple', adults: 2, kids: 0, kidAges: [], babies: 0, slowWalkers: false },
    priority: 'balance',
    when: { mode: 'exact', start: '', end: '', months: [], nights: 7 },
    from: null,
    way: '',
    guide: { shapes: [], shape: '', likes: [], weather: '', reach: '', around: '', persona: '', personas: [], personaMost: '', size: '', quiet: '', avoid: [], budget: { kind: 'total', per: 'person', mode: 'soft', eur: 0 }, pick: [...PICKABLE] },
    rhythm: { mornings: '', pace: '', detail: '', goal: '', food: '', around: '', steps: 0, goals: [], keep: [] },
    trip: { name: '', visibility: 'private', cover: '', created: 0, buddies: [] },
    note: '',
    imports: [],
    daysHow: '',
    // T675 (row T659-a): a trip already under way ('now') asks where the
    // traveller is and until when, instead of When and Where from.
    kind: 'new',
    now: null,
    // T859: the places the traveller named (Tell Viantra's words), countries
    // and towns: [{ kind: 'country' | 'place', id, name, iso2, country }].
    places: [],
    // G12 L12 (plan again, somewhere new): countries the traveller has been,
    // which the finder puts after new ones, and their own logged spend on the
    // trip they plan from: a reference line only (decision 0013), never a
    // budget and never counted in a total.
    avoidIso2: [],
    spendRef: null,
    // G12 R5: the past trip planned again from, by shape, for its row.
    pastRef: null,
    // T857 (row T856-c): where each answer came from, by question id:
    // 'words' (Tell Viantra's sentence) or 'screen'. An id with no entry was
    // given on its screen, as every answer was before T857.
    sources: {},
    // T863: the door this trip was planned through ('' until one is chosen).
    door: '',
    // The travel style this trip was started from (lib/travelStyles.js), or
    // '' for a trip planned before styles. Its answers carry sources 'style'.
    style: '',
    // G12: what the style would give up to save money ({ early, stops,
    // hostel }, lib/travelStyles.js TRADEOFF_DEFAULTS), or null for a trip
    // with no style. Read through tradeoffsOf, never directly.
    tradeoffs: null,
  };
}

// 'style': given by the traveller's active travel style when the trip was
// started (lib/travelStyles.js seedTripSettings), passed over like 'words'.
// G12 plan rethink (decision §4, §6): 'explore', prefilled from Explore's
// Settings the traveller set (When, length, Start), still asked so one tap
// confirms it; 'seed', fixed by the page the trip was opened from (a
// PlanSeed pin, lib/plan/seed.js), never asked again; 'trip', changed for
// this trip only while the style is held (styleSeed.holdForTrip), the
// traveller's own like 'screen'.
export const ANSWER_SOURCES = ['words', 'screen', 'style', 'explore', 'seed', 'trip'];
const SOURCES = ANSWER_SOURCES;
/** The sources that are the traveller's own choice on a screen: the words never overwrite them. */
const OWN_SOURCES = ['screen', 'trip'];
const PLACE_KINDS = ['country', 'place'];
/** A named place made safe, or null. */
function namedPlace(p) {
  if (!p || typeof p !== 'object' || !PLACE_KINDS.includes(p.kind) || !p.id) return null;
  return {
    kind: p.kind,
    id: String(p.id).slice(0, 80),
    name: String(p.name || '').slice(0, 80),
    iso2: String(p.iso2 || (p.kind === 'country' ? p.id : '')).slice(0, 2).toUpperCase(),
    country: String(p.country || '').slice(0, 80),
  };
}

/** A picked place ({ name, lat, lng, countryCode }) made safe, or null. */
function placeOf(p) {
  return p && typeof p === 'object' && Number.isFinite(Number(p.lat))
    ? { name: String(p.name || ''), lat: Number(p.lat), lng: Number(p.lng ?? p.lon), countryCode: String(p.countryCode || '') }
    : null;
}

/**
 * The budget made safe (owner, plan flow walk 2026-10-30: "a family wants
 * the total, students per person"). `eur` stays the figure a person, the
 * one every check compares (budgetCheck, rank.budgetOf); `per` says how the
 * traveller gave it, and for the group `groupEur` keeps their own total, so
 * `eur` follows the party when it changes and the total reads back as typed.
 */
function budgetOfRaw(b, people) {
  const kind = b?.kind === 'total' ? 'total' : 'day';
  const per = kind === 'total' && b?.per === 'group' ? 'group' : 'person';
  // G12 plan rethink (decision §3.4): a ceiling ('cap') or a guide ('soft',
  // as every budget was before); 'band' is a friends group's private band.
  const mode = BUDGET_MODES.includes(b?.mode) ? b.mode : 'soft';
  const groupEur = per === 'group' ? clampInt(b?.groupEur, 0, 100000 * 20, 0) : 0;
  if (per === 'group' && groupEur > 0) {
    return { kind, per, mode, groupEur, eur: Math.round(groupEur / Math.max(1, people)) };
  }
  return { kind, per: 'person', mode, eur: clampInt(b?.eur, 0, 100000, 0) };
}

/** Any stored object made safe: unknown keys dropped, every value checked. */
export function normalizeSettings(raw) {
  const d = defaultSettings();
  if (!raw || typeof raw !== 'object') return d;
  const b = raw.booked || {};
  const p = raw.party || {};
  const w = raw.when || {};
  const g = raw.guide || {};
  const shapes = someOf(Array.isArray(g.shapes) ? g.shapes : (g.shape ? [g.shape] : []), TRIP_SHAPES);
  const r = raw.rhythm || {};
  const tr = raw.trip || {};
  const adults = clampInt(p.adults, 1, 20, d.party.adults);
  const kids = clampInt(p.kids, 0, 19, 0);
  const kidAges = Array.isArray(p.kidAges)
    ? p.kidAges.slice(0, kids).map((a) => clampInt(a, 3, 11, 7))
    : [];
  return {
    version: SETTINGS_VERSION,
    answered: Array.isArray(raw.answered) ? [...new Set(raw.answered.filter((x) => typeof x === 'string'))] : [],
    booked: Object.fromEntries(BOOKED_KEYS.map((k) => [k, Boolean(b[k])])),
    party: {
      kind: oneOf(p.kind, Object.keys(PARTY_KINDS), d.party.kind),
      adults,
      kids,
      kidAges,
      // E2 (G-9): one baby cap for every screen, config party.limits; before it was 10 here.
      babies: clampInt(p.babies, 0, isOn('E2') ? rule('party.limits').max_babies : 10, 0),
      slowWalkers: Boolean(p.slowWalkers),
    },
    priority: oneOf(raw.priority, PRIORITIES, d.priority),
    // T815: two dates are made whole (an end on or before the start is
    // dropped, the nights follow the dates).
    when: wholeWhen({
      mode: oneOf(w.mode, WHEN_MODES, d.when.mode),
      start: isDate(w.start) ? w.start : '',
      end: isDate(w.end) ? w.end : '',
      months: Array.isArray(w.months) ? [...new Set(w.months.map(Number).filter((m) => m >= 1 && m <= 12))].sort((a, x) => a - x) : [],
      nights: clampInt(w.nights, 1, 60, d.when.nights),
    }),
    from: placeOf(raw.from),
    way: oneOf(raw.way, WAYS, ''),
    kind: raw.kind === 'now' ? 'now' : 'new',
    now: placeOf(raw.now),
    guide: {
      // T753: several shapes, or none for no preference. `shape` stays the
      // one shape when exactly one is picked, for readers of the old field.
      shapes,
      shape: shapes.length === 1 ? shapes[0] : '',
      likes: someOf(g.likes, LIKES).slice(0, 3),
      weather: oneOf(g.weather, WEATHER, ''),
      reach: oneOf(g.reach, REACH, ''),
      around: oneOf(g.around, AROUND, ''),
      // T891: up to three personas, one maybe "most you"; `persona` stays
      // the lead one for readers of the old field (a trip saved before
      // holds only it).
      ...personasOfRaw(g),
      avoid: someOf(g.avoid, AVOID),
      // G12: the kind of place and its feel, from the travel style (the
      // planner has no question for them); they feed the personas only.
      size: oneOf(g.size, SIZES, ''),
      quiet: oneOf(g.quiet, QUIET, ''),
      budget: budgetOfRaw(g.budget, adults + kids),
      // T796: what Viantra picks; a slot left out is the traveller's to choose.
      pick: Array.isArray(g.pick) ? someOf(g.pick, PICKABLE) : [...PICKABLE],
      // T868: the T803 levers are gone; a saved settings.guide.levers is dropped here.
    },
    rhythm: {
      mornings: oneOf(r.mornings, RHYTHM.mornings, ''),
      pace: oneOf(r.pace, RHYTHM.pace, ''),
      detail: oneOf(r.detail, RHYTHM.detail, ''),
      goal: oneOf(r.goal, RHYTHM.goal, ''),
      food: oneOf(r.food, RHYTHM.food, ''),
      around: oneOf(r.around, RHYTHM.around, ''),
      steps: RHYTHM.steps.includes(Number(r.steps)) ? Number(r.steps) : 0,
      goals: someOf(r.goals, RHYTHM.goals),
      keep: someOf(r.keep, RHYTHM.keep),
    },
    trip: {
      name: String(tr.name || '').slice(0, 80),
      visibility: oneOf(tr.visibility, VISIBILITY, 'private'),
      cover: String(tr.cover || ''),
      created: Number(tr.created) > 0 ? Number(tr.created) : 0,
      // Who else is going, by first name (the crew the costs are split by);
      // the invite link goes out once the trip is saved to an account.
      buddies: Array.isArray(tr.buddies)
        ? tr.buddies.map((n) => String(n || '').trim().slice(0, 40)).filter(Boolean).slice(0, 19)
        : [],
    },
    note: String(raw.note || '').slice(0, 600),
    daysHow: oneOf(raw.daysHow, ['carta', 'bot', 'self'], ''),
    imports: Array.isArray(raw.imports) ? raw.imports.slice(0, 20).map(normalizeImport).filter(Boolean) : [],
    places: Array.isArray(raw.places)
      ? raw.places.map(namedPlace).filter(Boolean).filter((p, i, a) => a.findIndex((x) => x.kind === p.kind && x.id === p.id) === i).slice(0, 6)
      : [],
    sources: raw.sources && typeof raw.sources === 'object'
      ? Object.fromEntries(Object.entries(raw.sources).filter(([k, v]) => typeof k === 'string' && SOURCES.includes(v)))
      : {},
    avoidIso2: Array.isArray(raw.avoidIso2)
      ? [...new Set(raw.avoidIso2.map((c) => String(c || '').toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)))].slice(0, 60)
      : [],
    spendRef: spendRefRaw(raw.spendRef),
    pastRef: raw.pastRef && ['one', 'towns'].includes(raw.pastRef.shape)
      ? { shape: raw.pastRef.shape, label: String(raw.pastRef.label || '').slice(0, 80), year: clampInt(raw.pastRef.year, 0, 2200, 0) }
      : null,
    door: oneOf(raw.door, TRIP_DOORS, ''),
    style: typeof raw.style === 'string' ? raw.style.slice(0, 24) : '',
    tradeoffs: tradeoffsRaw(raw.tradeoffs),
  };
}

/** G12 L12: own logged spend as { eurPP, nights, planId, label, year }, or null. */
function spendRefRaw(r) {
  if (!r || typeof r !== 'object' || !(Number(r.eurPP) > 0)) return null;
  return {
    eurPP: Math.round(Number(r.eurPP)),
    nights: clampInt(r.nights, 1, 60, 1),
    planId: r.planId ? String(r.planId).slice(0, 64) : null,
    label: String(r.label || '').slice(0, 80),
    year: clampInt(r.year, 0, 2200, 0),
  };
}

/** Three booleans or null; anything else is no answer. */
function tradeoffsRaw(t) {
  if (!t || typeof t !== 'object') return null;
  return { early: Boolean(t.early), stops: Boolean(t.stops), hostel: Boolean(t.hostel) };
}

const IMPORT_KINDS = ['flight_out', 'flight_home', 'flight', 'stay', 'car', 'transfer', 'activity', 'other'];

/** One booking read from an uploaded file (parse-booking), kept so the
 *  planning steps can fill what it states. Only what the file printed. */
function normalizeImport(b) {
  if (!b || typeof b !== 'object' || !IMPORT_KINDS.includes(b.kind)) return null;
  // null and '' are "not printed", never a price of 0.
  const eur = b.eur == null || b.eur === '' ? NaN : Number(b.eur);
  return {
    kind: b.kind,
    title: String(b.title || '').slice(0, 120),
    city: String(b.city || '').slice(0, 80),
    date: isDate(b.date) ? b.date : '',
    eur: Number.isFinite(eur) && eur >= 0 ? Math.round(eur * 100) / 100 : null,
    code: String(b.code || '').slice(0, 40),
    link: /^https:\/\//.test(String(b.link || '')) ? String(b.link) : '',
    // G12: a row the typed words made (parseTrip saidImports), replaced as
    // the words change; a file's rows carry no mark.
    ...(b.said ? { said: true } : {}),
  };
}

/**
 * What uploaded bookings say about the trip: which kinds are booked, and the
 * first and last dates printed. The caller merges it into the settings; a
 * field the traveller already answered is never overwritten here.
 */
export function fromImports(s, list) {
  const items = (list || []).map(normalizeImport).filter(Boolean);
  const kinds = new Set(items.map((b) => b.kind));
  const booked = { ...s.booked };
  if (kinds.has('flight') || kinds.has('flight_out') || kinds.has('flight_home')) booked.flights = true;
  if (kinds.has('stay')) booked.stays = true;
  if (kinds.has('car')) booked.car = true;
  if (kinds.has('activity')) booked.tickets = true;
  const dates = items.map((b) => b.date).filter(Boolean).sort();
  const when = !s.answered.includes('when') && dates.length
    // T815: one booked date keeps the old end only when it still comes
    // after it; the nights follow the dates (exactWindow in normalize).
    ? { ...s.when, mode: 'exact', start: dates[0], end: dates.length > 1 ? dates[dates.length - 1] : s.when.end }
    : s.when;
  return normalizeSettings({ ...s, booked, when, imports: [...s.imports, ...items].slice(0, 20) });
}

/** True when nothing is booked yet. */
export const nothingBooked = (s) => !BOOKED_KEYS.some((k) => s.booked[k]);

/** Whether the dates are fixed by what is booked. Flights and stays both
 *  carry dates, so the When question is not asked a second time. */
export const datesFromBookings = (s) => s.booked.flights || s.booked.stays;

/** The party size that prices are multiplied by (babies travel free). */
export const partySize = (s) => s.party.adults + s.party.kids;

/**
 * Mark a question as answered (returns a new settings object), and where the
 * answer came from: 'screen' (its own screen, the default) or 'words' (Tell
 * Viantra's sentence, T857). Returns `s` itself when nothing changes.
 */
export function markAnswered(s, id, from = 'screen') {
  const has = s.answered.includes(id);
  const was = s.sources?.[id] || 'screen';
  if (has && was === from) return s;
  const sources = { ...(s.sources || {}) };
  if (from === 'screen') delete sources[id]; else sources[id] = from;
  return { ...s, answered: has ? s.answered : [...s.answered, id], sources };
}

/** The answers the traveller gave on a screen (or changed for this trip), not through the words. */
export function screenGiven(s) {
  return (s?.answered || []).filter((id) => OWN_SOURCES.includes(s.sources?.[id] || 'screen'));
}

/** Apply a patch, normalize, and mark the question answered. */
export function answer(s, id, patch) {
  const next = markAnswered(normalizeSettings({ ...s, ...patch }), id);
  return PERSONA_INPUTS.includes(id) ? withTripPersonas(next) : next;
}

/**
 * G12: the persona question is cut (owner: the style knows); a trip's
 * personas follow from its own answers, as a style's do (travelStyles
 * derivePersonas): the shapes, the likes and the pace asked here, the kind
 * of place and its feel from the style. The trip finder still ranks by
 * them (lib/recommend/persona.js). No lean at all is no persona, as an
 * unanswered question always was ('mix' weighs nothing).
 */
export const PERSONA_INPUTS = ['g:shape', 'g:likes', 'r:pace'];
export function tripPersonas(s) {
  const g = s.guide || {};
  const p = derivePersonas({ shapes: g.shapes, likes: g.likes, size: g.size, quiet: g.quiet }, { pace: s.rhythm?.pace });
  return p.length === 1 && p[0] === 'mix' ? [] : p;
}
export function withTripPersonas(s) {
  const personas = tripPersonas(s);
  return { ...s, guide: { ...s.guide, personas, personaMost: '', persona: personas[0] || '' } };
}

/** Picking a party kind sets the counts it implies, keeping ages that still fit. */
export function withPartyKind(s, kind) {
  const base = PARTY_KINDS[kind] || PARTY_KINDS.couple;
  return normalizeSettings({
    ...s,
    party: { ...s.party, kind, adults: base.adults, kids: base.kids, kidAges: s.party.kidAges.slice(0, base.kids) },
  });
}

// ---- What the settings mean downstream ----

/** The Where quiz's spend answer, from what matters most. */
export const spendFor = (s) => ({ price: 'budget', comfort: 'luxury' }[s.priority] || 'standard');

/**
 * What this trip would give up to save money (G12), or null for a trip with
 * no travel style, which keeps the rules it had before styles. The style's
 * trade-offs hold while what matters most is still the style's answer; once
 * the traveller answers it on its own screen, that priority's defaults
 * apply, as picking a priority in the Style Studio resets them.
 */
export function tradeoffsOf(s) {
  if (!s?.style) return null;
  const own = s.answered?.includes('priority') && s.sources?.priority !== 'style';
  if (!own && s.tradeoffs) return s.tradeoffs;
  return { ...(TRADEOFF_DEFAULTS[s.priority] || TRADEOFF_DEFAULTS.balance) };
}

/**
 * How flights are ordered (`sort`, lib/flights/flights.js rankFlights) and
 * how many changes a flight may have (`maxStops`). With a style: no change
 * of planes is direct only; one is fine, up to two when price comes first,
 * else one. Without one, the priority alone, as before.
 */
export function flightRanking(s) {
  const sort = { price: 'price', comfort: 'comfort' }[s.priority] || 'balanced';
  const t = tradeoffsOf(s);
  if (t) return { sort, maxStops: !t.stops ? 0 : s.priority === 'price' ? 2 : 1 };
  return { sort, maxStops: { price: 2, comfort: 0 }[s.priority] ?? 1 };
}

/**
 * The trip's flight preferences (lib/flights/flights.js fitsPrefs) a new
 * trip starts with: with a style, no flight before 07:00 unless an early
 * flight is fine, direct only when a change is not, and at most
 * flightRanking's stops otherwise. Without one, every flight, as before.
 * The traveller changes them on Change flight like any other preference.
 */
export const EARLY_FLIGHT_HOUR = 7;
export function flightPrefsFor(s) {
  const t = tradeoffsOf(s);
  if (!t) return { ...NO_FLIGHT_PREFS };
  const { maxStops } = flightRanking(s);
  return {
    ...NO_FLIGHT_PREFS,
    direct: maxStops === 0,
    after: t.early ? 0 : EARLY_FLIGHT_HOUR,
    ...(maxStops > 0 ? { maxStops } : {}),
  };
}

/** The flight half of a priced trip's state (lib/price/trip.js): one call,
 *  so the wizard's estimate, the trip finder and the planned trip pick the
 *  same flight. */
export function flightStateOf(s) {
  return { flightRank: flightRanking(s).sort, flightPrefs: flightPrefsFor(s) };
}

/** The help-me-choose answers as the Where quiz's answer shape, which is what
 *  countryMatch.matchCountries ranks on. `spend` is the quiz's budget,
 *  standard or luxury; spendFor(s) reads it from what matters most. */
export function quizAnswers(s, spend = 'standard') {
  const g = s.guide;
  // A family keeps its family type: the match takes three types, so with
  // three likes the third like gives way rather than the children.
  const family = s.party.kind === 'family' && !g.likes.includes('family');
  const types = g.likes.slice(0, family ? 2 : g.likes.length);
  if (family) types.push('family');
  if (g.weather === 'snow' && !types.includes('ski')) types.push('ski');
  // No car is one rule with the trip finder's (recommend/prefs.js noCar):
  // getting around by public transport or taxis is no car too.
  const noCar = g.avoid.includes('car') || g.around === 'public' || g.around === 'taxi';
  const around = g.reach === 'overland' ? 'trainonly' : (noCar ? 'flytrain' : 'any');
  // Any moving shape means moving; only one place means a base; otherwise
  // a few stops (T753: the shapes are several now).
  const shapes = g.shapes || [];
  const pace = !shapes.length ? ''
    : shapes.some((x) => x === 'road' || x === 'countries' || x === 'oneway') ? 'moving'
      : shapes.every((x) => x === 'one') ? 'base' : 'fewstops';
  const avoid = [];
  if (g.avoid.includes('crowds')) avoid.push('crowds');
  if (g.avoid.includes('heat') || g.weather === 'mild') avoid.push('heat');
  if (noCar) avoid.push('car');
  if (g.avoid.includes('transfers')) avoid.push('longdays');
  // The Where quiz folds into its summary and shows its matches only when
  // every one of its questions has an answer. A question this flow did not
  // ask (reach behind booked flights, a skipped shape) takes the answer that
  // narrows least, so the matches are never held back by it.
  return {
    types: types.slice(0, 3),
    typesDone: types.length > 0,
    spend,
    around,
    distance: g.reach === 'short' ? 'short' : 'anywhere',
    pace: pace || 'fewstops',
    avoid,
  };
}

/**
 * How the traveller gets around on the days. Two questions used to ask it
 * (the guide's "How will you get around there?" and the day rhythm's "How do
 * you get around?", with different answers); the guide's is now the one asked
 * and the rhythm's stays only as a fallback for older trips.
 */
const AROUND_TO_RHYTHM = { public: 'transit', taxi: 'taxi', car: 'car', mix: 'transit' };
const STEPS_BY_AROUND = { walk: 15000, transit: 10000, taxi: 5000, car: 5000 };
export function aroundOf(s) {
  // The guide's answer wins: it is the one still asked and shown. An older
  // trip's own day answer counts only while the guide has none.
  return AROUND_TO_RHYTHM[s.guide?.around] || s.rhythm?.around || '';
}

/** The one day goal the older single question gave, read from the moods the
 *  Plan your days screen now asks (it marked r:goal answered but wrote only
 *  goals, so the AI day plan's vibe fell back to a mix). */
export function goalOfGoals(goals = []) {
  if (!goals?.length) return '';
  const g = goals[0];
  if (g === 'museums' || g === 'sights') return 'culture';
  if (g === 'nature' || g === 'beach') return g === 'beach' ? 'relax' : 'outdoors';
  if (g === 'food') return 'food';
  return '';
}

/** The day rhythm as the day planner's prefs. Unanswered stays undefined so
 *  the day planner keeps its own default. */
export function dayPrefs(s) {
  const r = s.rhythm;
  const startMin = { early: 8 * 60, onthego: 9 * 60 + 30, slow: 11 * 60 }[r.mornings];
  const pace = { packed: 'packed', balanced: 'balanced', slow: 'relaxed' }[r.pace];
  const steps = r.steps || STEPS_BY_AROUND[aroundOf(s)];
  return {
    dayStartMin: startMin,
    pace,
    detail: r.detail || undefined,
    steps: steps || undefined,
    food: { street: 'quick', local: 'sit', fine: 'sit', cook: 'picnic' }[r.food],
    stepFree: s.party.slowWalkers || undefined,
    groupSize: partySize(s),
  };
}

// ---- The old wizard draft, both ways ----

/** Settings read from a plannerStore draft (the old wizard's, or this flow's
 *  own once written). A draft that already carries `settings` wins. */
export function fromDraft(draft) {
  if (draft?.settings) return normalizeSettings(draft.settings);
  const s = defaultSettings();
  if (!draft || typeof draft !== 'object') return s;
  const wz = draft.wizard || {};
  const tv = draft.travelers || {};
  const td = draft.travelDates || {};
  const answered = [];
  const booked = { flights: Boolean(wz.booked?.travel), stays: Boolean(wz.booked?.stays), car: false, tickets: false };
  // A draft past step one has seen the Booked question.
  if ((Number(wz.step) || 1) > 1 || wz.stepName) answered.push('booked', 'who');
  const adults = Number(tv.adults) || 2;
  const kids = Number(tv.children) || 0;
  const kind = kids > 0 ? 'family' : adults === 1 ? 'solo' : adults === 2 ? 'couple' : adults <= 5 ? 'friends' : 'group';
  const flex = wz.dateMode === 'flex';
  const month = Number(String(wz.flexMonth || '').slice(5, 7)) || Number(wz.flexMonth) || 0;
  const when = flex
    ? { mode: month ? 'months' : 'any', start: '', end: '', months: month ? [month] : [], nights: Number(wz.flexNights) || 7 }
    : { mode: 'exact', start: td.startDate || '', end: td.endDate || '', months: [], nights: Number(td.durationNights) || 7 };
  if (flex || (td.startDate && td.endDate)) answered.push('when');
  if (draft.origin) answered.push('from');
  return normalizeSettings({
    ...s,
    answered,
    booked,
    party: { kind, adults, kids, kidAges: [], babies: Number(tv.babies) || 0, slowWalkers: false },
    when,
    from: draft.origin || null,
  });
}

/** The parts of a plannerStore draft the planning engine reads on mount,
 *  written from the settings. Merged into the draft by the caller. */
export function draftPatch(s, draft = {}, today = new Date()) {
  const wz = draft.wizard || {};
  const flex = s.when.mode !== 'exact';
  // T815: the next picked month to come, as Explore reads it (appSync), not
  // the first in calendar order.
  const m = monthsByNext(s.when.months, today)[0];
  return {
    settings: s,
    origin: s.from || draft.origin || null,
    travelers: {
      ...(draft.travelers || {}),
      adults: s.party.adults,
      children: s.party.kids,
      babies: s.party.babies,
    },
    travelDates: {
      ...(draft.travelDates || {}),
      isFlexible: flex,
      startDate: flex ? '' : s.when.start,
      endDate: flex ? '' : s.when.end,
      durationNights: s.when.nights,
      flexibleMonths: flex ? monthsByNext(s.when.months, today).map((x) => nextMonthKey(x, today)) : [],
    },
    wizard: {
      ...wz,
      booked: { travel: s.booked.flights, stays: s.booked.stays },
      dateMode: flex ? 'flex' : 'exact',
      // The wizard keys a flexible month as "YYYY-MM"; the next time it
      // comes round. Empty means any month.
      flexMonth: m ? nextMonthKey(m, today) : '',
      flexNights: s.when.nights,
    },
  };
}

/** "YYYY-MM" for the next time month m (1 to 12) comes round, this month
 *  included. Takes today as an argument so tests can pin it. */
export function nextMonthKey(m, today = new Date()) {
  const y = today.getFullYear();
  const now = today.getMonth() + 1;
  const year = m >= now ? y : y + 1;
  return `${year}-${String(m).padStart(2, '0')}`;
}

/**
 * The day rhythm as the AI day plan's preset (T674): the modal's vibe and
 * pace, and the plan-day profile the Edge Function validates (companions,
 * startTime HH:MM, steps, food sit|quick|picnic, stepFree, moods). `autoRun`
 * when the rhythm answers what the modal would ask (the pace and the goal),
 * so "Fill this day" asks nothing it already knows.
 */
export function dayAiPreset(s) {
  const r = s.rhythm;
  const companions = { solo: 'solo', couple: 'partner', friends: 'friends', family: 'family', group: 'group' }[s.party.kind] || null;
  const startTime = { early: '08:00', onthego: '09:30', slow: '11:00' }[r.mornings] || null;
  const steps = r.steps || STEPS_BY_AROUND[aroundOf(s)] || null;
  const food = { street: 'quick', local: 'sit', fine: 'sit', cook: 'picnic' }[r.food] || null;
  // T896: the goals picked on Plan your days are the plan-day moods
  // themselves (up to three); the older one goal still maps.
  const moods = r.goals?.length
    ? r.goals.slice(0, 3)
    : { culture: ['museums', 'sights'], relax: ['beach', 'views'], outdoors: ['nature', 'active'], food: ['food', 'local'] }[r.goal] || [];
  const keep = r.keep || [];
  // Keep in mind: short walks cap the steps and the hills; a rest and a low
  // spend go to the planner as words; events turn its events search on.
  const asks = [keep.includes('rest') && 'Leave a rest after lunch.', keep.includes('cheap') && 'Keep the day cheap: free sights and simple food.'].filter(Boolean);
  return {
    vibe: { culture: 'culture', outdoors: 'active', food: 'foodie' }[r.goal || goalOfGoals(r.goals)] || 'mix',
    pace: { packed: 'packed', balanced: 'balanced', slow: 'relaxed' }[r.pace] || 'balanced',
    autoRun: Boolean(r.pace && (r.goal || r.goals?.length)),
    freeText: asks.join(' '),
    wantEvents: keep.includes('events'),
    avoidHills: keep.includes('walk'),
    profile: {
      companions,
      startTime,
      steps: keep.includes('walk') ? Math.min(steps || 8000, 8000) : steps,
      food: keep.includes('cheap') ? 'quick' : food,
      stepFree: Boolean(s.party.slowWalkers),
      moods,
    },
  };
}

/**
 * The planning engine's own edits back into the settings (T675, row T653-a):
 * a date changed on its When, or a head count on its Who, so the gear never
 * shows the setup answer while the trip runs on other dates. `e` carries the
 * engine's dateMode ('exact' | 'flex'), startDate, endDate, flexMonth
 * ("YYYY-MM" or ''), the nights, and the head counts. An exact trip still
 * waiting for its second date keeps the old answer. Returns `s` itself when
 * nothing moved, so the store's no-op guard holds.
 */
export function withEngineEdits(s, e) {
  const nights = Number(e.nights) > 0 ? Number(e.nights) : s.when.nights;
  let when = s.when;
  if (e.dateMode === 'flex') {
    const m = Number(String(e.flexMonth || '').slice(5, 7)) || 0;
    when = m
      ? { mode: 'months', start: '', end: '', months: s.when.months.includes(m) ? s.when.months : [m], nights }
      : { mode: s.when.mode === 'unsure' ? 'unsure' : 'any', start: '', end: '', months: [], nights };
  } else if (e.startDate && e.endDate) {
    when = { mode: 'exact', start: e.startDate, end: e.endDate, months: [], nights };
  }
  const adults = Number(e.adults) > 0 ? Number(e.adults) : s.party.adults;
  const kids = Number(e.kids) >= 0 ? Number(e.kids) : s.party.kids;
  const babies = Number(e.babies) >= 0 ? Number(e.babies) : s.party.babies;
  const sameWhen = JSON.stringify(when) === JSON.stringify(s.when);
  const sameParty = adults === s.party.adults && kids === s.party.kids && babies === s.party.babies;
  if (sameWhen && sameParty) return s;
  return normalizeSettings({
    ...s,
    when,
    party: sameParty ? s.party : { ...s.party, adults, kids, babies, kidAges: s.party.kidAges.slice(0, kids) },
  });
}

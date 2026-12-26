/**
 * The order of the priced trips, and what each card says about itself
 * (TF1, T794): the budget ruler, the match, three reasons and one catch.
 *
 *   1. levers   the trade-offs a traveller pulls (TF3 wires them): each
 *               swaps a slot to one of its options, or narrows the
 *               shapes, so a lever is an existing setting, never a new
 *               price rule (config recommend.json levers); the flight
 *               lever re-ranks by the swept flights (flightPull, T803)
 *   2. fit      a trip qualifies when its strongest chosen like reads at
 *               least rank.mainLikeMin where the profiles measure it, and
 *               no hard conflict stands (config rank, fitFirst)
 *   3. order    by the blend (T884, owner 2026-10-30): the answers (the
 *               fit F with the persona's fit P) lead and the places' quality
 *               follows, config rank.blend; trips over the typed budget sink
 *               by budget.sinkPer100 points (of 10) a hundred euros over.
 *               The match badge is the same number, so the sort follows it.
 *               The shape asked for (or the persona's) and what matters
 *               most (price, comfort) nudge it (shapeNudge, priorityPull)
 *
 * The match shows on Help me choose even while persona gate 7 fails
 * (owner, 2026-10-28), while the fit reads match.show_min or more; Explore
 * keeps For you (Q + lambda (F - 0.5)) as its sort. One amount, no bands (price rule 2). Pure; the trips are not
 * changed, every call returns new ones.
 */
import RECOMMEND from '../../../config/recommend.json' with { type: 'json' };
import { chooseOption } from './slots.js';
import { buildTrips, keepHidden, repriceTrip, tripId } from './trips.js';
import { tasteFor } from './candidates.js';
import { tripFit, reasonsFor, catchFor } from './reasons.js';
import { bedGap, partialLastKey, slotsLeaveOut } from '../price/gaps.js';
import { isOn } from '../flags.js';
import { MATCH } from '../match.js';
import { flightLeverKeys } from './adapters/flight.js';
import { personaOf, picksOf, personaReason, tripPersona, personaShapes } from './persona.js';
import { avoidsHeat } from './prefs.js';
import { budgetKind, budgetRulerFor } from '../budgetBasis.js';
import { activeBudget, missingLines } from './budgetCompass.js';

export const RANK = Object.freeze(RECOMMEND.rank);
export const LEVERS = Object.freeze(RECOMMEND.levers);
const BLEND = RANK.blend;

/**
 * The trip's blended score in 0..1 before the budget and the flight lever:
 * the answers (F, mixed with the persona's P when there is one) weighed
 * against the places' quality (Q, on the 0..10 rating scale). Either side
 * alone when the other is missing; null when both are. With a persona and
 * no fit F (no likes measured), F counts as neutral (0.5): the persona keeps
 * its own share of the answers instead of all of it, so a missing fit never
 * multiplies the persona's weight by four (r3 ranking audit).
 */
export function blendOf(F, P, Q) {
  const answers = P == null ? F : (1 - BLEND.persona_w) * (F ?? 0.5) + BLEND.persona_w * P;
  const quality = Q == null ? null : Q / 10;
  if (answers == null) return quality;
  if (quality == null) return answers;
  return BLEND.answers_w * answers + BLEND.quality_w * quality;
}

/** The badge's figure for a score in 0..1: a whole percent, never 100. */
export const matchPct = (score) => Math.max(0, Math.min(99, Math.round(score * 100)));

/**
 * The traveller's budget a person on its own basis, { eur, kind }, or null.
 * G12 (lane L1): a day budget stays a day figure and is held against bed and
 * days a night (lib/budgetBasis.js), never times the nights against the
 * whole trip with its flight.
 */
export function budgetOf(settings) {
  const b = settings.guide.budget;
  if (!b?.eur) return null;
  return { eur: b.eur, kind: budgetKind(b) };
}

/** The ruler: { eur, kind, delta } a person, delta < 0 under budget, null when the spend is not known; null with no budget. */
export function budgetRuler(trip, settings) {
  return budgetRulerFor(trip, budgetOf(settings));
}

/** The slots and shapes after the levers. Unknown or unset levers change nothing. */
export function applyLevers(trips, levers) {
  if (!levers) return trips;
  let out = trips;
  const bases = LEVERS.bases.values[levers.bases];
  if (bases) {
    const want = levers.bases === 'one' ? (t) => t.places.length === 1 : (t) => t.places.length > 1;
    const kept = trips.filter(want);
    if (kept.length) out = kept;
  }
  const swaps = ['flight', 'food']
    .filter((k) => levers[k] && LEVERS[k].values[levers[k]] != null)
    .map((k) => ({ slot: LEVERS[k].slot, option: levers[k] }));
  if (!swaps.length) return out;
  const key = JSON.stringify(swaps);
  return out.map((t) => {
    // A levered trip is priced again as a whole (T819, repriceTrip), once
    // per trip and lever setting: the list, the preview and Finish then
    // read the same figure.
    const base = t.base || t;
    let byKey = levered.get(base);
    if (!byKey) levered.set(base, (byKey = new Map()));
    if (!byKey.has(key)) {
      const slots = t.slots.map((s) => {
        const sw = swaps.find((x) => x.slot === s.id);
        return sw ? chooseOption(s, sw.option) : s;
      });
      const changed = slots.some((s, i) => s !== t.slots[i]);
      byKey.set(key, changed ? repriceTrip(keepHidden(t, { ...t, slots })) : null);
    }
    const priced = byKey.get(key);
    return priced ? keepHidden(priced, { ...t, slots: priced.slots, total: priced.total }) : t;
  });
}

// Levered trips by their base trip and lever setting (applyLevers).
const levered = new WeakMap();

/**
 * The flight lever (TF3, T803, rule a). On swept data a trip has one flight
 * a day, so the lever cannot swap it (the picker's live options do that);
 * it re-ranks the trips by their flights instead. Each trip takes its place
 * in the lever's own order (adapters/flight.js flightLeverKeys: cheapest
 * flight, or the stops then door to door, or the comfort of the times) and
 * sinks by up to FLIGHT_PULL for the last place, the same as being EUR 500
 * over budget, so the fit still leads and the flight decides between near
 * equals. Equal keys share a place; a trip with no flight facts sits in the
 * middle, neither helped nor hurt. Returns Map id -> sink.
 */
export const FLIGHT_PULL = 5 * RECOMMEND.budget.sinkPer100;

/**
 * Where each trip with a key stands in the keys' order, as a share of the
 * way from first (0) to last (1); equal keys share a place, and one known
 * trip alone stands in the middle. Trips with no key are left out.
 */
function placeShares(trips, keys) {
  const cmp = (a, b) => {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i] !== b[i]) return (a[i] ?? Infinity) < (b[i] ?? Infinity) ? -1 : 1;
    }
    return 0;
  };
  const known = trips.filter((t) => keys.get(t.id)).sort((a, b) => cmp(keys.get(a.id), keys.get(b.id)));
  const out = new Map();
  for (let i = 0; i < known.length;) {
    let j = i;
    while (j + 1 < known.length && cmp(keys.get(known[i].id), keys.get(known[j + 1].id)) === 0) j++;
    const share = known.length > 1 ? ((i + j) / 2) / (known.length - 1) : 0.5;
    for (let k = i; k <= j; k++) out.set(known[k].id, share);
    i = j + 1;
  }
  return out;
}

export function flightPull(trips, lever) {
  const out = new Map();
  if (!lever || !LEVERS.flight.values[lever] || trips.length < 2) return out;
  // The known trips spread over the whole list's places, ties sharing one.
  const shares = placeShares(trips, flightLeverKeys(trips, lever));
  for (const t of trips) out.set(t.id, FLIGHT_PULL * (shares.get(t.id) ?? 0.5));
  return out;
}

/**
 * What matters most (settings.priority) orders the trips too, not only the
 * flights inside them (r3 ranking audit: price and comfort gave the same
 * order). Price: the cheaper trip a person, whole trip, rises. Comfort: the
 * flight with fewer stops, then the shorter door to door (the quickest
 * flight lever's keys), rises. Balance, or fewer than two trips with the
 * fact: nothing. The move is centred, at most rank.priorityPull / 2 either
 * way, so the first rises as much as the last sinks and a trip with no fact
 * stays where it was. A flight lever already set wins over comfort.
 * Returns Map id -> score shift.
 */
export function priorityPull(trips, settings, levers = null) {
  const out = new Map();
  let keys = null;
  if (settings.priority === 'price') {
    // A trip that leaves a part out (E1), or a bed (always), sorts after the complete ones, not first as the cheapest.
    keys = new Map(trips.map((t) => [t.id, Number.isFinite(t.total?.perPerson)
      ? partialLastKey({ eur: t.total.perPerson, complete: !(isOn('E1') ? slotsLeaveOut(t.slots) : bedGap(t.slots)) }) : null]));
  } else if (settings.priority === 'comfort' && !levers?.flight) {
    keys = flightLeverKeys(trips, 'quickest');
  }
  if (!keys) return out;
  const shares = placeShares(trips, keys);
  if (shares.size < 2) return out;
  for (const [id, share] of shares) out.set(id, RANK.priorityPull * (0.5 - share));
  return out;
}

/**
 * Stay in one place or move around (owner, r3 ranking audit): a trip whose
 * shape the traveller asked for (What kind of trip) rises by rank.shapeStep;
 * of several asked for, the one the persona puts first takes the full step
 * and the others half. With that unanswered the persona's shapes speak
 * instead (config persona.shapes): its first shape the full step, its
 * others half. Shapes
 * this batch builds as a few towns (several countries, one way) count as
 * towns. Zero when neither is known, and for a shape not asked for, so the
 * one-place trips added when too few were built never outrank the asked
 * shape on a near tie.
 */
export function shapeNudge(trip, settings) {
  const stated = settings.guide.shapes || [];
  const fallback = RECOMMEND.candidates.fallbackShapes;
  const shape = trip.shape || ((trip.places || []).length > 1 ? 'towns' : 'one');
  const own = personaShapes(personaOf(settings.guide));
  if (stated.length) {
    const want = stated.map((s) => fallback[s] || s);
    if (!want.includes(shape)) return 0;
    // Several shapes asked for: the persona says which of them comes first
    // (its earliest shape among them the full step, the others half); with
    // no persona, or none of them the persona's, every one the full step.
    const r = (x) => (own && own.includes(x) ? own.indexOf(x) : Infinity);
    return r(shape) === Math.min(...want.map(r)) ? RANK.shapeStep : RANK.shapeStep / 2;
  }
  if (!own) return 0;
  const at = own.indexOf(shape);
  return at < 0 ? 0 : at === 0 ? RANK.shapeStep : RANK.shapeStep / 2;
}

/**
 * The taste nudge (T1215, T1152-c): the Yes and Not me the traveller gave
 * their taste chips (lib/taste/profile.js tasteWeights, +1 and -3 a node)
 * move a trip a little. A place's lean is the sum of the weights it meets
 * (profile.js tasteLeanOf); the trip's is its places' lean weighed by their
 * nights. The score moves by TASTE_STEP a weight unit, at most TASTE_CAP
 * either way: one rejection costs 6 points of the match, one acceptance
 * adds 2, so a rejection is a negative and never a filter, and the answers
 * still lead. Zero without verdicts.
 */
export const TASTE_STEP = 0.02;
export const TASTE_CAP = 0.06;

export function tasteNudge(trip, lean, destinations) {
  if (!lean) return 0;
  let s = 0;
  let n = 0;
  for (const p of trip.places || []) {
    const d = destinations?.[p.id];
    if (!d) continue;
    s += lean(d) * (p.nights || 1);
    n += p.nights || 1;
  }
  if (!n) return 0;
  return Math.max(-TASTE_CAP, Math.min(TASTE_CAP, (s / n) * TASTE_STEP));
}

// The fit of a trip depends on its places, month and the taste only, all
// fixed per answer set (trips are memoised per answer set), so it is kept.
const fits = new WeakMap();

function fitOf(trip, taste, destinations, settings) {
  const base = trip.base || trip;
  let info = fits.get(base);
  if (!info) {
    info = tripFit(base, taste, destinations, { avoidHeat: avoidsHeat(settings.guide) });
    fits.set(base, info);
  }
  return info;
}

/** Does a trip qualify (fit first)? Its strongest chosen like, where measured, and no hard conflict. */
export function qualifies(info, settings) {
  if (info.conflicts.some((c) => RANK.hardConflicts.includes(c.key))) return false;
  const likes = new Set(settings.guide.likes);
  const measured = info.bars.filter((b) => b.kind === 'like' && likes.has(b.key));
  if (!measured.length) return true;
  return Math.max(...measured.map((b) => b.p)) >= RANK.mainLikeMin;
}

/**
 * Rank priced trips (trips.js) for one answer set.
 * opts: { settings, taste (the saved one), data, levers, tasteLean (the
 * taste chips' verdicts as profile.js tasteLeanOf, or null) }
 */
export function rankTrips(trips, { settings, taste = null, data, levers = null, tasteLean = null } = {}) {
  const t = tasteFor(settings, taste);
  const destinations = data?.destinations || {};
  const levered = applyLevers(trips.map((x) => ({ ...x, base: x.base || x })), levers);
  const pull = flightPull(levered, levers?.flight);
  const priority = priorityPull(levered, settings, levers);
  // G12 L12: countries the traveller has been come after new ones (decision
  // §3.2 S10, "countries not yet visited first"), within the fit-first order.
  const been = new Set(settings.avoidIso2 || []);
  const isBeen = (trip) => been.size > 0 && been.has(String(trip.iso2 || '').toUpperCase());
  const ranked = levered.map((trip) => {
    const info = fitOf(trip, t, destinations, settings);
    // G12: a day budget reads the quote's beds and days, and the copy made
    // above drops the hidden quote, so the trip's own (or its base's) is
    // passed; without it every trip read "Not yet" under a day budget, with
    // no sink and no badge (found by the price floor's tests).
    const budget = budgetRulerFor(trip, budgetOf(settings), trip.quote || trip.base?.quote);
    // G12 judge round 3 (decision §3.4, like with like): a trip with a line
    // still "Not yet" on the budget's basis has a spend that leaves that
    // line out, so it gets no sink and no lift from it; it ranks after the
    // fully priced trips instead (`unpriced`, in the sort below).
    const unpriced = Boolean(budget) && (!Number.isFinite(budget.delta) || missingLines(trip, budget.kind).length > 0);
    const sink = budget && !unpriced && budget.delta > 0 ? (RECOMMEND.budget.sinkPer100 * budget.delta) / 100 : 0;
    // The persona (owner, plan flow walk): P the trip's places' persona fit
    // by nights (persona.js), part of the answers in the blend; its reason
    // leads the card.
    const persona = personaOf(settings.guide);
    const p = tripPersona(trip, persona, destinations);
    const said = personaReason(trip, persona, destinations);
    // Q only: the country match's score is on its own scale, not the 0..10
    // rating, so it is no stand-in for the places' quality.
    const shift = priority.get(trip.id) || 0;
    const score = (blendOf(info.F, p, info.Q ?? null) ?? 0) - sink / 10 - (pull.get(trip.id) || 0) / 10
      + tasteNudge(trip, tasteLean, destinations) + shapeNudge(trip, settings) + shift;
    // T1021: the shown match keeps show_min too, not only the fit behind it: a
    // budget sink could pull a fitting trip's figure under it.
    const shown = matchPct(score);
    const out = {
      ...trip,
      budget,
      // pct is the ranked score (T884), shown while the fit itself reads
      // show_min or more; fit is the answers alone, for the trip page.
      match: info.F == null ? null : { pct: info.pct == null || shown < MATCH.show_min * 100 ? null : shown, fit: info.pct, bars: info.bars, conflicts: info.conflicts },
      persona: p == null ? null : { id: picksOf(persona)[0]?.id || null, p },
      reasons: said ? [said, ...reasonsFor(trip, { settings, info })].slice(0, RECOMMEND.reasons.max) : reasonsFor(trip, { settings, info }),
      catch: catchFor(trip, { settings, info, budget }),
      score,
      qualified: RANK.fitFirst ? qualifies(info, settings) : true,
      ...(isBeen(trip) ? { been: true } : {}),
    };
    Object.defineProperty(out, 'base', { value: trip.base, enumerable: false });
    Object.defineProperty(out, 'unpriced', { value: unpriced, enumerable: false });
    // G12 early results: the part of the score that depends on the other
    // trips priced (priorityPull), so lib/recommend/early.js can bound it.
    Object.defineProperty(out, 'shift', { value: shift, enumerable: false });
    // A levered trip keeps its own quote and state (T819); else the base's.
    const own = trip.quote ? trip : trip.base;
    return own ? keepHidden(own, out) : out;
  });
  // Under a budget a trip it cannot be judged against comes after the ones
  // it can (G12 judge round 3); with no budget nothing is unpriced, so the
  // order is the fit-first one as before.
  return ranked.sort((a, b) => (Number(b.qualified) - Number(a.qualified)) || (Number(Boolean(a.unpriced)) - Number(Boolean(b.unpriced))) || (Number(Boolean(a.been)) - Number(Boolean(b.been))) || (b.score - a.score) || a.id.localeCompare(b.id));
}

/**
 * G12 early results (owner decision 2026-11-25, "Show results early"): how
 * far a score can still move while the other trips are priced. Only
 * priorityPull reads the rest of the list (a centred shift of at most half
 * of rank.priorityPull either way); the budget sink only lowers a score.
 * A flight lever re-ranks by the whole list, so nothing is bounded then.
 */
export function pullRoom(settings, levers = null) {
  if (levers?.flight) return Infinity;
  return settings?.priority === 'price' || settings?.priority === 'comfort' ? RANK.priorityPull / 2 : 0;
}

/**
 * G12 early results: a candidate's rank before it is priced, as bounds.
 * Everything in the score except the budget sink and priorityPull reads the
 * candidate's places, month and shape, which pricing does not change, so its
 * best score is that part plus the pull room; its worst is unknown under a
 * budget (the sink has no floor) and that part minus the room without one.
 * Same terms as rankTrips, so the bounds hold for the trip once priced.
 * `floor` (trips.js priceFloor, owner decision 2026-11-25 "go on") narrows
 * the sink: see boundFrom.
 *   -> boundFrom's shape
 */
export function candidateBound(candidate, { settings, taste = null, data, tasteLean = null, floor = null } = {}) {
  const t = tasteFor(settings, taste);
  const destinations = data?.destinations || {};
  const info = fitOf(candidate, t, destinations, settings);
  const p = tripPersona(candidate, personaOf(settings.guide), destinations);
  const part = (blendOf(info.F, p, info.Q ?? null) ?? 0) + tasteNudge(candidate, tasteLean, destinations) + shapeNudge(candidate, settings);
  const been = new Set(settings.avoidIso2 || []);
  return boundFrom({
    id: tripId(candidate),
    qualified: RANK.fitFirst ? qualifies(info, settings) : true,
    been: been.size > 0 && been.has(String(candidate.iso2 || '').toUpperCase()),
    part,
  }, floor, settings);
}

// A score unit a euro over the budget, as rankTrips sinks it.
const SINK_PER_EUR = RECOMMEND.budget.sinkPer100 / 100 / 10;
// The day spend is a sum of rounded figures.
const CENT = 0.01;

/**
 * G12 early results: the bounds of one trip still to price, from the part
 * of its score pricing cannot change (`part`) and its price floor (trips.js
 * priceFloor, or null: then only the bounds from before the floor).
 *   -> { id, qualified, been, part,
 *        unpriced   true: it will have a "Not yet" line on the budget's basis
 *                   (so it ranks after the fully priced trips and gets no
 *                   sink); false: it will not; null: not known before pricing
 *        sink       [least, most] the budget sink can take off if fully priced
 *        out        true when a ceiling is sure to take it out of the list
 *        price      a floor of its total a person (priorityPull's key), or null
 *        noBed      true when a town of it has no bed price: it sorts after the others whatever its floor
 *        hi, lo     the best and worst score with the pull room (pullRoom)
 *        hiFull     the best score if it turns out fully priced }
 * Sound by construction: the floor never passes what the quote returns, the
 * sink only grows with the price, and a line with no sound floor counts 0.
 */
export function boundFrom({ id, qualified, been, part }, floor, settings) {
  const room = pullRoom(settings);
  const budget = budgetOf(settings);
  let unpriced = budget ? null : false;
  let sink = budget ? [0, Infinity] : [0, 0];
  let out = false;
  if (budget && floor) {
    const sinkAt = (spend) => SINK_PER_EUR * Math.max(0, spend - budget.eur);
    if (budget.kind === 'day') {
      // The day basis is beds and days only, both known before pricing.
      unpriced = !floor.stay || !floor.food || !Number.isFinite(floor.day);
      sink = unpriced ? [0, 0] : [sinkAt(floor.day - CENT), sinkAt(floor.day + CENT)];
    } else if (!floor.stay || !floor.food || floor.flight === false) {
      unpriced = true;
      sink = [0, 0];
    } else {
      // The flight decides whether it is fully priced; if it is, it costs
      // at least the floor with the flight's own floor in it.
      sink = [sinkAt(floor.full ?? floor.perPerson), Infinity];
    }
    // budgetSplit takes a trip out when its priced lines alone pass the
    // ceiling by more than 0.5, "Not yet" lines or not.
    const spend = budget.kind === 'day' ? floor.day - CENT : floor.perPerson;
    out = activeBudget(settings.guide.budget)?.mode === 'cap' && Number.isFinite(spend) && spend - budget.eur > 0.5;
  }
  const hiFull = part + room - sink[0];
  return {
    id, qualified, been, part, unpriced, sink, out,
    price: floor && Number.isFinite(floor.perPerson) ? floor.perPerson : null,
    noBed: Boolean(floor) && !floor.stay,
    // A trip that may end with a "Not yet" line gets no sink then.
    hi: unpriced === false ? hiFull : part + room,
    hiFull,
    lo: part - room - sink[1],
  };
}

/**
 * G12 early results: whether a price floor (trips.js priceFloor) can narrow
 * anything for these answers: a budget's sink, or the pull with price
 * first. The floors cost about a third of the pricing up front (they warm
 * the day prices the pricing then reuses), so a list with neither skips them
 * and its rank 1 still settles after the first trip.
 */
export const floorHelps = (settings) => Boolean(budgetOf(settings)) || settings?.priority === 'price';

/**
 * G12 early results (owner decision 2026-11-25, "go on"): with price first,
 * how far priorityPull can still move each trip, from the totals priced so
 * far and the floors of the trips still to price; tighter than pullRoom.
 * A trip's pull is RANK.priorityPull x (0.5 - share), its share its place in
 * the whole list by total a person (placeShares, ties share a place). A
 * priced trip's place is at least the priced trips cheaper than it and at
 * most that plus every trip still to price whose floor does not pass it; a
 * trip still to price stands at least behind the priced trips cheaper than
 * its floor.
 *   priced   the ranked trips priced so far (all of them, not only the shown)
 *   pending  boundFrom() of every trip still to price
 *   -> Map id -> [least, most] pull, or null when only pullRoom holds
 *      (comfort reads the flights, which nothing bounds before pricing)
 */
export function pullRange(priced, pending, settings, levers = null) {
  if (settings?.priority !== 'price' || levers) return null;
  const prices = priced.map((x) => x.total?.perPerson);
  if (!prices.every(Number.isFinite) || !pending.every((b) => Number.isFinite(b.price))) return null;
  // A trip without its beds stands last, not where its total says.
  if (priced.some((x) => bedGap(x.slots)) || pending.some((b) => b.noBed)) return null;
  const n = priced.length + pending.length;
  const out = new Map();
  const pull = (share) => RANK.priorityPull * (0.5 - share);
  if (n < 2) {
    for (const x of [...priced, ...pending]) out.set(x.id, [0, 0]);
    return out;
  }
  priced.forEach((x, i) => {
    const p = prices[i];
    const cheaper = prices.filter((q) => q < p).length;
    const ties = prices.filter((q) => q === p).length;
    const maybe = pending.filter((b) => b.price <= p).length;
    out.set(x.id, [pull((cheaper + maybe + (ties - 1) / 2) / (n - 1)), pull((cheaper + (ties - 1) / 2) / (n - 1))]);
  });
  for (const b of pending) {
    out.set(b.id, [pull(1), pull(prices.filter((q) => q < b.price).length / (n - 1))]);
  }
  return out;
}

/**
 * The trip finder in one call: the priced trips for the answers (built once
 * per answer set), ranked, with the levers applied. input: buildTrips' input.
 */
export function findTrips(input, { levers = null } = {}) {
  return rankTrips(buildTrips(input), { settings: input.settings, taste: input.taste || null, data: input.data, levers, tasteLean: input.tasteLean || null });
}

import { getSupabase } from '../lib/supabaseClient.js';
import { E2E_SEAMS } from '../lib/e2eSeams.js';
import { partyByPlan, withCircleParty } from '../together/circle/circleTrip.js';
import { namesRetiredPlace } from '../lib/placeAlias.js';
import { settlePlaces } from '../lib/placeSettle.js';
import { settlePlan } from '../planner/dayPlanStore.js';

/**
 * D15: a trip's stays with retired place pages resolved on read; the rows in
 * the account stay as they are. Two stays in a row that became one place read
 * as one, and the day picks kept beside the trip move with them.
 */
function settleStops(planId, rows) {
  if (!rows?.length || !namesRetiredPlace(JSON.stringify(rows))) return rows;
  settlePlan(planId, rows);
  return settlePlaces({ stops: rows }).stops;
}

/**
 * The joined headcount of every group these plans were made from (081's
 * circles.trip_plan_id), so a group's trip saved without a party prices at
 * its group's size, not two (K1 round 4 follow-up, circleTrip.js
 * withCircleParty). Only asked for plans whose first stop holds no party;
 * any error (a database before 081, a plan not from a group, a reader who
 * is not in the group) leaves the map empty and the trip as it was.
 */
async function circleParties(supabase, planIds) {
  if (!planIds.length) return new Map();
  try {
    const { data: circles, error } = await supabase
      .from('circles').select('id, trip_plan_id').in('trip_plan_id', planIds);
    if (error || !circles?.length) return new Map();
    const { data: members, error: mErr } = await supabase
      .from('circle_members').select('circle_id, status').in('circle_id', circles.map((c) => c.id)).eq('status', 'joined');
    if (mErr) return new Map();
    return partyByPlan(circles, members);
  } catch {
    return new Map();
  }
}
const noParty = (choices) => !(Number.isInteger(choices?.groupSize) && choices.groupSize > 0);

/**
 * Every trip this account can open: its own, and any it has accepted an
 * invitation to co-plan (migration 020).
 *
 * There is deliberately NO .eq('user_id', userId) here any more. The row
 * policy on trip_plans is the authority on what this account may see, and a
 * client-side filter on top of it could only ever be a SECOND, quieter answer
 * to the same question, which is how the two drift. Before migration 020 the
 * policy is owner-only and this returns exactly what it always did.
 *
 * Each row is flagged coplan when somebody else owns it, because a
 * co-planner may edit the route and may not delete the trip, publish it or
 * change who it is shown to, and the panel has to know which controls to
 * offer. The database refuses those three regardless; the flag is so the UI
 * does not offer a button that would do nothing.
 */
export async function fetchTripPlans(userId) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from('trip_plans')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  const plans = data || [];
  if (!plans.length) return plans;
  // Summarize each plan's CURRENT stops (dates + route) so lists show the
  // real, up-to-date trip window, including any date changes saved later.
  const { data: stops } = await supabase
    .from('trip_plan_stops')
    .select('trip_plan_id, arrive_date, depart_date, city, country, position, destination_id, choices')
    .in('trip_plan_id', plans.map((p) => p.id))
    .order('position', { ascending: true });
  const byPlan = {};
  (stops || []).forEach((s) => { (byPlan[s.trip_plan_id] = byPlan[s.trip_plan_id] || []).push(s); });
  for (const id of Object.keys(byPlan)) byPlan[id] = settleStops(id, byPlan[id]);
  const parties = await circleParties(supabase, plans.filter((p) => noParty(byPlan[p.id]?.[0]?.choices)).map((p) => p.id));

  // Whose trip it is, for the ones that are not yours. Only asked when there
  // is somebody to name, and only ever answerable for people you have a link
  // with, since that is all the profiles policy shows (migration 011). A
  // co-planner is necessarily an accepted friend, so this always resolves.
  const otherIds = [...new Set(plans.filter((p) => p.user_id !== userId).map((p) => p.user_id))];
  const owners = new Map();
  if (otherIds.length) {
    const { data: profs } = await supabase
      .from('profiles')
      .select('user_id, handle, display_name')
      .in('user_id', otherIds);
    (profs || []).forEach((pr) => {
      owners.set(pr.user_id, pr.display_name || `@${pr.handle}`);
    });
  }

  return plans.map((p) => {
    const ss = byPlan[p.id] || [];
    return {
      ...p,
      coplan: Boolean(userId) && p.user_id !== userId,
      ownerName: owners.get(p.user_id) || '',
      start_date: ss[0]?.arrive_date || null,
      end_date: ss.length ? ss[ss.length - 1].depart_date : null,
      cities: ss.map((s) => s.city).filter(Boolean),
      countries: [...new Set(ss.map((s) => s.country).filter(Boolean))],
      // Destination ids in stop order, so overview cards can borrow the first
      // stop's catalogue photo and coordinates without a second fetch.
      destination_ids: ss.map((s) => s.destination_id).filter(Boolean),
      // The planner's own answers (party, transport, typed figures) ride on
      // the first stop. My trips prices the trip from them (T434), so the
      // card says what the trip planner says when the trip is opened.
      choices: withCircleParty(ss[0]?.choices || null, parties.get(p.id) || 0),
      // The stops themselves, each with its own window. `start_date` and
      // `end_date` above flatten the trip to one span, which is enough to
      // list it but not to answer "where am I staying next Tuesday": the Day
      // planner offers the stop you are actually in as a starting point, and
      // that needs the per-stop dates.
      stops: ss.map((s) => ({
        destination_id: s.destination_id || null,
        city: s.city || '',
        country: s.country || '',
        arrive_date: s.arrive_date || null,
        depart_date: s.depart_date || null,
      })),
    };
  });
}

// K1 round 3 (V7, V12): a door into a trip or a day fetches the plan before
// it switches the screen (prefetchTripPlan), and the page's own load takes
// that answer once, so the page draws with its trip instead of a loading
// block. One read only and 15 s at most, so nothing stale is ever kept.
const prefetched = new Map();
/** Resolves when the plan is in or after `capMs`, whichever is first; never rejects. */
export function prefetchTripPlan(tripPlanId, capMs = 1200) {
  if (!tripPlanId || typeof tripPlanId !== 'string') return Promise.resolve(null);
  const p = loadTripPlanWithStops(tripPlanId);
  prefetched.set(tripPlanId, { at: Date.now(), p });
  return Promise.race([p.catch(() => null), new Promise((r) => { setTimeout(() => r(null), capMs); })]);
}

export function fetchTripPlanWithStops(tripPlanId) {
  const hit = prefetched.get(tripPlanId);
  prefetched.delete(tripPlanId);
  if (hit && Date.now() - hit.at < 15000) return hit.p;
  return loadTripPlanWithStops(tripPlanId);
}

async function loadTripPlanWithStops(tripPlanId) {
  // The ?savedmock seam (dev and verify builds only): the fixture trip My
  // trips shows opens on the trip page too, so Today's door to the Costs tab
  // can be walked without an account (K1, G15 phase 2, verify_spend.mjs).
  if (E2E_SEAMS && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('savedmock')) {
    const { SPEND_PLANS } = await import('./mytrips/savedMocks.js');
    const p = SPEND_PLANS.find((x) => x.id === tripPlanId);
    // The fixture's answers ride on the first stop, as a real trip's do
    // (fetchTripPlans' `choices`): with `{}` the trip page priced the
    // spend trip for two while My trips priced it for its four (K1 phase 5a).
    if (p) return { ...p, stops: p.stops.map((s, i) => ({ ...s, position: i, choices: i === 0 ? (p.choices || {}) : {} })) };
  }
  const supabase = await getSupabase();
  const [{ data: plan, error: planError }, { data: rows, error: stopsError }] = await Promise.all([
    supabase.from('trip_plans').select('*').eq('id', tripPlanId).single(),
    supabase.from('trip_plan_stops').select('*').eq('trip_plan_id', tripPlanId).order('position', { ascending: true }),
  ]);
  if (planError) throw planError;
  if (stopsError) throw stopsError;
  const stops = settleStops(tripPlanId, rows);
  // A group's trip without a party takes its group's headcount (see circleParties).
  if (stops?.length && noParty(stops[0].choices)) {
    const party = (await circleParties(supabase, [tripPlanId])).get(tripPlanId) || 0;
    if (party) return { ...plan, stops: stops.map((s, i) => (i === 0 ? { ...s, choices: withCircleParty(s.choices, party) } : s)) };
  }
  return { ...plan, stops };
}

export async function createTripPlan(userId, label) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from('trip_plans')
    .insert({ user_id: userId, label: label || null })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

export async function renameTripPlan(id, label) {
  const supabase = await getSupabase();
  const { error } = await supabase
    .from('trip_plans')
    .update({ label, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteTripPlan(id) {
  const supabase = await getSupabase();
  const { error } = await supabase.from('trip_plans').delete().eq('id', id);
  if (error) throw error;
}

/** Who a plan belongs to. One indexed read, so the invariant below can be
 *  worked out here rather than trusted from the caller. Falls back to the
 *  caller's own id when the row cannot be read, which is the pre-020
 *  behaviour and is always right for a trip you own. */
async function planOwnerId(tripPlanId, fallback) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from('trip_plans')
    .select('user_id')
    .eq('id', tripPlanId)
    .maybeSingle();
  if (error || !data?.user_id) return fallback;
  return data.user_id;
}

/**
 * Replaces the full stop list for a trip plan.
 *
 * THE user_id ON EVERY STOP IS THE PLAN OWNER'S, never the writer's. The
 * owner's own select policy filters on the stop's user_id, so a stop a
 * co-planner wrote under their own id would be invisible to the person whose
 * trip it is: they would watch a city get added and see nothing. Migration
 * 020's insert check enforces the same rule from the other side, so the two
 * cannot drift.
 *
 * Trip plans have only a handful of stops, so delete-and-reinsert is simpler
 * and cheap, no need for granular per-stop update plumbing.
 */
export async function saveTripPlanStops(tripPlanId, userId, stops) {
  const ownerId = await planOwnerId(tripPlanId, userId);
  const supabase = await getSupabase();
  const { error: deleteError } = await supabase
    .from('trip_plan_stops')
    .delete()
    .eq('trip_plan_id', tripPlanId);
  if (deleteError) throw deleteError;

  if (!stops.length) return;

  const rows = stops.map((stop, index) => ({
    trip_plan_id: tripPlanId,
    user_id: ownerId,
    position: index,
    destination_id: stop.destinationId,
    city: stop.city,
    country: stop.country,
    arrive_date: stop.arriveDate,
    depart_date: stop.departDate,
    transport_mode: stop.transportMode || null,
    transport_notes: stop.transportNotes || null,
    choices: stop.choices || {},
  }));

  const { error: insertError } = await supabase.from('trip_plan_stops').insert(rows);
  if (insertError) throw insertError;

  const { error: touchError } = await supabase
    .from('trip_plans')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', tripPlanId);
  if (touchError) throw touchError;
}

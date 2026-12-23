/**
 * circles.js, kringen: a lasting group of friends that proposes trips, votes
 * them up or down, marks the dates it can travel and compares each member's
 * fare (G16, decision 0017, migration 078).
 *
 * Every rule that keeps a kring private is in SQL: only the owner invites,
 * only accepted friends of the owner, and each member writes only their own
 * votes, dates and home airport.
 *
 * Works before 078 is applied: a missing table or function answers
 * `{ missing: true, circles: [] }`, and the Vrienden page shows no Kringen
 * section rather than an error, the way groupTrips.js does for 055.
 *
 * Under ?friendsmock the Together store never calls this module: its
 * fixture (src/together/circleMock.js) stands in and changes in memory.
 */
import { getSupabase } from '../lib/supabaseClient.js';
import { seatFromRow } from './groupSeats.js';
import { isMissing } from './friendVisibility.js';
import { createTripPlan, saveTripPlanStops } from './tripPlanStorage.js';
import { inviteCoplanner } from './coplanners.js';
import { groupLink } from './groupLinks.js';
import { circleTripStop } from '../together/circle/circleTrip.js';

const MISSING = { missing: true, circles: [] };

/* A kring link (#circle=<id>, with 082 also &k=<token>): read, held and
 * answered in groupLinks.js. */
const CIRCLE_PARAM = 'circle';
const CIRCLE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function circleLink(id, token = null) {
  // With 082's key anyone with the link can join (groupLinks.js).
  if (token) { const keyed = groupLink('circle', id, token); if (keyed) return keyed; }
  if (typeof window === 'undefined' || !CIRCLE_ID.test(id || '')) return null;
  return `${window.location.origin}${window.location.pathname}#${CIRCLE_PARAM}=${id}`;
}

/** Your kringen with everything the screens draw. */
export async function listCircles(userId) {
  const supabase = await getSupabase();
  if (!supabase || !userId) return MISSING;
  const { data: rows, error } = await supabase
    .from('circles')
    .select('id, owner_id, name, created_at, invite_token')
    .order('created_at', { ascending: false });
  if (error) {
    if (!isMissing(error)) console.warn('[circles] could not read kringen:', error.message || error);
    return MISSING;
  }
  if (!rows?.length) return { missing: false, circles: [] };
  const ids = rows.map((c) => c.id);
  const [people, proposals, votes, avail, seats] = await Promise.all([
    supabase.rpc('circle_people'),
    supabase.from('circle_proposals').select('id, circle_id, destination_id, created_by, created_at').in('circle_id', ids).order('created_at'),
    supabase.from('circle_votes').select('circle_id, proposal_id, user_id, value').in('circle_id', ids),
    supabase.from('circle_availability').select('id, circle_id, user_id, start_date, end_date').in('circle_id', ids).order('start_date'),
    // 083: named seats for people not on Viantra yet; none before it is applied.
    supabase.from('circle_seats').select('id, circle_id, name, created_by, claimed_by, created_at').in('circle_id', ids).is('claimed_by', null).order('created_at'),
  ]);
  const by = (res) => {
    const m = new Map();
    for (const r of res?.data || []) { if (!m.has(r.circle_id)) m.set(r.circle_id, []); m.get(r.circle_id).push(r); }
    return m;
  };
  const peopleBy = by(people);
  const propBy = by(proposals);
  const voteBy = by(votes);
  const availBy = by(avail);
  const seatBy = by(seats);
  const circles = rows.map((c) => {
    const members = (peopleBy.get(c.id) || []).map((p) => ({
      userId: p.user_id, status: p.status, handle: p.handle, name: p.display_name || `@${p.handle}`,
      emoji: p.avatar_emoji || '', homeAirport: p.home_airport || null,
    }));
    const myStatus = c.owner_id === userId ? 'joined' : (members.find((m) => m.userId === userId)?.status || 'invited');
    return {
      id: c.id,
      name: c.name,
      ownerId: c.owner_id,
      createdAt: c.created_at,
      inviteToken: c.invite_token || null, // 082: the join link's key
      myStatus,
      members,
      proposals: (propBy.get(c.id) || []).map((p) => ({ id: p.id, destId: p.destination_id, createdBy: p.created_by, created_at: p.created_at })),
      votes: voteBy.get(c.id) || [],
      availability: availBy.get(c.id) || [],
      seats: (seatBy.get(c.id) || []).map(seatFromRow),
    };
  });
  return { missing: false, circles };
}

/** A new kring with its first invitations. Returns the id. `id` and
 *  `token` may come from the screen, so its link can be shared in the same
 *  tap that makes the kring (082; a tap's share sheet cannot wait). */
export async function createCircle(userId, name, friendIds = [], { id: givenId = null, token = null } = {}) {
  const supabase = await getSupabase();
  // The id is made here and the insert asks nothing back: with RETURNING the
  // read rule asks circle_role(), whose snapshot cannot see the row being
  // inserted yet, so Postgres refused every new kring with 42501 (owner
  // 2026-12-09, "lukte niet"; K1-078-a predicted it). No migration needed.
  const data = { id: givenId || crypto.randomUUID() };
  const row = { id: data.id, owner_id: userId, name: String(name || '').trim().slice(0, 40) };
  if (token) row.invite_token = token;
  const { error } = await supabase.from('circles').insert(row);
  if (error) throw error;
  await addCircleInvites(data.id, userId, friendIds);
  return data.id;
}

/** Invite more friends to your kring; one already there is left alone. */
export async function addCircleInvites(circleId, userId, friendIds = []) {
  if (!friendIds.length) return;
  const supabase = await getSupabase();
  const { error } = await supabase.from('circle_members').upsert(
    friendIds.map((id) => ({ circle_id: circleId, user_id: id, invited_by: userId, status: 'invited' })),
    { onConflict: 'circle_id,user_id', ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function respondCircleInvite(circleId, userId, yes) {
  const supabase = await getSupabase();
  const q = yes
    ? supabase.from('circle_members').update({ status: 'joined', responded_at: new Date().toISOString() })
    : supabase.from('circle_members').delete();
  const { error } = await q.eq('circle_id', circleId).eq('user_id', userId);
  if (error) throw error;
}

/**
 * Leave a circle (owner's answer 11, 2026-12-04). 078 already lets a member
 * delete their own row (the same delete as declining). Their votes and days
 * go first, while they still may (their own rows; after leaving no policy
 * lets them), so the group's ranking and best window no longer count them;
 * 080's private limit goes with the row by itself. Not for the owner: there
 * is no handing over, so the owner's menu has no Leave.
 */
export async function leaveCircle(circleId, userId) {
  const supabase = await getSupabase();
  for (const table of ['circle_votes', 'circle_availability']) {
    const { error } = await supabase.from(table).delete().eq('circle_id', circleId).eq('user_id', userId);
    if (error) throw error;
  }
  const { error } = await supabase.from('circle_members').delete().eq('circle_id', circleId).eq('user_id', userId);
  if (error) throw error;
}

export async function addProposal(circleId, destId) {
  const supabase = await getSupabase();
  const { error } = await supabase.from('circle_proposals').insert({ circle_id: circleId, destination_id: destId });
  if (error) throw error;
}

export async function deleteProposal(proposalId) {
  const supabase = await getSupabase();
  const { error } = await supabase.from('circle_proposals').delete().eq('id', proposalId);
  if (error) throw error;
}

/** Your vote on a proposal: 1, -1, or 0 to take it back. */
export async function castCircleVote(circleId, proposalId, userId, value) {
  const supabase = await getSupabase();
  if (!value) {
    const { error } = await supabase.from('circle_votes').delete().eq('proposal_id', proposalId).eq('user_id', userId);
    if (error) throw error;
    return;
  }
  // Change the vote first, insert only when there is none. An upsert would
  // also try to update circle_id, proposal_id and user_id, which migration
  // 078 rightly does not grant (members may change only value and updated_at).
  const now = new Date().toISOString();
  const { data, error: uErr } = await supabase.from('circle_votes')
    .update({ value, updated_at: now })
    .eq('proposal_id', proposalId).eq('user_id', userId)
    .select('proposal_id');
  if (uErr) throw uErr;
  if (data && data.length) return;
  const { error } = await supabase.from('circle_votes').insert(
    { circle_id: circleId, proposal_id: proposalId, user_id: userId, value, updated_at: now },
  );
  if (error) throw error;
}

/** Your date ranges, replaced as a whole ([{ start, end }], at most 20). */
export async function setMyAvailability(circleId, userId, ranges) {
  const supabase = await getSupabase();
  const { error: dErr } = await supabase.from('circle_availability').delete().eq('circle_id', circleId).eq('user_id', userId);
  if (dErr) throw dErr;
  const rows = (ranges || []).slice(0, 20).map((r) => ({ circle_id: circleId, user_id: userId, start_date: r.start, end_date: r.end }));
  if (!rows.length) return;
  const { error } = await supabase.from('circle_availability').insert(rows);
  if (error) throw error;
}

export async function setMyHomeAirport(circleId, userId, code) {
  const supabase = await getSupabase();
  const iata = code && /^[A-Z]{3}$/.test(code) ? code : null;
  const { error } = await supabase.from('circle_members')
    .update({ home_airport: iata, updated_at: new Date().toISOString() })
    .eq('circle_id', circleId).eq('user_id', userId);
  if (error) throw error;
}

/**
 * Make the trip: a trip plan at the chosen place and dates, with the other
 * joined members invited as co-planners through the coplan flow (each is an
 * accepted friend of the owner, which is what 020 requires). Owner only.
 * Returns the new plan id.
 *
 * K1 round 4 (lane G): `choices` is the group's style for the first stop
 * (together/circle/groupPricer.js tripChoicesOf: the party, the price
 * request, the way and the style's label), so the trip prices as the group
 * did and not as two people at the viewer's bed. Without it the stop still
 * holds the group's joined headcount (circleTrip.js).
 */
export async function makeCircleTrip(circle, userId, { destId, city, country, start, end, choices = null }) {
  const planId = await createTripPlan(userId, circle.name);
  const party = (circle.members || []).filter((m) => m.status === 'joined').length;
  await saveTripPlanStops(planId, userId, [circleTripStop({ destId, city, country, start, end, choices, party })]);
  for (const m of circle.members) {
    if (m.userId === userId || m.status !== 'joined') continue;
    try { await inviteCoplanner(planId, userId, m.userId); } catch (err) {
      if (err?.code !== 'ALREADY_ON_TRIP') console.warn('[circles] could not invite a member:', err?.message || err);
    }
  }
  return planId;
}

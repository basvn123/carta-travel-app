/**
 * circlePlans.js, what migration 080 adds to a circle (K1, Friends, decision 1
 * of the reel tabs v2 Friends plan; `supabase/migrations/080_circle_plans.sql`,
 * notes in `.work/2026-11-29-reel-tabs-v2/migration-080-notes.md`):
 *
 *   in / maybe / out on each face   circle_members.reply, rpc circle_set_reply
 *   "Reply by"                      circles.reply_by (the owner sets it)
 *   "Vote by"                       circles.vote_by (the owner sets it; on Where)
 *   "My limit", private             circle_budgets.max_trip (your own row only)
 *   a way and a town per person     circle_members.travel_way, start_town
 *
 * 080 is written but the owner applies it. Until then every part of it hides
 * itself: once a session a cheap call asks whether 080 is there
 * (`circle_budget_fit` on the zero id answers [] when it is, PGRST202 when it
 * is not) and no 080 column is read before that call said yes, since a
 * missing column fails the whole read (42703). An unknown answer (offline)
 * shows nothing and asks again next time.
 *
 * Under ?friendsmock=circle080 the probe answers "applied" and a small fixture
 * in memory stands in (Léa said maybe; reply by 6 June 2027; vote by 20 June
 * 2027; no limit set); ?friendsmock=circle080out is the same with Mia asked
 * and out (circleMock.js). Every other ?friendsmock answers "not applied".
 * Nothing is faked outside it.
 */
import { useCallback, useEffect, useState } from 'react';
import { getSupabase } from '../../lib/supabaseClient.js';
import { FRIENDS_MOCK, IS_FRIENDS_MOCK, MOCK_ME } from '../friendsMock.js';

const ZERO = '00000000-0000-0000-0000-000000000000';
export const REPLIES = ['in', 'maybe', 'out'];
export const LIMIT_MAX = 99999;

// One answer a session: null (not asked), a promise (asking), true or false.
let probed = null;

/** -> true (080 is there), false (it is not), null (could not tell). */
export async function circlePlansReady() {
  // circle081 (circleDecided.js) is 080 and 081 applied.
  if (IS_FRIENDS_MOCK) return FRIENDS_MOCK === 'circle080' || FRIENDS_MOCK === 'circle080out' || FRIENDS_MOCK === 'circle081';
  if (probed === true || probed === false) return probed;
  if (probed) return probed;
  probed = (async () => {
    const supabase = await getSupabase();
    if (!supabase) return null;
    const { error } = await supabase.rpc('circle_budget_fit', { p_circle: ZERO, p_price: 1 });
    if (!error) return true;
    if (error.code === 'PGRST202' || error.code === '42883') return false;
    return null;
  })().then((v) => { probed = v === null ? null : v; return v; }, () => { probed = null; return null; });
  return probed;
}

/* The ?friendsmock=circle080 fixture, changed in memory by the writes. */
const MOCK = {
  'c-unif': {
    replyBy: '2027-06-06', voteBy: '2027-06-20', limit: null,
    // Mia is a member only under circle080out: asked, and she said out.
    replies: { [MOCK_ME]: 'in', 'u-sam': 'in', 'u-jo': 'in', 'u-ana': 'in', 'u-lea': 'maybe', 'u-mia': 'out' },
    // Each joined member's way and start town (Ana goes by car, Jo from Eindhoven).
    ways: { [MOCK_ME]: 'plane', 'u-sam': 'plane', 'u-jo': 'plane', 'u-ana': 'car' },
    towns: { [MOCK_ME]: 'Brussels', 'u-sam': 'Brussels', 'u-jo': 'Eindhoven', 'u-ana': 'Brussels' },
  },
  // Ana's circle: you are a member, so you read her Vote by and cannot set it.
  'c-family': { replyBy: null, voteBy: '2027-06-20', replies: {}, limit: null, ways: {}, towns: {} },
};
const mockOf = (id) => {
  if (!MOCK[id]) MOCK[id] = { replyBy: null, voteBy: null, replies: {}, limit: null, ways: {}, towns: {} };
  return MOCK[id];
};

/** The ways a member can travel by (the Plan flow's WAYS, 080's travel_way). */
export const WAYS = ['any', 'plane', 'train', 'car'];

/** -> { replyBy, voteBy, replies, limit, ways: { [userId]: way }, towns: { [userId]: town } } for one circle. */
export async function loadCirclePlan(circleId, userId) {
  if (IS_FRIENDS_MOCK) {
    const m = mockOf(circleId);
    return { replyBy: m.replyBy, voteBy: m.voteBy, replies: { ...m.replies }, limit: m.limit, ways: { ...m.ways }, towns: { ...m.towns } };
  }
  const supabase = await getSupabase();
  if (!supabase || !userId) throw new Error('offline');
  const [c, members, budget] = await Promise.all([
    supabase.from('circles').select('id, reply_by, vote_by').eq('id', circleId).maybeSingle(),
    supabase.from('circle_members').select('user_id, reply, travel_way, start_town').eq('circle_id', circleId),
    supabase.from('circle_budgets').select('circle_id, max_trip').eq('user_id', userId).eq('circle_id', circleId).maybeSingle(),
  ]);
  for (const r of [c, members, budget]) if (r.error) throw r.error;
  const replies = {};
  const ways = {};
  const towns = {};
  for (const r of members.data || []) {
    if (r.reply) replies[r.user_id] = r.reply;
    if (r.travel_way) ways[r.user_id] = r.travel_way;
    if (r.start_town) towns[r.user_id] = r.start_town;
  }
  return { replyBy: c.data?.reply_by || null, voteBy: c.data?.vote_by || null, replies, limit: budget.data?.max_trip ?? null, ways, towns };
}

/** Your way and start town (080's own-row update, as setMyHomeAirport);
 *  a town is a name only here, so no point or country is sent. */
export async function setCircleWay(circleId, userId, { way, town } = {}) {
  if (way !== undefined && way !== null && !WAYS.includes(way)) throw new Error('bad_way');
  const name = town === undefined ? undefined : (String(town || '').trim().slice(0, 80) || null);
  if (IS_FRIENDS_MOCK) {
    const m = mockOf(circleId);
    if (way !== undefined) m.ways[MOCK_ME] = way;
    if (name !== undefined) m.towns[MOCK_ME] = name;
    return;
  }
  const supabase = await getSupabase();
  if (!supabase || !userId) throw new Error('offline');
  const patch = { updated_at: new Date().toISOString() };
  if (way !== undefined) patch.travel_way = way;
  if (name !== undefined) Object.assign(patch, { start_town: name, start_iso2: null, start_lat: null, start_lon: null });
  const { error } = await supabase.from('circle_members').update(patch).eq('circle_id', circleId).eq('user_id', userId);
  if (error) throw error;
}

/** Your answer: 'in', 'maybe', 'out', or null to take it back. */
export async function setCircleReply(circleId, reply) {
  if (reply !== null && !REPLIES.includes(reply)) throw new Error('bad_reply');
  if (IS_FRIENDS_MOCK) { mockOf(circleId).replies[MOCK_ME] = reply; return { reply }; }
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc('circle_set_reply', { p_circle: circleId, p_reply: reply });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

/** The owner's "Reply by" date (yyyy-mm-dd), or null to clear it. */
export async function setCircleReplyBy(circleId, date) {
  if (IS_FRIENDS_MOCK) { mockOf(circleId).replyBy = date || null; return; }
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { error } = await supabase.from('circles').update({ reply_by: date || null, updated_at: new Date().toISOString() }).eq('id', circleId);
  if (error) throw error;
}

/** The owner's "Vote by" date (yyyy-mm-dd), or null to clear it. 078's
 *  update policy is the owner's, so anyone else matches no row. */
export async function setCircleVoteBy(circleId, date) {
  if (IS_FRIENDS_MOCK) { mockOf(circleId).voteBy = date || null; return; }
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { error } = await supabase.from('circles').update({ vote_by: date || null, updated_at: new Date().toISOString() }).eq('id', circleId);
  if (error) throw error;
}

/** Your private limit for the whole trip, whole euros; null clears it.
 *  Update, then insert when nothing matched (the update grant covers only
 *  max_trip and updated_at, so an upsert would be refused). */
export async function setCircleLimit(circleId, userId, euros) {
  const v = euros == null ? null : Math.round(Number(euros));
  if (v != null && !(v >= 1 && v <= LIMIT_MAX)) throw new Error('bad_limit');
  if (IS_FRIENDS_MOCK) { mockOf(circleId).limit = v; return; }
  const supabase = await getSupabase();
  if (!supabase || !userId) throw new Error('offline');
  const rows = supabase.from('circle_budgets');
  if (v == null) {
    const { error } = await rows.delete().eq('circle_id', circleId).eq('user_id', userId);
    if (error) throw error;
    return;
  }
  const { data, error } = await rows.update({ max_trip: v, updated_at: new Date().toISOString() })
    .eq('circle_id', circleId).eq('user_id', userId).select('circle_id');
  if (error) throw error;
  if (data?.length) return;
  const ins = await supabase.from('circle_budgets').insert({ circle_id: circleId, user_id: userId, max_trip: v });
  if (ins.error) throw ins.error;
}

/**
 * "Costs, shared" after Make the trip (080's `circle_costs_group`, owner
 * only): the made trip's group with the circle's joined members in it, so
 * the trip's Costs tab and Settle up read one shared list
 * (`costs/pickBackend.js` picks the group ledger for a booked plan). Call
 * only after the probe said yes. -> the group trip's id.
 */
export async function circleCostsGroup(circleId, planId) {
  if (IS_FRIENDS_MOCK) return 'g-circle';
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc('circle_costs_group', { p_circle: circleId, p_plan: planId });
  if (error) throw error;
  if (!data?.ok) throw new Error(data?.error || 'failed');
  return data.group;
}

/**
 * One circle's 080 parts for a screen. `ready` is false or null until the
 * probe said yes and the read came back; a screen draws none of them then.
 */
export function useCirclePlan(circleId, userId) {
  const [st, setSt] = useState({ ready: false, replyBy: null, voteBy: null, replies: {}, limit: null, ways: {}, towns: {} });
  const load = useCallback(async () => {
    const ok = await circlePlansReady();
    if (!ok || !circleId) return;
    try {
      const p = await loadCirclePlan(circleId, userId);
      setSt({ ready: true, ...p });
    } catch { /* unknown: show none of it */ }
  }, [circleId, userId]);
  useEffect(() => {
    let live = true;
    (async () => { if (live) await load(); })();
    return () => { live = false; };
  }, [load]);
  return { ...st, reload: load };
}

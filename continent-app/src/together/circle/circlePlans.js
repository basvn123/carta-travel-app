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
 * and out (circleMock.js). Since round 4 (080 is live) every ?friendsmock
 * answers "applied" except ?friendsmock=circle, kept as the before-080 state.
 * Nothing is faked outside it.
 *
 * K1 round 4, migration 086 (`supabase/migrations/086_circle_plan.sql`):
 *
 *   the voting deadline         circles.vote_ends_at (the owner sets it; in
 *                               step with vote_by), the VoteClock on Where
 *   "Stemmen sluiten"           circles.votes_closed_at, rpc circle_close_votes
 *   the owner's tie pick        circles.chosen_proposal_id, rpc circle_choose
 *   the group's travel style    circles.travel_style and travel_style_rev, rpc
 *                               circle_set_style (lane G's group style page)
 *   "Akkoord" on that style     circle_style_ok rows, rpc circle_style_ok
 *
 * 086 is written but the owner applies it. Until then `has086` is false and
 * none of it is drawn: its own probe selects circles.travel_style_rev once a
 * session (42703 when the column is not there). Under ?friendsmock the
 * fixture answers "applied" with the 080 rule above; ?friendsmock=circle-soon
 * puts the deadline 5 hours away (the clock ticks), ?friendsmock=circle-closed
 * has voting closed by the owner.
 */
import { useCallback, useEffect, useState } from 'react';
import { getSupabase } from '../../lib/supabaseClient.js';
import { FRIENDS_MOCK, IS_FRIENDS_MOCK, MOCK_ME } from '../friendsMock.js';

const ZERO = '00000000-0000-0000-0000-000000000000';
export const REPLIES = ['in', 'maybe', 'out'];
export const LIMIT_MAX = 99999;

// One answer a session: null (not asked), a promise (asking), true or false.
let probed = null;
let probed086 = null;

// ?friendsmock=circle is the circle before 080, for the old checks; every
// other value is today's project (080 and 081 live) plus 086.
const MOCK_APPLIED = FRIENDS_MOCK !== 'circle';

/** -> true (080 is there), false (it is not), null (could not tell). */
export async function circlePlansReady() {
  if (IS_FRIENDS_MOCK) return MOCK_APPLIED;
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

/** -> true (086 is there), false (it is not), null (could not tell). */
export async function circlePlan086Ready() {
  if (IS_FRIENDS_MOCK) return MOCK_APPLIED;
  if (probed086 === true || probed086 === false) return probed086;
  if (probed086) return probed086;
  probed086 = (async () => {
    const supabase = await getSupabase();
    if (!supabase) return null;
    const { error } = await supabase.from('circles').select('travel_style_rev').limit(1);
    if (!error) return true;
    if (error.code === '42703' || error.code === 'PGRST204') return false;
    return null;
  })().then((v) => { probed086 = v === null ? null : v; return v; }, () => { probed086 = null; return null; });
  return probed086;
}

// The fixture's deadline: the next Sunday at 20:00 that is more than a day
// and a half away, so the clock reads "zo 20:00" and does not tick;
// circle-soon is 5 hours away (ticking), circle-closed is closed by the owner.
function mockDeadline() {
  const d = new Date();
  if (FRIENDS_MOCK === 'circle-soon') return new Date(d.getTime() + 5 * 3600000).toISOString();
  d.setHours(20, 0, 0, 0);
  do d.setDate(d.getDate() + 1); while (d.getDay() !== 0 || d.getTime() - Date.now() < 36 * 3600000);
  return d.toISOString();
}
const mock086 = () => ({
  voteEndsAt: mockDeadline(),
  votesClosedAt: FRIENDS_MOCK === 'circle-closed' ? new Date(Date.now() - 3600000).toISOString() : null,
  chosenId: null, style: null, styleRev: 0, styleOks: {},
});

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
  // Round 4 (comp v7): mama said maybe, the others are in; your limit is 900.
  'c-family': {
    replyBy: null, voteBy: '2027-06-20', limit: 900,
    replies: { [MOCK_ME]: 'in', 'u-sam': 'in', 'u-ana': 'in', 'u-mama': 'maybe' }, ways: {}, towns: {},
  },
};
const mockOf = (id) => {
  if (!MOCK[id]) MOCK[id] = { replyBy: null, voteBy: null, replies: {}, limit: null, ways: {}, towns: {} };
  if (!MOCK[id].p86) {
    MOCK[id].p86 = mock086();
    // Lane G, ?friendsmock=groupstyle (comp v8 V8GroepStijlLid): Ana chose
    // Familie's style (a dorm bed, souvenirs), Sam agreed; you have not yet.
    // K1 round 5, lane S, ?friendsmock=groupstyle5: the same, plus Unif's
    // style chosen by you, so Reisstijlen's "Van je groepen" lists two.
    if (FRIENDS_MOCK === 'groupstyle5' && id === 'c-unif') {
      Object.assign(MOCK[id].p86, {
        style: {
          name: 'Met z’n allen', nameKey: '', tone: 'mist', who: { kind: 'group', adults: 4, kids: 0, babies: 0 },
          stay: 'home', lifestyle: null, way: 'train', ways: ['train'], extras: { souvenirs: 0, buffer_pct: 0 },
        },
        styleRev: 1,
        styleOks: {},
      });
    }
    if ((FRIENDS_MOCK === 'groupstyle' || FRIENDS_MOCK === 'groupstyle5') && id === 'c-family') {
      Object.assign(MOCK[id].p86, {
        style: {
          name: 'Met de vrienden', nameKey: '', tone: 'mist', who: { kind: 'group', adults: 4, kids: 0, babies: 0 },
          stay: 'dorm', lifestyle: null, way: 'plane', ways: ['plane'], extras: { souvenirs: 25, buffer_pct: 0 },
        },
        styleRev: 1,
        styleOks: { 'u-sam': 1 },
      });
    }
  }
  return MOCK[id];
};

const EMPTY_086 = { has086: false, voteEndsAt: null, votesClosedAt: null, chosenId: null, style: null, styleRev: 0, styleOks: {} };

/** -> 086's part of one circle: { has086, voteEndsAt, votesClosedAt, chosenId, style, styleRev, styleOks: { [userId]: rev } }. */
export async function loadCircle086(circleId) {
  if (!(await circlePlan086Ready())) return EMPTY_086;
  if (IS_FRIENDS_MOCK) {
    const m = mockOf(circleId).p86;
    return { has086: true, ...m, styleOks: { ...m.styleOks } };
  }
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const [c, oks] = await Promise.all([
    supabase.from('circles').select('id, vote_ends_at, votes_closed_at, chosen_proposal_id, travel_style, travel_style_rev').eq('id', circleId).maybeSingle(),
    supabase.from('circle_style_ok').select('user_id, style_rev').eq('circle_id', circleId),
  ]);
  if (c.error) throw c.error;
  const styleOks = {};
  // A failed read of the approvals only hides the approvals.
  for (const r of oks.error ? [] : oks.data || []) styleOks[r.user_id] = r.style_rev;
  return {
    has086: true,
    voteEndsAt: c.data?.vote_ends_at || null,
    votesClosedAt: c.data?.votes_closed_at || null,
    chosenId: c.data?.chosen_proposal_id || null,
    style: c.data?.travel_style || null,
    styleRev: c.data?.travel_style_rev ?? 0,
    styleOks,
  };
}

// An rpc of 086 answers { ok } or { error }; a missing function (086 not
// live) is PGRST202 or 42883 and throws like any other failure.
async function rpc086(name, args) {
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  if (data?.error) throw Object.assign(new Error(data.error), { code: data.error, data });
  return data;
}

/** The owner's voting deadline (an ISO time), or null to clear it. The
 *  database keeps 080's vote_by date in step with it (Brussels time). */
export async function setCircleVoteEnd(circleId, iso) {
  if (IS_FRIENDS_MOCK) {
    const m = mockOf(circleId);
    m.p86.voteEndsAt = iso || null;
    m.voteBy = iso ? iso.slice(0, 10) : null;
    return;
  }
  const supabase = await getSupabase();
  if (!supabase) throw new Error('offline');
  const { error } = await supabase.from('circles').update({ vote_ends_at: iso || null, updated_at: new Date().toISOString() }).eq('id', circleId);
  if (error) throw error;
}

/** "Stemmen sluiten" (true) and its undo (false); the owner's only. */
export async function closeCircleVotes(circleId, closed = true) {
  if (IS_FRIENDS_MOCK) { mockOf(circleId).p86.votesClosedAt = closed ? new Date().toISOString() : null; return; }
  await rpc086('circle_close_votes', { c: circleId, p_closed: Boolean(closed) });
}

/** The owner's pick among the places tied at the top, or null. */
export async function chooseCircleProposal(circleId, proposalId) {
  if (IS_FRIENDS_MOCK) { mockOf(circleId).p86.chosenId = proposalId || null; return; }
  await rpc086('circle_choose', { c: circleId, p_proposal: proposalId || null });
}

/** The owner sets the group's travel style (only its priced fields), or null
 *  to clear it. -> the new rev; every approval is cleared. */
export async function setCircleStyle(circleId, style) {
  if (IS_FRIENDS_MOCK) {
    const m = mockOf(circleId).p86;
    m.style = style || null;
    m.styleRev += 1;
    m.styleOks = {};
    return m.styleRev;
  }
  const data = await rpc086('circle_set_style', { c: circleId, p_style: style || null });
  return data?.rev ?? null;
}

/** "Akkoord": a member agrees to the style as it is at `rev`; an older rev
 *  answers 'stale'. */
export async function okCircleStyle(circleId, rev) {
  if (IS_FRIENDS_MOCK) {
    const m = mockOf(circleId).p86;
    if (rev !== m.styleRev || !m.style) throw Object.assign(new Error('stale'), { code: 'stale' });
    m.styleOks[MOCK_ME] = rev;
    return;
  }
  await rpc086('circle_style_ok', { c: circleId, p_rev: rev });
}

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
 * With 086 the same state carries `has086` and its fields (loadCircle086).
 * `settled` turns true once the answer is in, whatever it was (no 080, a
 * failed read), so a screen that waits for it never waits for good.
 */
export function useCirclePlan(circleId, userId) {
  const [st, setSt] = useState({ ready: false, settled: false, replyBy: null, voteBy: null, replies: {}, limit: null, ways: {}, towns: {}, ...EMPTY_086 });
  const load = useCallback(async () => {
    const ok = await circlePlansReady();
    if (!ok || !circleId) { setSt((s) => (s.settled ? s : { ...s, settled: true })); return; }
    try {
      const p = await loadCirclePlan(circleId, userId);
      // 086 is its own read, so a project without it still shows all of 080.
      let p86 = EMPTY_086;
      try { p86 = await loadCircle086(circleId); } catch { /* unknown: none of 086 */ }
      setSt({ ready: true, settled: true, ...p, ...p86 });
    } catch { setSt((s) => (s.settled ? s : { ...s, settled: true })); /* unknown: show none of it */ }
  }, [circleId, userId]);
  useEffect(() => {
    let live = true;
    (async () => { if (live) await load(); })();
    return () => { live = false; };
  }, [load]);
  return { ...st, reload: load };
}

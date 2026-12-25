/**
 * whereView.js, the Where step of a circle as plain data (K1, reel tabs v2,
 * checkpoint E, `friends-circle-3-where-a*.png`). Pure, node-tested
 * (`tests/circleWhere.test.mjs`).
 *
 * The order and the leader are `rankProposals`' (decision 3 of the Friends
 * plan: score = For minus against, a tie goes to the earlier proposal), so
 * the owner's pill picks the same place the app picked before. The pill
 * says the count of For.
 *
 *   state   'none' no place yet, 'nobody' no vote at all, 'tie' the top
 *           places have the same score, 'lead' one place is ahead
 *   chip    per place: 'leads', 'tied' or ''
 *   tally   per place: who is for, who is against (user ids)
 *   voted   the members who cast any vote, in the members' order
 *
 * "A tie: the owner decides" is never said (owner NO): at a tie the owner's
 * pill stays "Choose <first in rank>" and everyone else reads that it is tied.
 */
import { monthOk } from '../../lib/monthScore.js';

export function whereView(ranked, votes, members) {
  const list = ranked || [];
  const people = members || [];
  const forBy = new Map();
  const againstBy = new Map();
  const voters = new Set();
  for (const v of votes || []) {
    const value = Number(v?.value);
    if (value !== 1 && value !== -1) continue;
    voters.add(v.user_id);
    const m = value === 1 ? forBy : againstBy;
    if (!m.has(v.proposal_id)) m.set(v.proposal_id, []);
    m.get(v.proposal_id).push(v.user_id);
  }
  const order = (ids) => people.map((p) => p.userId).filter((id) => ids.includes(id));
  const tally = Object.fromEntries(list.map((p) => [p.id, {
    for: order(forBy.get(p.id) || []),
    against: order(againstBy.get(p.id) || []),
  }]));
  const voted = people.filter((p) => voters.has(p.userId)).map((p) => p.userId);
  const lead = list[0] || null;
  let state = 'lead';
  if (!lead) state = 'none';
  else if (!voted.length) state = 'nobody';
  else if (list.length > 1 && list[1].score === lead.score) state = 'tie';
  const top = lead ? lead.score : 0;
  const chip = Object.fromEntries(list.map((p) => {
    if (state === 'tie') return [p.id, p.score === top ? 'tied' : ''];
    // A place only leads with more For than against, as the old list's tag.
    if (state === 'lead') return [p.id, p === lead && p.score > 0 ? 'leads' : ''];
    return [p.id, ''];
  }));
  return {
    state,
    lead,
    chip,
    tally,
    voted,
    total: people.length,
    forLead: lead ? (tally[lead.id]?.for.length || 0) : 0,
  };
}

/**
 * The place the group goes to (K1 round 4, migration 086): the first in
 * rank, unless the top is tied and the owner picked one of the tied places
 * (circles.chosen_proposal_id). A pick that is no longer tied for the top
 * (a later vote broke the tie) is ignored, so the leader stays derived on
 * read and no client write races.
 */
export function leadOf(ranked, chosenId = null) {
  const list = ranked || [];
  const top = list[0] || null;
  if (!top || !chosenId) return top;
  const pick = list.find((p) => p.id === chosenId);
  return pick && pick.score === top.score ? pick : top;
}

/**
 * The swipe deck of Where (K1 round 4): the places I have not marked yet,
 * in the order they were proposed, so every member meets them in the same
 * order and a place added late joins the end.
 */
export function deckOf(ranked, me) {
  if (me == null) return [];
  const time = (p) => { const n = Date.parse(p?.created_at || ''); return Number.isFinite(n) ? n : Infinity; };
  return (ranked || []).filter((p) => !p.mine).sort((a, b) => time(a) - time(b));
}

/**
 * The leader after my vote on one place would change to `value`, so a tap
 * can tick lightly or firmly ("confirm when the leader changes").
 */
export function leaderAfter(rank, proposals, votes, me, pid, value) {
  const rows = rank(proposals, votes, { me, values: { [pid]: value } });
  return rows[0]?.id ?? null;
}

/**
 * What a place costs me, "all in, for you" (owner's YES, decision 1): my
 * return fare from my own airport plus the place's day price for the
 * circle's nights. A missing part is null, said as "Not yet" and left out
 * of the sum; `complete` says whether both parts are in.
 *
 *   fare     my return fare in euros, or null (no airport, no swept fare)
 *   dayEur   the place's day price a person, or null
 *   nights   the circle's best window in nights, or null (no window)
 */
export function allIn({ fare = null, dayEur = null, nights = null } = {}) {
  const ok = (v) => Number.isFinite(v) && v >= 0;
  const flight = ok(fare) ? Math.round(fare) : null;
  // The day price is rounded first, as it is printed ("€105 a day"), so the
  // nights times the printed price is the printed sum.
  const stay = ok(dayEur) && Number.isInteger(nights) && nights > 0 ? Math.round(dayEur) * nights : null;
  const parts = [flight, stay].filter((v) => v != null);
  return {
    flight,
    stay,
    total: parts.length ? parts.reduce((s, v) => s + v, 0) : null,
    complete: flight != null && stay != null,
  };
}

/**
 * The Stand as a ranking (K1 round 5, comp v13 board E): per place its
 * place number, its hearts and the bar's share, hearts over the joined
 * members (a place everyone wants fills the bar).
 */
export function standRows(order, tally, joined) {
  const n = Math.max(0, Number(joined) || 0);
  return (order || []).map((p, i) => {
    const hearts = tally?.[p.id]?.for?.length || 0;
    return { id: p.id, rank: i + 1, hearts, share: n ? Math.min(1, hearts / n) : 0 };
  });
}

/**
 * A place from the Stand, full screen (K1 round 5, comp v13 board F; owner
 * note 67 k). Who wants to go and who would rather not (user ids in the
 * members' order), and the money as allIn says it: the stay for the nights,
 * the day price as printed, your flight, and a total of the real lines only.
 */
export function placeView({ tally = null, fare = null, dayEur = null, nights = null } = {}) {
  const sum = allIn({ fare, dayEur, nights });
  const perDay = Number.isFinite(dayEur) && dayEur >= 0 ? Math.round(dayEur) : null;
  return {
    going: tally?.for || [],
    rather: tally?.against || [],
    nights: Number.isInteger(nights) && nights > 0 ? nights : null,
    perDay,
    ...sum,
  };
}

/**
 * "Goed in <maand>" in Stel een plek voor (comp v13 board G): places whose
 * best months hold the trip's month (monthOk, as Ontdek reads it),
 * with a photo, not proposed yet, the best rated first. For anyone: the
 * members share one list and a circle does not store who brings children or
 * avoids heat, so one member's settings must not move it for the others.
 */
export function goodInMonth(destinations, month, { skip = [], limit = 12 } = {}) {
  if (!destinations || !(month >= 1 && month <= 12)) return [];
  const out = new Set(skip);
  const rows = [];
  for (const d of Object.values(destinations)) {
    if (!d?.city || !d?.image?.url || out.has(d.id) || d.gateway_of) continue;
    if (!monthOk(d, month)) continue;
    rows.push(d);
  }
  const score = (d) => (Number.isFinite(d.rating?.score) ? d.rating.score : -1);
  return rows.sort((a, b) => score(b) - score(a) || String(a.city).localeCompare(String(b.city))).slice(0, limit);
}

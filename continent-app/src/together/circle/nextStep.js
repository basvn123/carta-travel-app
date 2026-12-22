/**
 * nextStep.js, what a group's plan asks of you (K1, Friends round 4,
 * decision.md "The group page at 390", comp v7 boards V7Groep and V7Leeg).
 * No React, no network: it reads the kring as useTogether holds it, so a
 * unit test runs it in node.
 *
 *   planFacts(c, me, extra)  the plain facts the tiles and the dock read
 *   planTiles(facts)         the five steps of "Jullie plan", each with its
 *                            state and one state word:
 *                              done    the step has its answer
 *                              mine    it waits on you
 *                              open    nothing yet, nothing asked of you
 *                              locked  Reis before Waar is decided, Klaar
 *                                      before every vote is in
 *   nextMove(facts)          the one line of the dock: your next move, or
 *                            who the group waits on (quiet), or null when
 *                            nothing waits at all
 *   owesVotes(c, userId)     a proposal still without that person's vote
 *   whereDecided(facts)      round 5: a place leads and the vote is in
 *   planBoard(facts, tiles)  the step that is on, the one count, who it
 *                            waits on (note 86: the page counts once)
 *   timeLeft(iso, now)       round 5: Waar's deadline chip, "nog 2d 4u"
 *
 * Every step opens in any order (owner note 58); a state only says what is
 * asked, it never closes a step.
 */

/** True when one proposal or more has no vote of this person (a vote is a heart or a cross). */
export function owesVotes(c, userId) {
  const votes = c?.votes || [];
  return (c?.proposals || []).some((p) => !votes.some((v) => v.proposal_id === p.id && v.user_id === userId));
}

/**
 * The facts of a kring for the tiles and the dock.
 *   extra.lead     the leading proposal ({ id, destId }) or null (rank.js)
 *   extra.leadName its name in the reader's language
 *   extra.win      the best window ({ start, end, nights }) or null (window.js)
 *   extra.decided  the trip is made (081)
 *   extra.figure   your trip all in, a whole number, or null (never a guess)
 *   extra.way      your way there ('plane', 'train', 'car', 'any') or null
 *   extra.now      ms, for the vote deadline (tests pass their own)
 * The vote deadline (086, lane T) is read from c.voteEndsAt and
 * c.votesClosedAt when the store carries them; without them voting is open.
 */
export function planFacts(c, me, extra = {}) {
  const members = c?.members || [];
  const joined = members.filter((m) => m.status === 'joined');
  const invited = members.filter((m) => m.status === 'invited');
  const gave = new Set((c?.availability || []).map((a) => a.user_id));
  const proposals = (c?.proposals || []).length;
  const now = Number.isFinite(extra.now) ? extra.now : Date.now();
  const ends = c?.voteEndsAt ? Date.parse(c.voteEndsAt) : NaN;
  const closed = Boolean(c?.votesClosedAt) || (Number.isFinite(ends) && ends <= now);
  const mine = members.find((m) => m.userId === me) || null;
  return {
    me,
    isOwner: Boolean(c && c.ownerId === me),
    ownerId: c?.ownerId || null,
    joined: joined.map((m) => m.userId),
    invited: invited.map((m) => m.userId),
    noDates: joined.filter((m) => !gave.has(m.userId)).map((m) => m.userId),
    proposals,
    noVotes: proposals ? joined.filter((m) => owesVotes(c, m.userId)).map((m) => m.userId) : [],
    voteEndsAt: Number.isFinite(ends) && !closed ? new Date(ends).toISOString() : null,
    closed,
    myAirport: mine?.homeAirport || null,
    lead: extra.lead || null,
    leadName: extra.leadName || '',
    win: extra.win || null,
    decided: Boolean(extra.decided),
    // Round 5: the owner's pick among places tied at the top (086 chosen_proposal_id).
    chosen: Boolean(extra.chosen),
    figure: Number.isFinite(extra.figure) ? extra.figure : null,
    way: extra.way || null,
  };
}

/* Klaar opens when every joined member voted, or voting is closed (the
   deadline passed or the owner closed it), and a place and days stand. */
const unlocked = (f) => Boolean(f.lead && f.win) && (f.closed || (f.proposals > 0 && f.noVotes.length === 0));

/**
 * Waar is decided for the group (round 5): a place leads and the vote is in,
 * which is every joined member voted, voting closed, or the owner chose
 * among places tied at the top. Leading alone is not decided: the vote runs.
 */
export function whereDecided(f) {
  return Boolean(f.lead) && (f.closed || f.chosen || (f.proposals > 0 && f.noVotes.length === 0));
}

/**
 * The five tiles, in their order. `word` is { kind, ... } for the page to
 * say: who-n (n, invited), who-invite, when-yours, when-win (win), when-open,
 * where-propose, where-vote, where-lead (place, voted, of), travel-airport,
 * travel-figure (amount), travel-way (way), travel-later, travel-locked (win),
 * done-made, done-make, done-owner (ownerId), done-locked (wait: [userId]).
 *
 * A made trip wins (note 86 (12), 2026-12-22): nothing waits on anyone any
 * more, so no step says "mine", and Wie is done with only you in. Reis is the
 * exception that stays honest: without your figure (or a way without one) it
 * wears no tick, for there is still a flight to find.
 *
 * Round 5 (comp v13 B1, owner notes 68 a and 69): a locked tile is an empty
 * state that already shows what comes. Reis is locked until Waar is decided
 * (`after: 'circlevote'`) and shows the window's days; Klaar is locked until
 * the vote is in and names who it waits on (`after`: the step it follows).
 * A locked tile still opens its step (owner note 58).
 */
export function planTiles(f) {
  const me = f.me;
  const going = { kind: 'who-n', n: f.joined.length, invited: f.invited.length };
  let who;
  if (f.decided || f.joined.length > 1) who = { state: 'done', word: going };
  // Only you are in, but someone is asked: the step waits on them, not on you.
  else if (f.invited.length) who = { state: 'open', word: going };
  else who = { state: 'mine', word: { kind: 'who-invite' } };

  let when;
  if (!f.decided && f.noDates.includes(me)) when = { state: 'mine', word: { kind: 'when-yours' } };
  else if (f.win) when = { state: 'done', word: { kind: 'when-win', win: f.win } };
  else when = { state: 'open', word: { kind: 'when-open' } };

  const decidedWhere = whereDecided(f);
  const lead = { kind: 'where-lead', place: f.leadName, voted: f.joined.length - f.noVotes.length, of: f.joined.length };
  let where;
  if (f.decided) where = f.lead ? { state: 'done', word: lead } : { state: 'open', word: { kind: 'where-propose' } };
  else if (!f.proposals) where = { state: 'mine', word: { kind: 'where-propose' } };
  else if (!f.closed && f.noVotes.includes(me)) where = { state: 'mine', word: { kind: 'where-vote' } };
  else if (decidedWhere) where = { state: 'done', word: lead };
  else if (f.lead) where = { state: 'open', word: lead };
  else where = { state: 'open', word: { kind: 'where-propose' } };
  // The deadline chip, while voting runs.
  if (f.voteEndsAt && !f.closed && !decidedWhere && !f.decided) where.endsAt = f.voteEndsAt;

  // Your own way there: the priced trip, a train or a car (no fare to find), or a flight still to find.
  let way = { kind: 'travel-later' };
  if (f.way === 'train' || f.way === 'car') way = { kind: 'travel-way', way: f.way };
  else if (f.figure != null) way = { kind: 'travel-figure', amount: f.figure };
  let travel;
  if (f.decided) travel = { state: way.kind === 'travel-later' ? 'open' : 'done', word: way };
  else if (!decidedWhere) travel = { state: 'locked', after: 'circlevote', word: { kind: 'travel-locked', win: f.win } };
  else if (f.win && !f.myAirport) travel = { state: 'mine', word: { kind: 'travel-airport' } };
  else travel = { state: 'open', word: way };

  let done;
  if (f.decided) done = { state: 'done', word: { kind: 'done-made' } };
  else if (!unlocked(f)) {
    const after = travel.state === 'locked' ? 'circleflights' : !f.win ? 'circledates' : 'circlevote';
    const wait = !f.win ? f.noDates : f.closed ? [] : f.noVotes;
    done = { state: 'locked', after, word: { kind: 'done-locked', wait } };
  } else if (f.isOwner) done = { state: 'mine', word: { kind: 'done-make' } };
  else done = { state: 'open', word: { kind: 'done-owner', ownerId: f.ownerId } };

  return [
    { view: 'circle', ...who },
    { view: 'circledates', ...when },
    { view: 'circlevote', ...where },
    { view: 'circleflights', ...travel },
    { view: 'circlepick', ...done },
  ];
}

/**
 * The dock's one line. Yours first, in the order a week of planning goes:
 * invite, your dates, a place, your vote, your airport, make the trip. Then,
 * quiet, who the group waits on. Null once the trip is made or nothing waits.
 *   -> { view, kind, mine, people?: [userId], at?: iso }
 */
export function nextMove(f) {
  if (f.decided) return null;
  const me = f.me;
  if (f.joined.length <= 1) return { view: 'circle', kind: 'invite', mine: true };
  if (f.noDates.includes(me)) return { view: 'circledates', kind: 'dates', mine: true };
  if (!f.proposals) return { view: 'circlevote', kind: 'propose', mine: true };
  if (!f.closed && f.noVotes.includes(me)) return { view: 'circlevote', kind: 'vote', mine: true, at: f.voteEndsAt };
  if (f.lead && f.win && !f.myAirport) return { view: 'circleflights', kind: 'airport', mine: true };
  if (unlocked(f)) {
    return f.isOwner
      ? { view: 'circlepick', kind: 'make', mine: true }
      : { view: 'circlepick', kind: 'waitOwner', mine: false, people: [f.ownerId] };
  }
  const dates = f.noDates.filter((id) => id !== me);
  if (dates.length) return { view: 'circledates', kind: 'waitDates', mine: false, people: dates };
  const votes = f.closed ? [] : f.noVotes.filter((id) => id !== me);
  if (votes.length) return { view: 'circlepick', kind: 'waitVotes', mine: false, people: votes };
  return null;
}

/**
 * The board "Jullie plan" (note 86 (12), comp 07 and 08): the step that is on
 * and the one count of the page.
 *   now    the made trip's Klaar, else the first step that waits on you, else
 *          the first one that is not done
 *   done   how many steps are done (the bar lights that many parts), of five
 *   wait   who that step waits on, when it is not you: [userId]
 */
export function planBoard(f, tiles) {
  const done = tiles.filter((x) => x.state === 'done').length;
  const of = tiles.length;
  if (f.decided) return { now: 'circlepick', done, of, made: true, wait: [] };
  const now = tiles.find((x) => x.state === 'mine') || tiles.find((x) => x.state !== 'done') || tiles[of - 1];
  let wait = [];
  if (now.state === 'open') {
    if (now.view === 'circle') wait = f.invited;
    if (now.view === 'circledates') wait = f.noDates;
    if (now.view === 'circlevote' && !f.closed) wait = f.noVotes;
  }
  return { now: now.view, done, of, made: false, wait };
}

/**
 * The deadline chip on Waar (comp v13 B1, "nog 2d 4u"): what is left, in
 * whole days and hours, hours under a day, minutes under an hour. Null once
 * it passed or without a deadline.
 */
export function timeLeft(iso, now = Date.now()) {
  const end = Date.parse(iso || '');
  if (!Number.isFinite(end) || end <= now) return null;
  const min = Math.floor((end - now) / 60000);
  if (min < 60) return { kind: 'm', m: Math.max(1, min) };
  const h = Math.floor(min / 60);
  if (h < 24) return { kind: 'h', h };
  return { kind: 'dh', d: Math.floor(h / 24), h: h % 24 };
}

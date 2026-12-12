/**
 * nextStep.js, what a group's plan asks of you (K1, Friends round 4,
 * decision.md "The group page at 390", comp v7 boards V7Groep and V7Leeg).
 * No React, no network: it reads the kring as useTogether holds it, so a
 * unit test runs it in node.
 *
 *   planFacts(c, me, extra)  the plain facts the tiles and the dock read
 *   planTiles(facts)         the five picture tiles of "Plan een reis", each
 *                            with its state and one state word:
 *                              done    the step has its answer
 *                              mine    it waits on you (the terracotta edge)
 *                              open    nothing yet, nothing asked of you
 *                              locked  Klaar before every vote is in
 *   nextMove(facts)          the one line of the dock: your next move, or
 *                            who the group waits on (quiet), or null when
 *                            nothing waits at all
 *   calendarLeaf(win)        the Wanneer tile's mini calendar: four weeks of
 *                            seven days, the best window's days lit
 *   owesVotes(c, userId)     a proposal still without that person's vote
 *
 * Every step opens in any order (owner note 58); a state only says what is
 * asked, it never closes a step.
 */

const DAY = 86400000;
const dayOf = (iso) => {
  const n = Date.parse(`${String(iso || '').slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(n) ? n : null;
};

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
    figure: Number.isFinite(extra.figure) ? extra.figure : null,
  };
}

/* Klaar opens when every joined member voted, or voting is closed (the
   deadline passed or the owner closed it), and a place and days stand. */
const unlocked = (f) => Boolean(f.lead && f.win) && (f.closed || (f.proposals > 0 && f.noVotes.length === 0));

/**
 * The five tiles, in their order. `word` is { kind, ... } for the page to
 * say: who-n (n), who-invite, when-yours, when-win (win), when-open,
 * where-propose, where-vote, where-lead (place), travel-airport,
 * travel-figure (amount), travel-later, done-made, done-make, done-owner
 * (ownerId), done-locked.
 */
export function planTiles(f) {
  const me = f.me;
  const who = f.joined.length <= 1
    ? { view: 'circle', state: 'mine', word: { kind: 'who-invite' } }
    : { view: 'circle', state: 'done', word: { kind: 'who-n', n: f.joined.length } };

  let when;
  if (f.noDates.includes(me)) when = { state: 'mine', word: { kind: 'when-yours' } };
  else if (f.win) when = { state: 'done', word: { kind: 'when-win', win: f.win } };
  else when = { state: 'open', word: { kind: 'when-open' } };

  let where;
  if (!f.proposals) where = { state: 'mine', word: { kind: 'where-propose' } };
  else if (!f.closed && f.noVotes.includes(me)) where = { state: 'mine', word: { kind: 'where-vote' } };
  else if (f.lead) where = { state: 'done', word: { kind: 'where-lead', place: f.leadName } };
  else where = { state: 'open', word: { kind: 'where-propose' } };

  let travel;
  if (f.lead && f.win && !f.myAirport && !f.decided) travel = { state: 'mine', word: { kind: 'travel-airport' } };
  else if (f.figure != null) travel = { state: f.decided ? 'done' : 'open', word: { kind: 'travel-figure', amount: f.figure } };
  else travel = { state: f.decided ? 'done' : 'open', word: { kind: 'travel-later' } };

  let done;
  if (f.decided) done = { state: 'done', word: { kind: 'done-made' } };
  else if (!unlocked(f)) done = { state: 'locked', word: { kind: 'done-locked' } };
  else if (f.isOwner) done = { state: 'mine', word: { kind: 'done-make' } };
  else done = { state: 'open', word: { kind: 'done-owner', ownerId: f.ownerId } };

  return [
    who,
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
 * The Wanneer tile's leaf: four rows of seven days (Monday first) from the
 * week the best window starts in; a day inside the window is lit. Without a
 * window every day is dim.
 */
export function calendarLeaf(win, rows = 4) {
  const a = win ? dayOf(win.start) : null;
  const b = win ? dayOf(win.end || win.start) : null;
  const out = [];
  if (a == null || b == null) {
    for (let r = 0; r < rows; r++) out.push(Array(7).fill(false));
    return out;
  }
  const weekday = (new Date(a).getUTCDay() + 6) % 7;
  const first = a - weekday * DAY;
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let d = 0; d < 7; d++) {
      const t = first + (r * 7 + d) * DAY;
      row.push(t >= a && t <= b);
    }
    out.push(row);
  }
  return out;
}

/**
 * votesIn.js, whether a group's vote on a place is in (K1, Friends round 4,
 * decision.md "Klaar"; migration 086). Pure, node-tested
 * (`tests/circleVotesIn.test.mjs`).
 *
 * Klaar's "Maak de reis" opens when every joined member has voted, or when
 * voting is closed: the owner closed it ("Stemmen sluiten",
 * circles.votes_closed_at) or the deadline passed (circles.vote_ends_at).
 * Until then MissingVotesSheet names who still owes a vote.
 *
 * A member has voted once they cast any vote, a heart or a cross, on any
 * place: the swipe deck lets them pass a place without a mark, and a place
 * added late must not lock Klaar again for everyone who already chose.
 *
 *   votesIn({ members, votes, closedAt, endsAt, now })
 *     -> { owing: [userId], voted: [userId], closed, open }
 *        owing and voted are joined members, in the members' order
 *   voteClock(endsAt, now, span)
 *     -> null without a deadline, else { msLeft, left, last24, passed }
 *        left is the share of `span` still to go (the ring's fill, 0 to 1)
 */
const HOUR = 3600000;
export const CLOCK_SPAN = 7 * 24 * HOUR;

const timeOf = (v) => {
  if (v == null || v === '') return null;
  const n = v instanceof Date ? v.getTime() : typeof v === 'number' ? v : Date.parse(v);
  return Number.isFinite(n) ? n : null;
};

export function votesIn({ members = [], votes = [], closedAt = null, endsAt = null, now = Date.now() } = {}) {
  const joined = (members || []).filter((m) => m && m.status === 'joined');
  const voters = new Set();
  for (const v of votes || []) {
    const value = Number(v?.value);
    if (value === 1 || value === -1) voters.add(v.user_id);
  }
  const voted = joined.filter((m) => voters.has(m.userId)).map((m) => m.userId);
  const owing = joined.filter((m) => !voters.has(m.userId)).map((m) => m.userId);
  const end = timeOf(endsAt);
  const t = timeOf(now) ?? Date.now();
  const closed = timeOf(closedAt) != null || (end != null && end <= t);
  return { owing, voted, closed, open: closed || (joined.length > 0 && owing.length === 0) };
}

/**
 * The time left in the clock bar's words (K1 round 5, comp v13 board E:
 * "Stemmen sluit over 2d 4u"): days and hours, then hours and minutes in
 * the last day, then minutes in the last hour (at least 1 while open).
 *   -> { unit: 'dh', d, h } | { unit: 'hm', h, m } | { unit: 'm', m }
 */
export function leftParts(msLeft) {
  const ms = Math.max(0, Number(msLeft) || 0);
  const mins = Math.ceil(ms / 60000);
  if (mins >= 24 * 60) return { unit: 'dh', d: Math.floor(mins / 1440), h: Math.floor((mins % 1440) / 60) };
  if (mins >= 60) return { unit: 'hm', h: Math.floor(mins / 60), m: mins % 60 };
  return { unit: 'm', m: ms > 0 ? Math.max(1, mins) : 0 };
}

export function voteClock(endsAt, now = Date.now(), span = CLOCK_SPAN) {
  const end = timeOf(endsAt);
  if (end == null) return null;
  const t = timeOf(now) ?? Date.now();
  const msLeft = Math.max(0, end - t);
  const left = span > 0 ? Math.min(1, msLeft / span) : 0;
  return { msLeft, left, last24: msLeft > 0 && msLeft <= 24 * HOUR, passed: msLeft === 0 };
}

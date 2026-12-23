// K1 Friends round 4: whether a group's vote is in (src/together/circle/votesIn.js),
// the VoteClock's fill, and Where's leader with the owner's tie pick and the
// swipe deck (src/together/circle/whereView.js). Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { votesIn, voteClock, leftParts, CLOCK_SPAN } from '../src/together/circle/votesIn.js';
import { leadOf, deckOf } from '../src/together/circle/whereView.js';
import { rankProposals } from '../src/lib/circles/rank.js';

const members = [
  { userId: 'me', status: 'joined' },
  { userId: 'ana', status: 'joined' },
  { userId: 'sam', status: 'joined' },
  { userId: 'lea', status: 'invited' },
];
const v = (proposal_id, user_id, value) => ({ proposal_id, user_id, value });
const NOW = Date.parse('2027-06-18T12:00:00Z');

test('who still owes a vote: joined members without any vote, in member order; invited people never owe', () => {
  const r = votesIn({ members, votes: [v('lis', 'sam', 1)], now: NOW });
  assert.deepEqual(r.owing, ['me', 'ana']);
  assert.deepEqual(r.voted, ['sam']);
  assert.equal(r.closed, false);
  assert.equal(r.open, false);
});

test('a cross counts as a vote; a cleared vote (0) does not', () => {
  const r = votesIn({ members, votes: [v('lis', 'me', -1), v('lis', 'ana', 0), v('spu', 'sam', 1)], now: NOW });
  assert.deepEqual(r.owing, ['ana']);
});

test('Klaar opens when every joined member voted', () => {
  const r = votesIn({ members, votes: [v('lis', 'me', 1), v('spu', 'ana', -1), v('lis', 'sam', 1)], now: NOW });
  assert.deepEqual(r.owing, []);
  assert.equal(r.open, true);
  assert.equal(r.closed, false);
});

test('Klaar opens when the owner closed voting, with people still owing', () => {
  const r = votesIn({ members, votes: [], closedAt: '2027-06-17T09:00:00Z', now: NOW });
  assert.equal(r.closed, true);
  assert.equal(r.open, true);
  assert.deepEqual(r.owing, ['me', 'ana', 'sam']);
});

test('Klaar opens when the deadline passed, and not a moment before', () => {
  assert.equal(votesIn({ members, votes: [], endsAt: '2027-06-18T11:59:59Z', now: NOW }).open, true);
  assert.equal(votesIn({ members, votes: [], endsAt: '2027-06-18T12:00:00Z', now: NOW }).open, true);
  assert.equal(votesIn({ members, votes: [], endsAt: '2027-06-18T12:00:01Z', now: NOW }).open, false);
});

test('a group with nobody joined is never open by votes alone', () => {
  assert.equal(votesIn({ members: [{ userId: 'x', status: 'invited' }], votes: [], now: NOW }).open, false);
});

test('the clock: none without a deadline; the ring empties over a week; the last 24 hours tick', () => {
  assert.equal(voteClock(null, NOW), null);
  const far = voteClock(new Date(NOW + CLOCK_SPAN * 2).toISOString(), NOW);
  assert.equal(far.left, 1);
  assert.equal(far.last24, false);
  const half = voteClock(new Date(NOW + CLOCK_SPAN / 2).toISOString(), NOW);
  assert.equal(half.left, 0.5);
  const near = voteClock(new Date(NOW + 3 * 3600000).toISOString(), NOW);
  assert.equal(near.last24, true);
  assert.equal(near.passed, false);
  const gone = voteClock(new Date(NOW - 1000).toISOString(), NOW);
  assert.deepEqual([gone.msLeft, gone.left, gone.last24, gone.passed], [0, 0, false, true]);
});

const proposals = [
  { id: 'lis', created_at: '2027-06-01T10:00:00Z' },
  { id: 'spu', created_at: '2027-06-02T10:00:00Z' },
  { id: 'kot', created_at: '2027-06-03T10:00:00Z' },
];

test('the leader: rank first; the owner\'s pick wins only among the places tied at the top', () => {
  const tie = rankProposals(proposals, [v('lis', 'sam', 1), v('spu', 'ana', 1)], { me: 'me' });
  assert.equal(leadOf(tie, null).id, 'lis');
  assert.equal(leadOf(tie, 'spu').id, 'spu');
  // Kotor is not tied for the top: the pick is ignored.
  assert.equal(leadOf(tie, 'kot').id, 'lis');
  // A later vote broke the tie: the pick no longer counts.
  const broken = rankProposals(proposals, [v('lis', 'sam', 1), v('lis', 'me', 1), v('spu', 'ana', 1)], { me: 'me' });
  assert.equal(leadOf(broken, 'spu').id, 'lis');
  assert.equal(leadOf([], 'spu'), null);
});

test('the deck: the places I have not marked, in the order they were proposed', () => {
  const ranked = rankProposals(proposals, [v('kot', 'ana', 1), v('spu', 'me', -1)], { me: 'me' });
  assert.deepEqual(deckOf(ranked, 'me').map((p) => p.id), ['lis', 'kot']);
  assert.deepEqual(deckOf(ranked, null), []);
});

// K1 round 5 (comp v13 E): the clock bar says the time left, "2d 4u".
test('the time left in words: days and hours, then hours and minutes, then minutes', () => {
  const H = 3600000;
  assert.deepEqual(leftParts(52 * H + 10 * 60000), { unit: 'dh', d: 2, h: 4 });
  assert.deepEqual(leftParts(24 * H), { unit: 'dh', d: 1, h: 0 });
  assert.deepEqual(leftParts(5 * H + 30 * 60000), { unit: 'hm', h: 5, m: 30 });
  assert.deepEqual(leftParts(59 * 60000), { unit: 'm', m: 59 });
  assert.deepEqual(leftParts(10000), { unit: 'm', m: 1 });
  assert.deepEqual(leftParts(0), { unit: 'm', m: 0 });
});

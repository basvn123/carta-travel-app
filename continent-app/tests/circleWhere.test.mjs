// K1 Friends: the Where step of a circle as data (src/together/circle/whereView.js):
// lead, tie, nobody voted, my vote and its take-back, and "all in, for you".
// Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whereView, leaderAfter, allIn } from '../src/together/circle/whereView.js';
import { rankProposals } from '../src/lib/circles/rank.js';

const members = ['me', 'sam', 'jo', 'lea', 'ana'].map((userId) => ({ userId }));
const proposals = [
  { id: 'dbv', created_at: '2026-10-01T10:00:00Z' },
  { id: 'opo', created_at: '2026-10-02T10:00:00Z' },
];
const v = (proposal_id, user_id, value) => ({ proposal_id, user_id, value });
const view = (votes, me = 'me') => whereView(rankProposals(proposals, votes, { me }), votes, members);

test('a lead: the first in rank leads, the pill counts its For, voters in member order', () => {
  const votes = [v('dbv', 'sam', 1), v('dbv', 'jo', 1), v('dbv', 'ana', 1), v('dbv', 'me', 1),
    v('opo', 'sam', 1), v('opo', 'jo', 1), v('opo', 'ana', -1)];
  const w = view(votes);
  assert.equal(w.state, 'lead');
  assert.equal(w.lead.id, 'dbv');
  assert.equal(w.chip.dbv, 'leads');
  assert.equal(w.chip.opo, '');
  assert.equal(w.forLead, 4);
  assert.equal(w.total, 5);
  assert.deepEqual(w.voted, ['me', 'sam', 'jo', 'ana']);
  assert.deepEqual(w.tally.opo, { for: ['sam', 'jo'], against: ['ana'] });
});

test('a tie follows rankProposals (For minus against), both tied, the earlier proposal first', () => {
  // 3 for against 4 for and 1 against: the same score, so a tie.
  const votes = [v('dbv', 'sam', 1), v('dbv', 'jo', 1), v('dbv', 'ana', 1),
    v('opo', 'sam', 1), v('opo', 'jo', 1), v('opo', 'me', 1), v('opo', 'lea', 1), v('opo', 'ana', -1)];
  const w = view(votes);
  assert.equal(w.state, 'tie');
  assert.equal(w.chip.dbv, 'tied');
  assert.equal(w.chip.opo, 'tied');
  assert.equal(w.lead.id, 'dbv');
});

test('nobody voted: no chip, nobody in the voted row, the pill waits', () => {
  const w = view([]);
  assert.equal(w.state, 'nobody');
  assert.deepEqual(w.voted, []);
  assert.equal(w.chip.dbv, '');
  assert.equal(w.forLead, 0);
});

test('no place yet', () => {
  assert.equal(whereView([], [], members).state, 'none');
});

test('my vote and its take-back: the leader after a tap', () => {
  const votes = [v('dbv', 'sam', 1), v('opo', 'jo', 1)];
  // Tied at 1 each, Dubrovnik first; my For on Porto makes Porto lead.
  assert.equal(view(votes).state, 'tie');
  assert.equal(leaderAfter(rankProposals, proposals, votes, 'me', 'opo', 1), 'opo');
  // Taking it back (0) gives the old leader again.
  const mine = [...votes, v('opo', 'me', 1)];
  assert.equal(view(mine).lead.id, 'opo');
  assert.equal(leaderAfter(rankProposals, proposals, mine, 'me', 'opo', 0), 'dbv');
});

test('a place against which all votes went does not lead', () => {
  const w = whereView(rankProposals(proposals.slice(0, 1), [v('dbv', 'sam', -1)], { me: 'me' }), [v('dbv', 'sam', -1)], members);
  assert.equal(w.state, 'lead');
  assert.equal(w.chip.dbv, '');
});

test('all in, for you: the fare plus nights times the day price', () => {
  assert.deepEqual(allIn({ fare: 96, dayEur: 117, nights: 3 }), { flight: 96, stay: 351, total: 447, complete: true });
});

test('all in: a missing part is left out of the sum, never guessed', () => {
  assert.deepEqual(allIn({ fare: null, dayEur: 117, nights: 3 }), { flight: null, stay: 351, total: 351, complete: false });
  assert.deepEqual(allIn({ fare: 96, dayEur: null, nights: 3 }), { flight: 96, stay: null, total: 96, complete: false });
  assert.deepEqual(allIn({ fare: 96, dayEur: 117, nights: null }), { flight: 96, stay: null, total: 96, complete: false });
  assert.deepEqual(allIn({}), { flight: null, stay: null, total: null, complete: false });
  assert.equal(allIn({ fare: Number.NaN, dayEur: 100, nights: 2 }).flight, null);
});

test('all in: the day price is rounded as printed before it is multiplied', () => {
  // "€105 a day" for 4 nights reads 420, not 419.
  assert.equal(allIn({ fare: 96, dayEur: 104.8, nights: 4 }).stay, 420);
  assert.equal(allIn({ fare: 96, dayEur: 104.8, nights: 4 }).total, 516);
});

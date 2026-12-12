// K1 Friends round 4: what a group's plan asks of you (src/together/circle/nextStep.js):
// the five picture tiles, the dock's one line, the Wanneer leaf, and the
// trip figure seam in hubFacts.js. Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFacts, planTiles, nextMove, calendarLeaf, owesVotes } from '../src/together/circle/nextStep.js';
import { tripFigure } from '../src/together/circle/hubFacts.js';

const NOW = Date.parse('2027-04-01T10:00:00Z');
const member = (userId, status = 'joined', homeAirport = 'BRU') => ({ userId, status, homeAirport });
const WIN = { start: '2027-05-12', end: '2027-05-16', nights: 4 };

function circle(over = {}) {
  return {
    id: 'c1', ownerId: 'me',
    members: [member('me'), member('ana'), member('sam'), member('lea', 'invited', null)],
    proposals: [{ id: 'p1', destId: 'LIS' }, { id: 'p2', destId: 'SPU' }],
    votes: [],
    availability: [{ user_id: 'me' }, { user_id: 'ana' }, { user_id: 'sam' }],
    ...over,
  };
}
const allVotes = (ids) => ids.flatMap((u) => [{ proposal_id: 'p1', user_id: u, value: 1 }, { proposal_id: 'p2', user_id: u, value: -1 }]);
const facts = (c, me = 'me', extra = {}) => planFacts(c, me, { lead: { id: 'p1', destId: 'LIS' }, leadName: 'Lissabon', win: WIN, now: NOW, ...extra });
const states = (f) => planTiles(f).map((x) => x.state);

test('a new group with only you: Wie waits on you, the dock says invite', () => {
  const c = circle({ members: [member('me')], proposals: [], availability: [] });
  const f = planFacts(c, 'me', { now: NOW });
  const tiles = planTiles(f);
  assert.deepEqual(tiles.map((x) => x.view), ['circle', 'circledates', 'circlevote', 'circleflights', 'circlepick']);
  assert.equal(tiles[0].state, 'mine');
  assert.equal(tiles[0].word.kind, 'who-invite');
  assert.equal(tiles[4].state, 'locked');
  assert.deepEqual(nextMove(f), { view: 'circle', kind: 'invite', mine: true });
});

test('your dates missing: Wanneer is yours and comes before your vote', () => {
  const c = circle({ availability: [{ user_id: 'ana' }, { user_id: 'sam' }] });
  const f = facts(c);
  assert.deepEqual(states(f), ['done', 'mine', 'mine', 'open', 'locked']);
  assert.equal(planTiles(f)[0].word.n, 3);
  assert.equal(nextMove(f).kind, 'dates');
});

test('no place yet: Waar asks you to propose', () => {
  const f = facts(circle({ proposals: [] }), 'me', { lead: null, leadName: '' });
  assert.equal(planTiles(f)[2].word.kind, 'where-propose');
  assert.equal(nextMove(f).kind, 'propose');
});

test('your vote missing: the dock names the deadline when 086 carries one', () => {
  const c = circle({ voteEndsAt: '2027-04-04T18:00:00Z', votes: allVotes(['ana', 'sam']) });
  const m = nextMove(facts(c));
  assert.equal(m.kind, 'vote');
  assert.equal(m.at, '2027-04-04T18:00:00.000Z');
  assert.equal(owesVotes(c, 'me'), true);
  assert.equal(owesVotes(c, 'ana'), false);
});

test('a passed deadline closes voting: Klaar unlocks for the owner without every vote', () => {
  const c = circle({ voteEndsAt: '2027-03-30T18:00:00Z', votes: allVotes(['ana']) });
  const f = facts(c, 'me', { figure: 412 });
  assert.equal(f.closed, true);
  assert.equal(planTiles(f)[4].state, 'mine');
  assert.equal(nextMove(f).kind, 'make');
});

test('all voted: the owner makes the trip, a member waits on the owner', () => {
  const c = circle({ votes: allVotes(['me', 'ana', 'sam']) });
  const own = facts(c, 'me', { figure: 412 });
  assert.deepEqual(states(own), ['done', 'done', 'done', 'open', 'mine']);
  assert.equal(planTiles(own)[3].word.amount, 412);
  assert.equal(nextMove(own).kind, 'make');
  const ana = facts(c, 'ana');
  assert.equal(planTiles(ana)[4].word.kind, 'done-owner');
  assert.deepEqual(nextMove(ana), { view: 'circlepick', kind: 'waitOwner', mine: false, people: ['me'] });
});

test('nothing on you: the dock quietly names who the group waits on', () => {
  const dates = circle({ availability: [{ user_id: 'me' }], votes: allVotes(['me']) });
  assert.deepEqual(nextMove(facts(dates)), { view: 'circledates', kind: 'waitDates', mine: false, people: ['ana', 'sam'] });
  const votes = circle({ votes: allVotes(['me', 'sam']) });
  const m = nextMove(facts(votes));
  assert.equal(m.kind, 'waitVotes');
  assert.deepEqual(m.people, ['ana']);
});

test('no home airport: Reis asks for yours once a place and days stand', () => {
  const c = circle({ members: [member('me', 'joined', null), member('ana'), member('sam')], votes: allVotes(['me', 'ana', 'sam']) });
  const f = facts(c);
  assert.equal(planTiles(f)[3].word.kind, 'travel-airport');
  assert.equal(nextMove(f).kind, 'airport');
});

test('the trip made: every tile done, the dock quiet', () => {
  const f = facts(circle({ votes: allVotes(['me', 'ana', 'sam']) }), 'me', { decided: true });
  assert.equal(planTiles(f)[4].word.kind, 'done-made');
  assert.equal(nextMove(f), null);
});

test('the leaf: four weeks from the window week, Monday first, the window lit', () => {
  // 12 May 2027 is a Wednesday: the first row lights Wednesday to Sunday.
  const leaf = calendarLeaf(WIN);
  assert.equal(leaf.length, 4);
  assert.deepEqual(leaf[0], [false, false, true, true, true, true, true]);
  assert.deepEqual(leaf[1], Array(7).fill(false));
  assert.equal(calendarLeaf(null).flat().some(Boolean), false);
});

test('the trip figure: only a whole figure when fare and stay are both real', () => {
  assert.equal(tripFigure({ fare: 96, dayEur: 79.4, nights: 4 }), 96 + 79 * 4);
  assert.equal(tripFigure({ fare: null, dayEur: 79, nights: 4 }), null);
  assert.equal(tripFigure({ fare: 96, dayEur: 79, nights: null }), null);
});

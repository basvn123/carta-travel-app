// K1 Friends round 4: what a group's plan asks of you (src/together/circle/nextStep.js):
// the five steps, the board that shows them, the dock's one line, and the
// trip figure seam in hubFacts.js. Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFacts, planTiles, nextMove, owesVotes, whereDecided, planBoard, timeLeft } from '../src/together/circle/nextStep.js';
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
  // Round 5: Reis stays locked until Waar is decided.
  assert.deepEqual(states(f), ['done', 'mine', 'mine', 'locked', 'locked']);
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

test('the trip made: Klaar says so, the dock quiet', () => {
  const f = facts(circle({ votes: allVotes(['me', 'ana', 'sam']) }), 'me', { decided: true });
  assert.equal(planTiles(f)[4].word.kind, 'done-made');
  assert.equal(nextMove(f), null);
});

test('the trip figure: only a whole figure when fare and stay are both real', () => {
  assert.equal(tripFigure({ fare: 96, dayEur: 79.4, nights: 4 }), 96 + 79 * 4);
  assert.equal(tripFigure({ fare: null, dayEur: 79, nights: 4 }), null);
  assert.equal(tripFigure({ fare: 96, dayEur: 79, nights: null }), null);
});

// ---- Round 5 (comp v13 B1 and B2, owner notes 68 a, 68 b and 69) ----

test('round 5: Waar leading is not decided while the vote runs; Reis and Klaar are locked and show what comes', () => {
  // Ana voted, you and Sam not yet: Lissabon leads, 1 of 3 voted.
  const c = circle({ voteEndsAt: '2027-04-03T14:00:00Z', votes: allVotes(['ana']) });
  const f = facts(c);
  assert.equal(whereDecided(f), false);
  const t = planTiles(f);
  assert.equal(t[2].state, 'mine');
  assert.equal(t[2].endsAt, '2027-04-03T14:00:00.000Z');
  // Reis: locked after Waar, with the window's days.
  assert.equal(t[3].state, 'locked');
  assert.equal(t[3].after, 'circlevote');
  assert.equal(t[3].word.kind, 'travel-locked');
  assert.deepEqual(t[3].word.win, WIN);
  // Klaar: locked after Reis, waiting on who still owes a vote.
  assert.equal(t[4].state, 'locked');
  assert.equal(t[4].after, 'circleflights');
  assert.deepEqual(t[4].word.wait, ['me', 'sam']);
});

test('round 5: a member who voted sees Waar open with the count, not done', () => {
  const c = circle({ votes: allVotes(['me', 'ana']) });
  const t = planTiles(facts(c));
  assert.equal(t[2].state, 'open');
  assert.deepEqual(t[2].word, { kind: 'where-lead', place: 'Lissabon', voted: 2, of: 3 });
  assert.deepEqual(t[4].word.wait, ['sam']);
});

test('round 5: Klaar without days waits on who gave no dates, after Wanneer', () => {
  const c = circle({ availability: [{ user_id: 'me' }], votes: allVotes(['me', 'ana', 'sam']) });
  const t = planTiles(facts(c, 'me', { win: null }));
  // Waar is decided, so Reis opens; Klaar still needs the days.
  assert.equal(t[3].state, 'open');
  assert.equal(t[4].state, 'locked');
  assert.equal(t[4].after, 'circledates');
  assert.deepEqual(t[4].word.wait, ['ana', 'sam']);
});

test('round 5: a closed vote or the owner\'s pick decides Waar; the deadline chip goes', () => {
  const closed = facts(circle({ voteEndsAt: '2027-03-30T18:00:00Z', votes: allVotes(['ana']) }));
  assert.equal(whereDecided(closed), true);
  assert.equal(planTiles(closed)[2].endsAt, undefined);
  assert.equal(planTiles(closed)[3].state, 'open');
  const chosen = facts(circle({ votes: allVotes(['me']) }), 'me', { chosen: true });
  assert.equal(whereDecided(chosen), true);
  assert.equal(planTiles(chosen)[3].state, 'open');
});

// ---- All-tabs polish (owner note 86 (12), comp 07 and 08): one board, one count ----

const boardOf = (f) => planBoard(f, planTiles(f));

test('the board: the bar counts done steps, the card is what waits on you', () => {
  // Wie and Wanneer done, your vote missing: two parts lit, Waar is the card.
  assert.deepEqual(boardOf(facts(circle())), { now: 'circlevote', done: 2, of: 5, made: false, wait: [] });
  // Only you: Wie first, nothing done.
  const alone = planFacts(circle({ members: [member('me')], proposals: [], availability: [] }), 'me', { now: NOW });
  assert.deepEqual(boardOf(alone), { now: 'circle', done: 0, of: 5, made: false, wait: [] });
  // Every vote in: the owner makes the trip, a member's card is the first open step.
  const voted = circle({ votes: allVotes(['me', 'ana', 'sam']) });
  assert.equal(boardOf(facts(voted)).now, 'circlepick');
  assert.equal(boardOf(facts(voted, 'ana')).now, 'circleflights');
});

test('the board: a step you did your part of names who it waits on', () => {
  const b = boardOf(facts(circle({ votes: allVotes(['me', 'ana']) })));
  assert.equal(b.now, 'circlevote');
  assert.deepEqual(b.wait, ['sam']);
  // Alone but someone is asked: Wie waits on them, and what is yours comes first.
  const asked = circle({ members: [member('me'), member('lea', 'invited', null)], proposals: [], availability: [] });
  const f = planFacts(asked, 'me', { now: NOW });
  assert.equal(planTiles(f)[0].state, 'open');
  assert.deepEqual(planTiles(f)[0].word, { kind: 'who-n', n: 1, invited: 1 });
  assert.equal(boardOf(f).now, 'circledates');
});

test('a made trip wins over "alone": Wie is done, nothing waits on you (note 86 (12))', () => {
  // The owner's screenshot: one in, one asked, the trip made, no fare known.
  const c = circle({ members: [member('me'), member('lea', 'invited', null)], votes: allVotes(['me']), availability: [{ user_id: 'me' }] });
  const f = facts(c, 'me', { decided: true });
  assert.deepEqual(states(f), ['done', 'done', 'done', 'open', 'done']);
  assert.deepEqual(boardOf(f), { now: 'circlepick', done: 4, of: 5, made: true, wait: [] });
  // No dates or votes of yours, and still nothing says "mine" once it is made.
  const bare = facts(circle({ availability: [], voteEndsAt: '2027-04-04T18:00:00Z' }), 'me', { decided: true });
  assert.equal(states(bare).includes('mine'), false);
  assert.equal(planTiles(bare)[2].endsAt, undefined);
});

test('Reis wears a tick only with a figure or a way that needs no fare', () => {
  const c = circle({ votes: allVotes(['me', 'ana', 'sam']) });
  const reis = (extra) => planTiles(facts(c, 'me', { decided: true, ...extra }))[3];
  assert.deepEqual([reis({}).state, reis({}).word.kind], ['open', 'travel-later']);
  assert.deepEqual([reis({ figure: 412 }).state, reis({ figure: 412 }).word.amount], ['done', 412]);
  assert.deepEqual([reis({ way: 'train' }).state, reis({ way: 'train' }).word], ['done', { kind: 'travel-way', way: 'train' }]);
  assert.equal(boardOf(facts(c, 'me', { decided: true, figure: 412 })).done, 5);
});

test('round 5: the deadline chip says days and hours, then hours, then minutes', () => {
  const now = Date.parse('2027-04-01T10:00:00Z');
  assert.deepEqual(timeLeft('2027-04-03T14:30:00Z', now), { kind: 'dh', d: 2, h: 4 });
  assert.deepEqual(timeLeft('2027-04-01T15:10:00Z', now), { kind: 'h', h: 5 });
  assert.deepEqual(timeLeft('2027-04-01T10:20:00Z', now), { kind: 'm', m: 20 });
  assert.equal(timeLeft('2027-04-01T09:00:00Z', now), null);
  assert.equal(timeLeft(null, now), null);
});

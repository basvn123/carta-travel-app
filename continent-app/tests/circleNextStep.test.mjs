// K1 Friends round 4: what a group's plan asks of you (src/together/circle/nextStep.js):
// the five picture tiles, the dock's one line, the Wanneer leaf, and the
// trip figure seam in hubFacts.js. Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planFacts, planTiles, nextMove, calendarLeaf, owesVotes, whereDecided, planStep, ticketSteps, timeLeft } from '../src/together/circle/nextStep.js';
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

test('round 5: stap x van 5 is the first tile that is not done', () => {
  const at = (f) => planStep(planTiles(f));
  assert.deepEqual(at(facts(circle({ votes: allVotes(['me']) }))), { at: 3, of: 5 });
  assert.deepEqual(at(planFacts(circle({ members: [member('me')], proposals: [], availability: [] }), 'me', { now: NOW })), { at: 1, of: 5 });
  assert.deepEqual(at(facts(circle({ votes: allVotes(['me', 'ana', 'sam']) }), 'me', { decided: true })), { at: 5, of: 5 });
});

test('round 5: the ticket\'s button opens the FIRST open step, worded for it', () => {
  const style = { has: true, set: true, agreed: 2, of: 3 };
  // Wie and Wanneer done, Waar open, the style not agreed by all: 2 of 4, Waar first.
  const open = ticketSteps(facts(circle({ votes: allVotes(['me']) })), style);
  assert.equal(open.done, 2);
  assert.equal(open.total, 4);
  assert.deepEqual(open.next, { key: 'where', view: 'circlevote' });
  // No window yet: Wanneer comes before Waar (owner note 68 b: "waarom geen Wanneer").
  const noWhen = ticketSteps(facts(circle(), 'me', { win: null }), style);
  assert.deepEqual(noWhen.next, { key: 'when', view: 'circledates' });
  // Only you: Wie first.
  const alone = ticketSteps(planFacts(circle({ members: [member('me')] }), 'me', { now: NOW }), style);
  assert.equal(alone.next.key, 'who');
  // Everything but the style: the style page.
  const styleLeft = ticketSteps(facts(circle({ votes: allVotes(['me', 'ana', 'sam']) })), style);
  assert.deepEqual(styleLeft.next, { key: 'style', view: 'style' });
  assert.equal(styleLeft.done, 3);
  // All agreed: Klaar. Without 086 the style is no part of it.
  assert.deepEqual(ticketSteps(facts(circle({ votes: allVotes(['me', 'ana', 'sam']) })), { ...style, agreed: 3 }).next, { key: 'pick', view: 'circlepick' });
  assert.equal(ticketSteps(facts(circle()), { has: false }).total, 3);
  // Made: the trip itself.
  assert.equal(ticketSteps(facts(circle(), 'me', { decided: true }), style).next.key, 'made');
});

test('round 5: the deadline chip says days and hours, then hours, then minutes', () => {
  const now = Date.parse('2027-04-01T10:00:00Z');
  assert.deepEqual(timeLeft('2027-04-03T14:30:00Z', now), { kind: 'dh', d: 2, h: 4 });
  assert.deepEqual(timeLeft('2027-04-01T15:10:00Z', now), { kind: 'h', h: 5 });
  assert.deepEqual(timeLeft('2027-04-01T10:20:00Z', now), { kind: 'm', m: 20 });
  assert.equal(timeLeft('2027-04-01T09:00:00Z', now), null);
  assert.equal(timeLeft(null, now), null);
});

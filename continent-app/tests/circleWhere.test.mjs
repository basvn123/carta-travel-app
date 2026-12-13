// K1 Friends: the Where step of a circle as data (src/together/circle/whereView.js):
// lead, tie, nobody voted, my vote and its take-back, and "all in, for you".
// Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whereView, leaderAfter, allIn, standRows, placeView, goodInMonth } from '../src/together/circle/whereView.js';
import { rankProposals } from '../src/lib/circles/rank.js';
import { compareCircleSays } from '../src/planner/finder/compareWords.js';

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

// C11b, "See them side by side": Compare's rules on the circle's two leaders.
const col = (o) => ({ total: null, complete: false, flight: null, day: null, high: null, minutes: null, forN: 0, againstN: 0, ...o });

test('side by side: two whole totals are set side by side; under 2 percent is about the same price', () => {
  const a = col({ total: 447, complete: true, flight: 96, day: 117, forN: 4 });
  const b = col({ total: 520, complete: true, flight: 130, day: 130, forN: 2, againstN: 1 });
  const far = compareCircleSays([a, b]);
  const price = far.says.find((s) => s.key === 'price');
  assert.equal(price.win, 0);
  assert.deepEqual(price.diffs, [0, 73]);
  // Both parts go Dubrovnik's way, so the flight-and-day sentence would only echo it.
  assert.equal(far.says.some((s) => s.key === 'flightDay'), false);
  const near = compareCircleSays([a, col({ ...b, total: 440, flight: 128, day: 104 })]);
  assert.equal(near.says.some((s) => s.key === 'price'), false);
  assert.deepEqual(near.same[0], { key: 'price', about: true });
  // The split is said: the flight one way, a day the other.
  const fd = near.says.find((s) => s.key === 'flightDay');
  assert.deepEqual(fd.flight, { win: 0, diff: 32 });
  assert.deepEqual(fd.day, { win: 1, diff: 13 });
});

test('side by side: a "so far" total is never set against another, and the missing fare is named', () => {
  const said = compareCircleSays([col({ total: 516, complete: true, flight: 96, day: 105, forN: 3 }), col({ total: 360, complete: false, day: 90, forN: 2 })]);
  assert.equal(said.heldBack, true);
  assert.deepEqual(said.units, ['', 'soFar']);
  assert.equal(said.says.some((s) => s.key === 'price'), false);
  assert.deepEqual(said.missing.flight, [1]);
  assert.deepEqual(said.says.find((s) => s.key === 'votes').each, [{ for: 3, against: 0 }, { for: 2, against: 0 }]);
});

test('side by side: warmer and quicker are said only with both figures', () => {
  const said = compareCircleSays([col({ high: 27, minutes: 130 }), col({ high: 25, minutes: null })], { month: 9 });
  assert.deepEqual(said.says.find((s) => s.key === 'warmer'), { key: 'warmer', win: 0, each: [27, 25], month: 9, rows: [] });
  assert.equal(said.says.some((s) => s.key === 'there'), false);
  assert.deepEqual(compareCircleSays([col({ high: 25 }), col({ high: 25 })], { month: 9 }).same, [{ key: 'high', c: 25, month: 9 }]);
});

// K1 round 5 (comp v13 boards E, F and G): the Stand as a ranking, a place
// full screen, and "Goed in <maand>" in Stel een plek voor.
test('the Stand as a ranking: place numbers, hearts, and the bar over the joined members', () => {
  const tally = { a: { for: ['me', 'sam'], against: [] }, b: { for: ['jo'], against: ['ana'] }, c: { for: [], against: [] } };
  assert.deepEqual(standRows([{ id: 'a' }, { id: 'b' }, { id: 'c' }], tally, 4), [
    { id: 'a', rank: 1, hearts: 2, share: 0.5 },
    { id: 'b', rank: 2, hearts: 1, share: 0.25 },
    { id: 'c', rank: 3, hearts: 0, share: 0 },
  ]);
  assert.equal(standRows([{ id: 'a' }], tally, 0)[0].share, 0);
});

test('a place full screen: the tiles add up to the total, and only real lines count', () => {
  // Comp v13 F: 24 nights at 110 a day, no fare yet: the total is the stay alone.
  const v = placeView({ tally: { for: ['me', 'sam'], against: ['jo'] }, fare: null, dayEur: 109.6, nights: 24 });
  assert.deepEqual(v.going, ['me', 'sam']);
  assert.deepEqual(v.rather, ['jo']);
  assert.equal(v.perDay, 110);
  assert.equal(v.stay, 2640);
  assert.equal(v.flight, null);
  assert.equal(v.total, 2640);
  assert.equal(v.complete, false);
  const full = placeView({ fare: 96.4, dayEur: 84, nights: 6 });
  assert.equal(full.total, full.flight + full.stay);
  assert.equal(full.complete, true);
  // No window: no nights, no stay, and no total without a fare.
  const none = placeView({ dayEur: 84, nights: null });
  assert.deepEqual([none.nights, none.stay, none.total, none.perDay], [null, null, null, 84]);
  assert.equal(placeView({}).perDay, null);
});

test('good in a month: best months hold it, with a photo, not proposed, best rated first', () => {
  const img = { url: 'x.jpg' };
  const d = {
    LIS: { id: 'LIS', city: 'Lisbon', image: img, climate: { best: [4, 5, 10, 12] }, rating: { score: 7.1 } },
    OPO: { id: 'OPO', city: 'Porto', image: img, climate: { best: [5, 12] }, rating: { score: 7.8 } },
    SPU: { id: 'SPU', city: 'Split', image: img, climate: { best: [6] }, rating: { score: 8 } },
    NOP: { id: 'NOP', city: 'Nophoto', climate: { best: [12] }, rating: { score: 9 } },
    GTW: { id: 'GTW', city: 'Gate', image: img, gateway_of: 'LIS', climate: { best: [12] } },
  };
  assert.deepEqual(goodInMonth(d, 12).map((x) => x.id), ['OPO', 'LIS']);
  assert.deepEqual(goodInMonth(d, 12, { skip: ['OPO'] }).map((x) => x.id), ['LIS']);
  assert.deepEqual(goodInMonth(d, 12, { limit: 1 }).map((x) => x.id), ['OPO']);
  assert.deepEqual(goodInMonth(d, null), []);
});

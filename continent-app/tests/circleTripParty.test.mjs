// K1 round 4 follow-up: a group's trip prices at the group's headcount, also
// when it was made before round 4 or without a group style (circleTrip.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { circleTripStop, withCircleParty, partyByPlan } from '../src/together/circle/circleTrip.js';
import { plannerStateFromPlan } from '../src/lib/myTrips.js';

const STOP = { destId: 'LIS', city: 'Lisbon', country: 'PT', start: '2027-07-03', end: '2027-07-08' };

test('a trip made without a style still carries the group headcount', () => {
  assert.deepEqual(circleTripStop({ ...STOP, party: 4 }).choices, { groupSize: 4 });
  // The style's own choices win; no party and no choices writes none.
  const c = { groupSize: 3, priceRequest: { stay: 'dorm' } };
  assert.equal(circleTripStop({ ...STOP, choices: c, party: 5 }).choices, c);
  assert.equal('choices' in circleTripStop({ ...STOP, party: 0 }), false);
});

test('an old trip without a party reads back at its group size', () => {
  assert.deepEqual(withCircleParty(null, 4), { groupSize: 4 });
  assert.deepEqual(withCircleParty({ pace: 'relaxed' }, 3), { pace: 'relaxed', groupSize: 3 });
  // A party the trip holds always wins, and no group leaves it alone.
  const own = { groupSize: 2 };
  assert.equal(withCircleParty(own, 6), own);
  assert.equal(withCircleParty(null, 0), null);
  const st = plannerStateFromPlan({ stops: [{ destination_id: 'LIS', arrive_date: STOP.start, depart_date: STOP.end, choices: withCircleParty(null, 4) }] });
  assert.equal(st.groupSize, 4);
});

test('partyByPlan counts joined members per group trip', () => {
  const m = partyByPlan(
    [{ id: 'c1', trip_plan_id: 'p1' }, { id: 'c2', trip_plan_id: 'p2' }, { id: 'c3', trip_plan_id: null }],
    [
      { circle_id: 'c1', status: 'joined' }, { circle_id: 'c1', status: 'joined' }, { circle_id: 'c1', status: 'invited' },
      { circle_id: 'c2', status: 'left' }, { circle_id: 'c3', status: 'joined' },
    ],
  );
  assert.equal(m.get('p1'), 2);
  assert.equal(m.has('p2'), false);
  assert.equal(m.size, 1);
});

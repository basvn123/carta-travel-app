// K1 Friends round 5, lane P: a friend's page and her trips sheet (comp v13
// A to A4; owner notes 67a, 68d, 68e and 69). "Plan samen een dag" stands only
// on a trip you are both on; her trips are only what she shares plus the trips
// you are on; an empty page or tab has its own line and at most one way on.
// Logic: src/together/friendTrips.js. Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  friendTripsOf, canPlanDay, planDayDate, emptyOf, nightsOf, daysUntil, sinceMonth,
} from '../src/together/friendTrips.js';
import { en } from '../src/i18n/en.js';
import { nl } from '../src/i18n/nl.js';
import { de } from '../src/i18n/de.js';
import { fr } from '../src/i18n/fr.js';
import { es } from '../src/i18n/es.js';
import { it as itCat } from '../src/i18n/it.js';

const TODAY = '2027-01-01';
const ft = (ownerId, tripPlanId, startDate, endDate, ids) => ({
  ownerId, tripPlanId, startDate, endDate, label: '', cities: [], countries: [], destinationIds: ids,
});
// As ?friendsmock: Sam's three trips, Jo's one, your Lisbon and Porto trip with Sam on it.
const FRIEND_TRIPS = [
  ft('u-sam', 'ft-sam-lis', '2027-01-23', '2027-01-26', ['LIS']),
  ft('u-sam', 'ft-sam-hr', '2027-06-30', '2027-07-07', ['SPU', 'DBV']),
  ft('u-sam', 'ft-sam-opo', '2025-11-17', '2025-11-23', ['OPO']),
  ft('u-jo', 'ft-jo-be', '2027-10-28', '2027-11-03', ['gem:ghent']),
];
const MY_PLANS = [
  { id: 'mp1', user_id: 'u-me', start_date: '2027-01-22', end_date: '2027-01-28', destination_ids: ['LIS', 'OPO'], cities: ['Lisbon', 'Porto'] },
  { id: 'mp-past', user_id: 'u-me', start_date: '2026-06-15', end_date: '2026-06-20', destination_ids: ['LJU'], cities: ['Ljubljana'] },
];
const sam = () => friendTripsOf({ friendId: 'u-sam', friendTrips: FRIEND_TRIPS, myPlans: MY_PLANS, withFriend: new Set(['mp1']), today: TODAY });

test('Plan samen een dag stands only on a trip you are both on', () => {
  const l = sam();
  assert.equal(l.sharedNext?.planId, 'mp1', 'your Lisbon and Porto trip with Sam is the trip together');
  assert.deepEqual(l.shared.map((tr) => tr.key), ['mp:mp1']);
  for (const tr of l.trips.filter((x) => x.key.startsWith('ft:'))) {
    assert.equal(canPlanDay(tr), false, `${tr.key}: a trip of Sam's you are not on gets no Plan samen een dag`);
  }
});

test('a trip of hers you co-plan is shared once, not twice', () => {
  const plans = [...MY_PLANS, { id: 'ft-sam-hr', user_id: 'u-sam', coplan: true, start_date: '2027-06-30', end_date: '2027-07-07', destination_ids: ['SPU'] }];
  const l = friendTripsOf({ friendId: 'u-sam', friendTrips: FRIEND_TRIPS, myPlans: plans, withFriend: new Set(), today: TODAY });
  const hr = l.trips.filter((tr) => tr.tripPlanId === 'ft-sam-hr');
  assert.equal(hr.length, 1);
  assert.equal(hr[0].shared, true);
  assert.equal(hr[0].planId, 'ft-sam-hr', 'it opens as your plan');
  assert.equal(l.sharedNext.tripPlanId, 'ft-sam-hr');
});

test('a trip together that has ended plans no day', () => {
  const l = friendTripsOf({ friendId: 'u-sam', friendTrips: [], myPlans: MY_PLANS, withFriend: new Set(['mp-past']), today: TODAY });
  assert.equal(l.past.length, 1);
  assert.equal(l.past[0].shared, true);
  assert.equal(canPlanDay(l.past[0]), false);
  assert.equal(l.sharedNext, null);
});

test('only what she shares and what you are on: nobody else, none of your own trips without her', () => {
  const l = sam();
  const keys = l.trips.map((tr) => tr.key);
  assert.ok(!keys.includes('ft:ft-jo-be'), "Jo's trip is not on Sam's page");
  assert.ok(!keys.includes('mp:mp-past'), 'your own trip without Sam is not his');
  assert.deepEqual(keys, ['mp:mp1', 'ft:ft-sam-lis', 'ft:ft-sam-hr', 'ft:ft-sam-opo']);
  assert.deepEqual(l.upcoming.map((tr) => tr.key), ['mp:mp1', 'ft:ft-sam-lis', 'ft:ft-sam-hr'], 'coming: soonest first');
  assert.deepEqual(l.past.map((tr) => tr.key), ['ft:ft-sam-opo']);
});

test('a friend who shares no trips has an empty list and no trip together', () => {
  const l = friendTripsOf({ friendId: 'u-mira', friendTrips: FRIEND_TRIPS, myPlans: MY_PLANS, withFriend: new Set(), today: TODAY });
  assert.equal(l.trips.length, 0);
  assert.equal(l.sharedNext, null);
});

test('the empty page and the empty tabs each have their own line and one way on, or none', () => {
  assert.deepEqual(emptyOf('page', { canNewTrip: true }), { title: 'fp.noneTitle', line: 'fp.noneLine', action: 'planTrip' });
  assert.equal(emptyOf('page', { canNewTrip: false }).action, null, 'no new group flow, no button');
  const next = sam().sharedNext;
  assert.deepEqual(emptyOf('past', { sharedNext: next }), { title: 'fp.noPastTitle', line: 'fp.noPastLine', action: 'planDay' });
  assert.equal(emptyOf('past', { sharedNext: null, canNewTrip: true }).action, null, 'Geweest with no trip together: no button');
  assert.deepEqual(emptyOf('up', { canNewTrip: true }), { title: 'fp.noComingTitle', line: 'fp.noneLine', action: 'planTrip' });
});

test('nights, days to go, the day a day plan starts on, and the month you became friends', () => {
  assert.equal(nightsOf('2027-01-05', '2027-01-08'), 3);
  assert.equal(nightsOf('2027-01-05', '2027-01-05'), 0);
  assert.equal(nightsOf('2027-01-05', null), 0);
  assert.equal(daysUntil('2027-01-23', TODAY), 22);
  assert.equal(planDayDate({ start: '2027-01-23' }, TODAY), '2027-01-23');
  assert.equal(planDayDate({ start: '2026-12-30' }, TODAY), TODAY, 'a trip under way plans from today');
  assert.equal(sinceMonth('2027-10-02T10:00:00Z', 'nl', '2027-12-13'), 'oktober');
  assert.equal(sinceMonth('2026-10-02T10:00:00Z', 'en', '2027-12-13'), 'October 2026');
  assert.equal(sinceMonth('', 'nl', TODAY), '');
});

const CATS = { en, nl, de, fr, es, it: itCat };
const KEYS = ['since', 'together', 'inDays', 'tomorrow', 'today', 'underway', 'bothSaved', 'tripsOf', 'trips1', 'tripsN', 'up1', 'upN',
  'past1', 'pastN', 'split', 'sharedWithYou', 'upcoming', 'past', 'night1', 'nightsN', 'youAnd', 'close', 'noneTitle', 'noneLine',
  'planTrip', 'noPastTitle', 'noPastLine', 'noComingTitle'];

test('every line of the page and the sheet is in six languages, without dashes or middots', () => {
  for (const [lang, cat] of Object.entries(CATS)) {
    for (const k of KEYS) {
      const v = cat[`fp.${k}`];
      assert.ok(typeof v === 'string' && v.trim(), `${lang} fp.${k}`);
      assert.doesNotMatch(v, /[–—·]/, `${lang} fp.${k}: ${v}`);
    }
  }
  assert.equal(nl['fp.noneTitle'], 'Nog geen gedeelde reizen');
  assert.equal(nl['fp.planTrip'], 'Plan samen een reis');
});

test('the page plans a day only from the trip together, and their trips are no longer a list on it', () => {
  const src = readFileSync(new URL('../src/together/FriendView.jsx', import.meta.url), 'utf8');
  assert.match(src, /const next = list\.sharedNext;/);
  assert.match(src, /const planDay = next && /);
  assert.doesNotMatch(src, /AskJoin/, 'Vraag mee lives in her trips sheet now');
  assert.doesNotMatch(src, /fr-next/, 'no next-trip photo of theirs on the page');
  assert.doesNotMatch(src, /Bekijk|fr-on-photo/, 'no tinted pill as a button (note 68d)');
});

test('the friends mock holds a friend who shares no trips', () => {
  const src = readFileSync(new URL('../src/together/friendsMock.js', import.meta.url), 'utf8');
  const friends = [...src.matchAll(/kind: 'friend', userId: '([^']+)'/g)].map((m) => m[1]);
  const owners = new Set([...src.matchAll(/ownerId: '([^']+)'/g)].map((m) => m[1]));
  assert.ok(friends.includes('u-mira'));
  assert.ok(!owners.has('u-mira'), 'Mira shares no trips');
});

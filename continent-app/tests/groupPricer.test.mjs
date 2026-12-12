// K1 Friends round 4, lane G (decision-b.md sections 4 and 7): the group
// pricer (src/together/circle/groupPricer.js). Every member reads the same
// land figure from the group's style and headcount, whatever their own
// settings; a member's trip is lines that add up; Klaar's trip carries the
// style. The catalogue parts use public/app_data.json and skip without it.
// Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  groupChoices, groupDayEur, groupPricer, groupRequest, groupStyleOf, tripChoicesOf, tripDayEur, tripLines,
} from '../src/together/circle/groupPricer.js';
import { priceDay } from '../src/lib/price/priceDay.js';
import { priceRequest, requestKey } from '../src/lib/price/request.js';
import { normalizeStyle } from '../src/lib/travelStyles.js';
import { plannerStateFromPlan } from '../src/lib/myTrips.js';
import { circleTripStop } from '../src/together/circle/circleTrip.js';
import { styleOverrideOf } from '../src/lib/groupTripStyle.js';

const DATA = new URL('../public/app_data.json', import.meta.url);
const have = existsSync(DATA);
const data = have ? JSON.parse(readFileSync(DATA, 'utf8')) : null;
const skip = have ? false : 'public/app_data.json is not on this machine';

const WIN = { start: '2027-07-03', end: '2027-07-08', nights: 5 };
// The owner's own style: a couple, with a taste and extras.
const OWN = normalizeStyle({
  id: 'own1', name: 'Met de vrienden', tone: 'mist',
  who: { kind: 'couple', adults: 2, kids: 1 },
  stay: 'dorm', way: 'plane', priority: 'price',
  explore: { likes: ['beach', 'food'], personas: ['foodie'] },
  days: { pace: 'packed' },
  extras: { souvenirs: 25, buffer_pct: 5 },
});
// Two members' own settings, as far apart as they go on what moves a price.
const VIEWER_A = { group_size: 2, stay_tier: 'hotel4', lifestyle: { dinners: 7, cadence: 'week' }, transport_mode: 'car',
  price_view: 'total', price_span: 'trip', price_excluded: ['food'], baggage_key: 'checked_20kg', origin: 'AMS',
  drive_home: { lat: 52, lon: 5 }, date_mode: 'month', when_month: '2027-02', extras: { souvenirs: 100, buffer_pct: 15 } };
const VIEWER_B = { group_size: 1, stay_tier: 'private', transport_mode: 'train', price_view: 'pp', date_mode: 'any' };

test('the group snapshot keeps only the priced fields, the party is the headcount', () => {
  const g = groupStyleOf(OWN, 4);
  assert.deepEqual(Object.keys(g).sort(), ['extras', 'lifestyle', 'name', 'nameKey', 'stay', 'tone', 'way', 'ways', 'who']);
  assert.deepEqual(g.who, { kind: 'group', adults: 4, kids: 0, babies: 0 });
  assert.equal(g.stay, 'dorm');
  assert.deepEqual(g.extras, { souvenirs: 25, buffer_pct: 5 });
  // Never the owner's taste, never an id of the owner's own list.
  assert.equal(g.explore, undefined);
  assert.equal(g.days, undefined);
  assert.equal(g.id, undefined);
  // Under 086's 2 KB cap with room to spare.
  assert.ok(JSON.stringify(g).length < 2048);
  assert.equal(groupStyleOf(null, 4), null);
});

test('the request is pinned: view, switched-off items, bag, start and date mode', () => {
  const req = groupRequest(groupStyleOf(OWN, 4), 4, WIN);
  assert.equal(req.view, 'pp');
  assert.deepEqual(req.excluded, []);
  assert.equal(req.origin, null);
  assert.equal(req.driveHome, null);
  assert.equal(req.dateMode, 'dates');
  assert.equal(req.when.start, WIN.start);
  assert.equal(req.nights, 5);
  assert.deepEqual(req.group, { adults: 4, children: 0, babies: 0 });
  assert.equal(req.stay, 'dorm');
  assert.deepEqual(req.extras, { souvenirs: 25, buffer_pct: 5 });
  // Without a window: any time of year.
  assert.equal(groupRequest(groupStyleOf(OWN, 4), 4, null).dateMode, 'any');
  // The choices hold none of a viewer's own.
  const c = groupChoices(groupStyleOf(OWN, 4), 4);
  assert.equal(c.price_view, 'pp');
  assert.deepEqual(c.price_excluded, []);
  assert.equal(c.group_size, 4);
});

test('two viewers with different own settings get the same land figure', { skip }, () => {
  const style = groupStyleOf(OWN, 4);
  // Their own settings do move today's figure (the bug round 4 fixes).
  const lis = data.destinations.LIS;
  const own = (v) => priceDay(lis, priceRequest({ choices: v, departDate: WIN.start, returnDate: WIN.end, ownDates: true }), data.destinations)?.dayEur;
  assert.notEqual(own(VIEWER_A), own(VIEWER_B));
  // The group pricer reads none of them: each viewer builds their own pricer.
  const forA = groupPricer({ style, headcount: 4, win: WIN, destinations: data.destinations, fallback: { get: () => ({ dayEur: own(VIEWER_A) }) } });
  const forB = groupPricer({ style, headcount: 4, win: WIN, destinations: data.destinations, fallback: { get: () => ({ dayEur: own(VIEWER_B) }) } });
  assert.equal(requestKey(forA.request), requestKey(forB.request));
  const a = forA.get('LIS');
  const b = forB.get('LIS');
  assert.ok(Number.isFinite(a.dayEur) && a.dayEur > 0);
  assert.equal(a.dayEur, b.dayEur);
  // Each member's flight is their own line; the land is the same.
  const la = tripLines({ ...a, nights: WIN.nights, fare: 96 });
  const lb = tripLines({ ...b, nights: WIN.nights, fare: 140 });
  assert.equal(la.land, lb.land);
  assert.equal(la.stay, lb.stay);
  assert.notEqual(la.total, lb.total);
});

test('the lines add up, the extras included', { skip }, () => {
  const p = groupPricer({ style: groupStyleOf(OWN, 4), headcount: 4, win: WIN, destinations: data.destinations });
  const x = p.get('LIS');
  // The engine's day carries the extras as the traveller's own lines.
  assert.ok(x.day.lines.some((l) => l.key === 'souvenirs' && l.quality === 'yours'));
  assert.ok(x.day.lines.some((l) => l.key === 'margin'));
  const r = tripLines({ ...x, nights: WIN.nights, fare: 96 });
  assert.equal(r.souvenirs, 25);
  assert.ok(r.margin > 0);
  assert.equal(r.stay + r.souvenirs + r.margin, r.land);
  assert.equal(r.land + r.flight, r.total);
  assert.equal(r.land, Math.round(x.dayEur) * WIN.nights, 'the land is the day as printed times the nights (Waar and Klaar)');
  assert.ok(r.complete);
});

test('tripLines: a missing part is null, never zero; no extras without the engine lines', () => {
  assert.deepEqual(tripLines({ dayEur: 80, nights: 5, fare: null }), {
    stay: 400, souvenirs: null, margin: null, land: 400, flight: null, total: 400, complete: false,
  });
  const none = tripLines({ dayEur: null, nights: 5, fare: 96 });
  assert.equal(none.land, null);
  assert.equal(none.total, 96);
  assert.equal(none.complete, false);
  assert.equal(tripLines({ dayEur: 80, nights: null, fare: 96 }).land, null);
});

test('without a group style the pricer is today\'s: the fallback', () => {
  const fallback = { get: () => ({ dayEur: 50 }) };
  assert.equal(groupPricer({ style: null, headcount: 4, fallback }), fallback);
  assert.equal(groupPricer({ style: groupStyleOf(OWN, 4), headcount: 0, fallback }), fallback);
  assert.equal(groupPricer({ style: null, headcount: 4 }), null);
});

test('Klaar: the trip carries the party, the price request, the way and the label', () => {
  const c = tripChoicesOf(groupStyleOf(OWN, 4), 4, { circleId: 'c-family', groupName: 'Familie' });
  assert.equal(c.groupSize, 4);
  assert.deepEqual(c.priceRequest.extras, { souvenirs: 25, buffer_pct: 5 });
  assert.equal(c.priceRequest.stay, 'dorm');
  assert.equal(c.transportPref, 'auto');
  assert.equal(c.style.name, 'Met de vrienden');
  assert.deepEqual(c.style.group, { id: 'c-family', name: 'Familie' });
  assert.equal(tripChoicesOf(groupStyleOf({ ...OWN, way: 'car' }, 3), 3).transportPref, 'owncar');
  assert.equal(tripChoicesOf(null, 4), null);
  // makeCircleTrip's stop carries them (saveTripPlanStops writes stop.choices);
  // a group without a style writes the stop as before.
  const stop = circleTripStop({ destId: 'LIS', city: 'Lisbon', country: 'PT', start: WIN.start, end: WIN.end, choices: c });
  assert.equal(stop.choices, c);
  assert.equal('choices' in circleTripStop({ destId: 'LIS', city: 'Lisbon', country: 'PT', start: WIN.start, end: WIN.end }), false);
  // Reizen reads the trip at the group's party, not two people (myTrips.js).
  const st = plannerStateFromPlan({ stops: [{ destination_id: 'LIS', arrive_date: WIN.start, depart_date: WIN.end, choices: c }] });
  assert.equal(st.groupSize, 4);
  assert.equal(st.stayTier, 'dorm');
  assert.deepEqual(st.extras, { souvenirs: 25, buffer_pct: 5 });
});

// The ?friendsmock=groupstyle group's style (circlePlans.js mockOf), as the
// owner saved it for Familie.
const MOCK_STYLE = {
  name: 'Met de vrienden', nameKey: '', tone: 'mist', who: { kind: 'group', adults: 4, kids: 0, babies: 0 },
  stay: 'dorm', lifestyle: null, way: 'plane', ways: ['plane'], extras: { souvenirs: 25, buffer_pct: 0 },
};

test("Plan's style card prints the group page's figure for the same trip (groupstyle mock)", { skip }, () => {
  const dests = data.destinations;
  // The group's style page: the style at Lissabon in the group's window.
  const page = groupDayEur(MOCK_STYLE, 4, { destId: 'LIS', win: WIN }, dests);
  assert.ok(Number.isFinite(page) && page > 0);
  // The trip Klaar makes, saved and read back (a JSON round trip, as the
  // database gives it), then the override useTripPlanner loads.
  const c = tripChoicesOf(MOCK_STYLE, 4, { circleId: 'c-family', groupName: 'Familie' });
  const stop = JSON.parse(JSON.stringify(circleTripStop({ destId: 'LIS', city: 'Lisbon', country: 'PT', start: WIN.start, end: WIN.end, choices: c })));
  const o = styleOverrideOf(stop.choices);
  const card = tripDayEur(o, { destId: stop.destinationId, start: stop.arriveDate, end: stop.departDate }, dests);
  assert.equal(card, page);
  assert.equal(Math.round(card), Math.round(page));
  // With no place yet the card has no trip figure (it shows the studio's).
  assert.equal(tripDayEur(o, { destId: null }, dests), null);
  assert.equal(tripDayEur(null, { destId: 'LIS' }, dests), null);
});

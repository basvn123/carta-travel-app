// D10: the count of days with a price on the screen, taken before and after the sweep's plan is switched.
// Run: node --test tests/fareCoverage.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { coverageOf, drawAirports, summary } from "../scripts/eval/fare-coverage.mjs";

const NOW = Date.parse("2026-12-24T06:00:00Z");
const day = (l) => new Date(NOW + l * 86400000).toISOString().slice(0, 10);
const minute = (ageDays) => Math.floor((NOW - ageDays * 86400000) / 60000);
const fare = (age) => [100, "XX", "08:00", "10:00", 0, minute(age)];
const ALL = 4095;
const data = (routes) => ({ routes: { AAA: routes }, rank: [] });

test("a fare covers the days up to four off, as on the screen, and no further", () => {
  const one = coverageOf("AAA", { to: { BBB: { [day(20)]: fare(1) } } }, data({ BBB: ALL }), { now: NOW });
  const none = coverageOf("AAA", null, data({ BBB: ALL }), { now: NOW });
  assert.equal(none.shown, 0);
  assert.equal(none.asked, one.asked, "an airport without a file counts, with nothing held");
  assert.equal(one.monthsHeld, 1);
  // Nine days shown for one held; their weights are the weekday's times the lead's.
  assert.ok(one.shown > 8 * one.own * 0.6 && one.shown < 10 * one.own * 1.6);
});

test("an old fare is not shown, and a searched day without a flight is not a gap", () => {
  const old = coverageOf("AAA", { to: { BBB: { [day(20)]: fare(40) } } }, data({ BBB: ALL }), { now: NOW });
  assert.equal(old.shown, 0);
  const empty = coverageOf("AAA", { to: {}, none: { to: { BBB: { [day(20)]: [minute(1), "n"] } } } }, data({ BBB: ALL }), { now: NOW });
  assert.ok(empty.asked < old.asked);
});

test("a month the route does not fly in is not asked", () => {
  const january = coverageOf("AAA", null, data({ BBB: 1 }), { now: NOW });
  assert.equal(january.months, 1);
});

test("the same seed draws the same airports, and the interval holds the share", () => {
  const list = Array.from({ length: 50 }, (_, i) => `A${i}`);
  assert.deepEqual(drawAirports(list, 10, 3), drawAirports([...list].reverse(), 10, 3));
  assert.notDeepEqual(drawAirports(list, 10, 3), drawAirports(list, 10, 4));
  const parts = Array.from({ length: 40 }, (_, i) => ({ asked: 1, shown: i % 2, own: 0, routes: 1, months: 2, monthsHeld: 1 }));
  const s = summary(parts);
  assert.equal(s.shown.share, 0.5);
  assert.ok(s.shown.low < 0.5 && s.shown.high > 0.5 && s.shown.low > 0.3);
  assert.deepEqual(s.months, { share: 0.5, low: 0.5, high: 0.5 });
});

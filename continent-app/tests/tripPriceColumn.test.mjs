// K1, reel tabs v2 (judgement plan B2): the trip page's price column reads
// the engine's own figures two ways. The printed parts add up to the printed
// figure in every view, a part with no price is in no sum, and a leg's
// length comes from its own minutes or its clock times.
// Run: npm test (continent-app/). Pure: no app data needed.
import test from "node:test";
import assert from "node:assert/strict";
import { tripHasDay, tripPriceView } from "../src/planner/trip/tripPrice.js";
import { legMinutes } from "../src/planner/finder/finderText.js";

const priced = (parts, over = {}) => {
  const all = { travel: 0, flights: 0, airport: 0, transfers: 0, drive: 0, between: 0, car: 0, daytrips: 0, beds: 0, days: 0, ...parts };
  const grandTotal = Math.round(Object.values(all).reduce((n, v) => n + v, 0) * 100) / 100;
  return {
    parts: all, grandTotal, perPerson: grandTotal / (over.people || 2), stayCosts: [],
    flight: over.flight ?? { combinable: true },
    cartaFlight: over.cartaFlight ?? { out: { cost: { total: 1 } }, back: { cost: { total: 1 } } },
    travelSplit: { legacy: false, out: 0, back: 0 },
  };
};
const sum = (rows) => rows.reduce((n, r) => n + r.eur, 0);

test("the whole trip for the group: three parts add up to the whole euro total, getting around apart", () => {
  const p = priced({ flights: 174, beds: 909.58, days: 868.42 });
  const v = tripPriceView(p, { span: "trip", group: true, people: 2, nights: 7 });
  assert.equal(v.total, 1952);
  assert.deepEqual(v.sum.map((r) => r.key), ["travel", "stay", "food"]);
  assert.equal(sum(v.sum), v.total);
  assert.deepEqual(v.apart, ["around"]);
  assert.equal(v.soFar, true);
  assert.deepEqual(v.once, []);
});

test("a person: the engine's per person total, the parts still add up", () => {
  const p = priced({ flights: 174.37, transfers: 41.11, beds: 909.58, days: 868.42 });
  const v = tripPriceView(p, { span: "trip", group: false, people: 2, nights: 7 });
  assert.equal(v.total, Math.round(p.perPerson));
  assert.equal(sum(v.sum), v.total);
  assert.equal(v.sum.length, 4);
  assert.equal(v.soFar, false);
});

test("a day: the bed and food a night, the way there under Once, nothing invented", () => {
  const p = priced({ flights: 174, beds: 909.58, days: 868.42 });
  const v = tripPriceView(p, { span: "day", group: true, people: 2, nights: 7 });
  assert.equal(v.total, Math.round((909.58 + 868.42) / 7));
  assert.deepEqual(v.sum.map((r) => r.key), ["stay", "food"]);
  assert.equal(sum(v.sum), v.total);
  assert.deepEqual(v.once, [{ key: "travel", eur: 174 }]);
  assert.deepEqual(v.apart, ["around"]);
  const one = tripPriceView(p, { span: "day", group: false, people: 2, nights: 7 });
  assert.equal(one.total, Math.round((909.58 + 868.42) / 2 / 7));
  assert.equal(sum(one.sum), one.total);
  assert.deepEqual(one.once, [{ key: "travel", eur: 87 }]);
});

test("no nights or no bed and days parts: no day view, the whole trip instead", () => {
  const p = priced({ flights: 100, beds: 300, days: 200 });
  assert.equal(tripHasDay(p, 0), false);
  assert.equal(tripHasDay(priced({ flights: 100 }), 3), false);
  assert.equal(tripPriceView(p, { span: "day", group: true, people: 2, nights: 0 }).span, "trip");
});

test("a drive with nothing in getting around: not needed, in no sum and not under Not priced yet", () => {
  const p = priced({ drive: 182.37, beds: 640, days: 320.01 }, { flight: { driving: true }, cartaFlight: {} });
  const v = tripPriceView(p, { span: "trip", group: true, people: 2, nights: 4 });
  assert.equal(v.driving, true);
  assert.deepEqual(v.none, ["around"]);
  assert.deepEqual(v.apart, []);
  assert.equal(sum(v.sum), v.total);
});

test("no total: no figure", () => {
  assert.equal(tripPriceView(priced({}), { people: 2, nights: 3 }).total, null);
});

test("a leg's length: its own minutes first, else its clock times, else nothing", () => {
  assert.equal(legMinutes({ minutes: 160, dep: "07:25", arr: "09:05" }), 160);
  assert.equal(legMinutes({ min: 145 }), 145);
  assert.equal(legMinutes({ dep: "09:10", arr: "11:15" }), 125);
  assert.equal(legMinutes({ dep: "23:30", arr: "01:10" }), 100);
  assert.equal(legMinutes({ dep: "09:10" }), null);
  assert.equal(legMinutes(null), null);
});

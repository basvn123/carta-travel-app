// K1 Plan round 2, lane D: the found trip's one figure with two flips and
// its split as circles (src/planner/finder/tripFigure.js). Every reading is
// the engine's own total and parts divided the same way; the printed parts
// add up to the printed figure in all four readings; a day is the total
// divided by the days (and the people), as shown.
import test from "node:test";
import assert from "node:assert/strict";
import { canDay, circleSizes, tripReading, unitWords, INSIDE_FROM, SMALLEST } from "../src/planner/finder/tripFigure.js";

const slot = (id, eurGroup, extra = {}) => ({ id, labelKey: `tf.slot.${id}`, owner: "carta", eurGroup, eur: eurGroup == null ? null : eurGroup / 2, ...extra });
const trip = (over = {}) => ({
  id: "lis", nights: 5, month: 5,
  party: { adults: 2, children: 0, babies: 0, head: 2 },
  slots: [slot("flight", null), slot("stay", 771.4), slot("food", 446.9), slot("local", 0, { pick: { id: "public" } }), { id: "activities", eur: null, eurGroup: null }],
  total: { perPerson: 609.15, group: 1218.3 },
  ...over,
});
const sum = (r) => r.parts.reduce((a, p) => a + p.eur, 0);
const VIEWS = [{ group: true, day: false }, { group: false, day: false }, { group: true, day: true }, { group: false, day: true }];

test("the comp's four readings: 1.218, 609, 244, 122, each with parts adding up", () => {
  const [a, b, c, d] = VIEWS.map((v) => tripReading(trip(), v));
  assert.equal(a.total, 1218);
  assert.equal(b.total, 609);
  assert.equal(c.total, 244);
  assert.equal(d.total, 122);
  for (const r of [a, b, c, d]) assert.equal(sum(r), r.total, `parts add up (${r.group ? "group" : "person"}, ${r.day ? "day" : "trip"})`);
  // The comp: per day for two, 155 + 89 = 244 (the euro left goes to the bed).
  assert.deepEqual(c.parts, [{ id: "stay", eur: 155 }, { id: "food", eur: 89 }]);
});

test("a day is the total divided by the days and the people, as shown", () => {
  const t = trip();
  const day = tripReading(t, { group: true, day: true });
  assert.equal(day.total, Math.round(t.total.group / t.nights));
  const one = tripReading(t, { group: false, day: true });
  assert.equal(one.total, Math.round(t.total.group / t.nights / 2));
});

test("a line with no figure is apart and out of every sum", () => {
  const r = tripReading(trip(), { group: true });
  assert.deepEqual(r.apart, ["flight", "local"]);
  assert.ok(!r.parts.some((p) => p.id === "flight" || p.id === "local"));
});

test("a priced flight is a part in every reading, the parts still add up", () => {
  const t = trip({ slots: [slot("flight", 312.6), slot("stay", 771.4), slot("food", 446.9)], total: { perPerson: 765.45, group: 1530.9 } });
  for (const v of VIEWS) {
    const r = tripReading(t, v);
    assert.ok(r.parts.some((p) => p.id === "flight"));
    assert.equal(sum(r), r.total);
  }
});

test("a priced slot outside the five (activities) is a part, so nothing is pushed into the largest", () => {
  const t = trip({ slots: [slot("stay", 700), slot("food", 400), slot("activities", 120)], total: { perPerson: 610, group: 1220 } });
  const r = tripReading(t, { group: true });
  assert.deepEqual(r.parts, [{ id: "stay", eur: 700 }, { id: "food", eur: 400 }, { id: "activities", eur: 120 }]);
});

test("one traveller: the person flip reads the group, no day without nights", () => {
  const solo = trip({ party: { adults: 1, children: 0, babies: 0, head: 1 } });
  assert.equal(tripReading(solo, { group: false }).group, true);
  const none = trip({ nights: 0 });
  assert.equal(canDay(none), false);
  assert.equal(tripReading(none, { day: true }).day, false);
});

test("no engine total: no figure and no parts, never a made-up sum", () => {
  const r = tripReading(trip({ total: { perPerson: null, group: null } }), { group: true });
  assert.equal(r.total, null);
  assert.deepEqual(r.parts, []);
  assert.equal(canDay(trip({ total: {} })), false);
});

test("the circles: area follows the amount, the largest is 1, small ones carry the figure under", () => {
  const s = circleSizes([{ id: "stay", eur: 771 }, { id: "food", eur: 447 }, { id: "local", eur: 20 }]);
  assert.equal(s.stay.k, 1);
  assert.ok(Math.abs(s.food.k - Math.sqrt(447 / 771)) < 0.001);
  assert.equal(s.food.inside, s.food.k >= INSIDE_FROM);
  assert.equal(s.local.k, SMALLEST);
  assert.equal(s.local.inside, false);
});

test("the words under the figure follow the flight's three states", () => {
  assert.deepEqual(unitWords({ state: "open" }, ["flight"]), ["without"]);
  assert.deepEqual(unitWords({ state: "priced", kind: "fly" }, []), ["with"]);
  assert.deepEqual(unitWords({ state: "priced", kind: "car" }, []), ["withDrive"]);
  assert.deepEqual(unitWords({ state: "none", why: "ground" }, ["flight"]), ["ground"]);
  assert.deepEqual(unitWords({ state: "open" }, ["flight", "local"]), ["without", "soFar"]);
});

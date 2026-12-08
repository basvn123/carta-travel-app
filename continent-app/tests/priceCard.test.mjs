// K1 (reel tabs v2, plan commit 8): the found trip's price a day or for the
// whole trip, a person or for the group (src/planner/finder/priceCard.js).
// The same engine figures two ways: the parts add up to the printed figure in
// every view, a missing line stays out of every sum, the day is the engine's
// own day basis.
import test from "node:test";
import assert from "node:assert/strict";
import { hasDay, priceCardView, totalUnit } from "../src/planner/finder/priceCard.js";

const slot = (id, eur, extra = {}) => ({ id, labelKey: `tf.slot.${id}`, owner: "carta", eur, eurGroup: eur == null ? null : eur * 2, ...extra });
const trip = (over = {}) => {
  const t = {
    id: "x", nights: 7, month: 5,
    party: { adults: 2, children: 0, babies: 0, head: 2 },
    slots: [slot("flight", 155.4), slot("stay", 259.6), slot("food", 205.7), slot("local", 0, { pick: { id: "public" } }), { id: "activities", eur: null, eurGroup: null }],
    total: { perPerson: 620.7, group: 1241.4 },
    ...over,
  };
  // The quote rides hidden, as priceCandidate keeps it.
  Object.defineProperty(t, "quote", { value: { parts: { beds: 519.2, days: 411.4, transfers: 0, between: 0, car: 0 }, stayCosts: [] }, enumerable: false });
  return t;
};
const sum = (v) => v.sum.reduce((a, l) => a + l.eur, 0);

test("whole trip for the group: the parts add up to the engine's total, Not yet apart", () => {
  const v = priceCardView(trip(), { span: "trip", group: true });
  assert.equal(v.total, 1241);
  assert.equal(sum(v), 1241);
  assert.deepEqual(v.apart, ["local"]);
  assert.equal(v.soFar, true, "a Not yet line: the total is so far, never all in");
});

test("whole trip a person: the engine's per person figures, adding up", () => {
  const v = priceCardView(trip(), { span: "trip", group: false });
  assert.equal(v.total, 621);
  assert.equal(sum(v), 621);
});

test("a day: the engine's day basis, bed and days, the way there once", () => {
  const t = trip();
  assert.ok(hasDay(t));
  const p = priceCardView(t, { span: "day", group: false });
  // (519.2 + 411.4) / 2 people / 7 nights = 66.47
  assert.equal(p.total, 66);
  assert.equal(sum(p), 66);
  assert.deepEqual(p.sum.map((l) => l.id), ["stay", "days"]);
  assert.deepEqual(p.once, [{ id: "flight", eur: 155 }]);
  const g = priceCardView(t, { span: "day", group: true });
  assert.equal(g.total, 133);
  assert.equal(sum(g), 133);
  assert.deepEqual(g.once, [{ id: "flight", eur: 311 }]);
});

test("no day figure: the day view falls back to the whole trip", () => {
  const t = trip({ slots: [slot("flight", 155), slot("stay", null), slot("food", 206), slot("local", 0)] });
  assert.equal(hasDay(t), false);
  assert.equal(priceCardView(t, { span: "day", group: true }).span, "trip");
});

test("no group total: no figure for the group, never the per person one (judgement trips 5)", () => {
  const v = priceCardView(trip({ total: { perPerson: 620.7 } }), { span: "trip", group: true });
  assert.equal(v.total, null);
  assert.equal(priceCardView(trip({ total: { perPerson: 620.7 } }), { span: "trip", group: false }).total, 621);
});

test("one word beside a total for every screen: without the flight, so far, or all in (judgement trips 5)", () => {
  assert.equal(totalUnit(trip()), "SoFar", "public transport with no fare is Not yet");
  assert.equal(totalUnit(trip({ slots: [slot("flight", null), slot("stay", 259), slot("food", 206), slot("local", 40)] })), "Partial");
  assert.equal(totalUnit(trip({ slots: [slot("flight", 155), slot("stay", 259), slot("food", 206), slot("local", 40), { id: "activities", eur: null, eurGroup: null }] })), "");
});

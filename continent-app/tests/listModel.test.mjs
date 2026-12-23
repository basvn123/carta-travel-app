// K1 Plan round 2 (comp v4 final-06, final-07; bugs 14, 17 and 19): what the
// trips list prints (src/planner/finder/listModel.js). Every figure is the
// engine's; the per day figure reconciles with the total as shown.
import test from "node:test";
import assert from "node:assert/strict";
import { cardFigures, ticketWhen, unitKey } from "../src/planner/finder/listModel.js";
import { perDayFigure } from "../src/planner/finder/cardModel.js";
import { flightSlot } from "../src/planner/finder/flightSlot.js";

const t = (k, v = {}) => (k === "plan.dateRange" ? `${v.a} tot ${v.b}` : `${k}${Object.keys(v).length ? JSON.stringify(v) : ""}`);
const slot = (id, eurGroup, over = {}) => ({ id, eurGroup, eur: eurGroup == null ? null : eurGroup / 2, quality: eurGroup == null ? "missing" : "measured", pick: eurGroup == null ? null : { id: "swept" }, ...over });
const trip = (over = {}) => ({
  id: "tf_x", country: "Portugal", iso2: "PT", nights: 5, transport: "auto",
  gateway: { iata: "OPO", swept: true },
  dates: { out: "2027-05-01", back: "2027-05-06" },
  party: { adults: 2, children: 0, babies: 0, head: 2 },
  slots: [slot("flight", null), slot("stay", 690.4), slot("food", 413.8)],
  total: { perPerson: 552.1, group: 1104.2 },
  ...over,
});

test("the per day figure is the printed total over nights and people (bug 14)", () => {
  assert.equal(perDayFigure(1104, 5, 2), 110);
  // The audit's cases: each reads total / people / nights.
  assert.equal(perDayFigure(1626, 7, 2), 116);
  assert.equal(perDayFigure(1856, 7, 2), 133);
  assert.equal(perDayFigure(2375, 7, 2), 170);
  assert.equal(perDayFigure(3078, 7, 5), 88);
  assert.equal(perDayFigure(null, 5, 2), null);
  assert.equal(perDayFigure(1104, 0, 2), null);
});

test("a card's parts are whole euros that add up to its total", () => {
  const f = cardFigures(trip());
  assert.equal(f.total, 1104);
  assert.equal(f.bed + f.food, 1104, "bed and food sum to the total when they are its only parts");
  assert.equal(f.day, 110);
  assert.equal(f.flight, null, "an open flight has no figure");
  assert.equal(f.fs.state, "open");
  assert.equal(f.unitKey, "tf.card.forNPartial");
});

test("a priced flight is in the total and the unit says so", () => {
  const f = cardFigures(trip({ slots: [slot("flight", 300.2), slot("stay", 690.4), slot("food", 413.8)], total: { perPerson: 702.2, group: 1404.4 } }));
  assert.equal(f.flight + f.bed + f.food, f.total);
  assert.equal(f.unitKey, "tf.r2.u.withN");
});

test("the unit follows the flight slot and the party", () => {
  const solo = trip({ party: { adults: 1, children: 0, babies: 0, head: 1 } });
  assert.equal(unitKey(solo), "tf.card.forYouPartial");
  const ground = trip({ transport: "train", gateway: null, slots: [slot("stay", 690), slot("food", 414)] });
  assert.equal(unitKey(ground, flightSlot(ground)), "tf.r2.u.plainN");
  const drive = trip({ transport: "owncar", slots: [slot("flight", 180, { quality: "modelled", pick: { id: "drive" } }), slot("stay", 690), slot("food", 414)] });
  assert.equal(unitKey(drive, flightSlot(drive)), "tf.r2.u.driveN");
  const soFar = trip({ transport: "train", gateway: null, slots: [slot("stay", 690), slot("food", 414), slot("local", null)] });
  assert.equal(unitKey(soFar, flightSlot(soFar)), "tf.card.forNSoFar", "a ground trip with a line Not yet is 'so far', never 'without the flight'");
  const fares = trip({ slots: [slot("flight", 300), slot("stay", 690), slot("food", 414), slot("local", 0, { pick: { id: "public" } })] });
  assert.equal(unitKey(fares), "tf.card.forNSoFar");
});

test("the ticket's dates: exact, then the trips' shared dates (bug 17)", () => {
  const exact = { when: { mode: "exact", start: "2027-05-01", end: "2027-05-06" } };
  assert.equal(ticketWhen(exact, [], { t, lang: "nl" }), "1 tot 6 mei");
  const unsure = { when: { mode: "unsure", nights: 7 } };
  const trips = [trip({ dates: { out: "2027-01-02", back: "2027-01-09" } }), trip({ dates: { out: "2027-01-02", back: "2027-01-09" } })];
  assert.equal(ticketWhen(unsure, trips, { t, lang: "nl" }), "2 tot 9 jan", "trips priced on fixed dates never read 'not sure'");
});

test("months read with their nights, never 'mei tot 5 nachten' (bug 19)", () => {
  const s = { when: { mode: "months", months: [5], nights: 5 } };
  const trips = [trip({ dates: { out: "2027-05-01", back: "2027-05-06" } }), trip({ dates: { out: "2027-05-10", back: "2027-05-15" } })];
  assert.equal(ticketWhen(s, trips, { t, lang: "nl", monthNames: [{ m: 5, label: "mei" }] }), 'mei, pf.nightsN{"n":5}');
  assert.equal(ticketWhen({ when: { mode: "unsure" } }, [], { t }), "pf.when.unsure");
});

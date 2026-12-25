// K1 (reel tabs v2, checkpoint D2+D3): the trip page's day strip as data
// (src/planner/trip/dayStrip.js). The town brackets cover every night once,
// the day a trip moves on is a travel day, the last day is the way home.
import test from "node:test";
import assert from "node:assert/strict";
import { dayStrip, labelThatFits } from "../src/planner/trip/dayStrip.js";

const stop = (city, nights) => ({ nights, dest: { city } });

test("two towns: brackets cover every night once, a travel day between", () => {
  const s = dayStrip([stop("Porto", 4), stop("Pinhão", 3)], "2027-05-12");
  assert.equal(s.days.length, 8, "7 nights are 8 days");
  assert.deepEqual(s.brackets.map((b) => [b.from, b.to, b.city, b.nights]), [[1, 4, "Porto", 4], [5, 7, "Pinhão", 3]]);
  const covered = s.brackets.flatMap((b) => Array.from({ length: b.to - b.from + 1 }, (_, i) => b.from + i));
  assert.deepEqual(covered, [1, 2, 3, 4, 5, 6, 7], "every night once, none twice");
  assert.equal(s.brackets.reduce((n, b) => n + b.nights, 0), 7);
  assert.deepEqual(s.travel, [{ day: 1, from: -1, to: 0 }, { day: 5, from: 0, to: 1 }, { day: 8, from: 1, to: -1 }]);
  assert.equal(s.days[0].iso, "2027-05-12");
  assert.equal(s.days[7].iso, "2027-05-19");
  assert.equal(s.days[7].stop, null, "the way home belongs to no town");
});

test("one town, no dates", () => {
  const s = dayStrip([stop("Ghent", 3)]);
  assert.equal(s.days.length, 4);
  assert.equal(s.days[0].iso, "");
  assert.deepEqual(s.brackets, [{ from: 1, to: 3, city: "Ghent", nights: 3, stop: 0 }]);
});

test("a stop with no nights takes no bracket; no stops is no days", () => {
  const s = dayStrip([stop("Porto", 2), stop("Braga", 0), stop("Pinhão", 1)], "2027-05-12");
  assert.deepEqual(s.brackets.map((b) => b.city), ["Porto", "Pinhão"]);
  assert.deepEqual(dayStrip([], "2027-05-12"), { days: [], brackets: [], travel: [] });
});

test("a bracket says the longest label that fits whole, and the last when none does", () => {
  const widths = [120, 52, 24]; // the town and its nights, the nights, the number with the moon
  assert.equal(labelThatFits(widths, 200), 0);
  assert.equal(labelThatFits(widths, 120), 0, "an exact fit is a fit");
  assert.equal(labelThatFits(widths, 119), 1);
  assert.equal(labelThatFits(widths, 40), 2);
  assert.equal(labelThatFits(widths, 23), 2, "too small for all: the last, never an empty bracket");
  assert.equal(labelThatFits([0, 40, 24], 100), 1, "a label that is not laid out has not been measured");
});

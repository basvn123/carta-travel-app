// K1 (reel tabs v2, checkpoint D2+D3): the countdown stub as parts
// (src/planner/trip/tripHead.js countdownParts), the same calendar-day rule
// as countdownText.
import test from "node:test";
import assert from "node:assert/strict";
import { countdownParts } from "../src/planner/trip/tripHead.js";

const at = (iso) => new Date(`${iso}T09:00:00`);

test("days to go, tomorrow, a day of the trip, done, no dates", () => {
  assert.deepEqual(countdownParts("2027-06-05", "2027-06-12", at("2026-10-30")), { state: "before", n: 218 });
  assert.deepEqual(countdownParts("2027-06-05", "2027-06-12", at("2027-06-04")), { state: "before", n: 1 });
  assert.deepEqual(countdownParts("2027-06-05", "2027-06-12", at("2027-06-07")), { state: "on", n: 3, of: 8 });
  assert.deepEqual(countdownParts("2027-06-05", "2027-06-12", at("2027-06-13")), { state: "past" });
  assert.equal(countdownParts("", "", at("2027-06-13")), null);
});

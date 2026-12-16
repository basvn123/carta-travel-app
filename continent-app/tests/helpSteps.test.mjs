// K1 Plan round 2 (bug 20): Help me kiezen walks the same questions from
// every door, and skips a question an earlier answer made moot.
import test from "node:test";
import assert from "node:assert/strict";
import { helpNext, helpSteps } from "../src/planner/finder/helpSteps.js";

const ALL = ["g:shape", "g:likes", "g:weather", "g:reach", "g:how"];

test("the walk is every guide question, from the first", () => {
  assert.deepEqual(helpSteps(ALL), ALL);
  assert.deepEqual(helpSteps(["sleep", ...ALL, "g:trips".replace("g:trips", "x")]), ALL);
});

test("next skips what the answers dropped, and ends at -1", () => {
  assert.equal(helpNext(ALL, 0, ALL), 1);
  assert.equal(helpNext(ALL, 3, ALL.filter((x) => x !== "g:how")), -1, "no flying drops Flights first");
  assert.equal(helpNext(ALL, 4, ALL), -1);
  assert.equal(helpNext(ALL, 1, null), 2);
});

// K1 (reel tabs v2; carta-design 1, owner 2026-12-02): the price lines are
// rounded so they add up to the total exactly, the leftover on the largest
// line, with no "Rounding" line (src/planner/finder/finderText.js wholeParts).
import test from "node:test";
import assert from "node:assert/strict";
import { wholeParts } from "../src/planner/finder/finderText.js";

const sum = (xs) => xs.filter((x) => x != null).reduce((a, b) => a + b, 0);

test("the printed lines add up to the total", () => {
  const parts = [310.4, 519.4, 410.4];
  const out = wholeParts(parts, 1240.2);
  assert.equal(sum(out), 1240);
  assert.deepEqual(out, [310, 520, 410], "the euro left goes to the largest line");
});

test("a line with no figure stays out of the sum", () => {
  const out = wholeParts([155.6, null, 206.6], 362.2);
  assert.equal(out[1], null);
  assert.equal(sum(out), 362);
});

test("no total: each line rounded on its own", () => {
  assert.deepEqual(wholeParts([1.4, 2.6], null), [1, 3]);
  assert.deepEqual(wholeParts([null, null], 10), [null, null]);
});

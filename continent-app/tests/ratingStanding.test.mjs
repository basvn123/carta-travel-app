// l15: the rating sheet never draws a bar for a zero.
import test from "node:test";
import assert from "node:assert/strict";
import { partWidth } from "../src/lib/ratingStanding.js";

test("a part's bar: zero is zero, a sliver is seen, never past the end", () => {
  assert.deepEqual([0, 0.004, 0.5, 1, 1.2].map(partWidth), [0, 2, 50, 100, 100]);
});

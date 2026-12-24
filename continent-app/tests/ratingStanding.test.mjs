// l15: the rating sheet never says "above 0%" and never draws a bar for a zero.
import test from "node:test";
import assert from "node:assert/strict";
import { countryStanding, partWidth } from "../src/lib/ratingStanding.js";

const at = (country_rank, country_n) => countryStanding({ country_rank, country_n });

test("the standing in words: best, top, above, and nothing for the last", () => {
  assert.deepEqual(at(1, 300), { key: "rs.cBest" });
  assert.deepEqual(at(2, 300), { key: "rs.cTop", pct: 1 });
  assert.deepEqual(at(30, 300), { key: "rs.cTop", pct: 10 });
  assert.deepEqual(at(150, 300), { key: "rs.cAbove", pct: 50 });
  assert.equal(at(300, 300), null);
  assert.equal(at(299, 300), null);
  assert.equal(countryStanding(null), null);
  assert.equal(at(0, 300), null);
});

test("a part's bar: zero is zero, a sliver is seen, never past the end", () => {
  assert.deepEqual([0, 0.004, 0.5, 1, 1.2].map(partWidth), [0, 2, 50, 100, 100]);
});

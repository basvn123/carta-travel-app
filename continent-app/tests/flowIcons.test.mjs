// K1 (reel tabs v2, checkpoint D1): every answer of a setup or
// help-me-choose question has its own cut-paper glyph in the house set.
//   - each option icon in questions.js is a key of HouseIcons.jsx
//   - no glyph serves two answers of one question
// The day questions (daysAsk, r:*, daysHow) keep stock names until their
// own stage and are left out here.
// Run: npm test (from continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUESTIONS } from "../src/planner/flow/questions.js";

const src = readFileSync(new URL("../src/components/HouseIcons.jsx", import.meta.url), "utf8");
const HOUSE = new Set([...src.matchAll(/^\s*(\w+): (?:solid|glyph)\('/gm)].map((m) => m[1]));
const FLOW = Object.entries(QUESTIONS).filter(([id]) => !id.startsWith("r:") && !id.startsWith("days"));

test("K1: every setup and guide answer icon is a house glyph", () => {
  let seen = 0;
  for (const [id, q] of FLOW) {
    for (const o of q.options || []) {
      if (!o.icon) continue;
      seen += 1;
      assert.ok(HOUSE.has(o.icon), `${id}: ${o.value} names ${o.icon}, not in HouseIcons.jsx`);
    }
  }
  assert.ok(seen >= 30, `only ${seen} icons seen`);
});

test("K1: no glyph serves two answers of one question", () => {
  for (const [id, q] of FLOW) {
    const icons = (q.options || []).map((o) => o.icon).filter(Boolean);
    assert.equal(new Set(icons).size, icons.length, id);
  }
});

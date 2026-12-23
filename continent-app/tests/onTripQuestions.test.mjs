// K1 (reel tabs v2, final pass 2): the on-trip questions as checkpoint D1
// draws them. Where you are and Until when each say what they need in one
// line, in six languages, and the last one's button names Create trip.
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { QUESTIONS } from "../src/planner/flow/questions.js";
import { footOf } from "../src/planner/flow/flowGraph.js";
import { normalizeSettings } from "../src/planner/flow/tripSettings.js";

const LANGS = ["en", "de", "nl", "fr", "es", "it"];
const dict = (l) => readFileSync(new URL(`../src/i18n/${l}.js`, import.meta.url), "utf8");

test("the on-trip questions carry a help line, read in six languages", () => {
  for (const id of ["nowWhere", "nowUntil"]) {
    const key = QUESTIONS[id].helpKey;
    assert.ok(key, `${id} has no helpKey`);
    for (const l of LANGS) {
      const m = dict(l).match(new RegExp(`"${key.replace(/\./g, "\\.")}":\\s*"([^"]+)"`));
      assert.ok(m && m[1].trim(), `${l}: ${key} missing`);
      assert.doesNotMatch(m[1], /[–—]/, `${l}: ${key} has a dash`);
    }
  }
});

test("the last on-trip question leads to Create, and its button says so", () => {
  const s = normalizeSettings({ kind: "now" });
  const foot = footOf(s, "nowUntil");
  assert.equal(foot.main, "create");
  assert.equal(foot.nextId, null);
  const src = readFileSync(new URL("../src/planner/flow/PlanFlow.jsx", import.meta.url), "utf8");
  assert.match(src, /foot\.main === 'create' \? t\('pf\.go\.next', \{ name: t\('pf\.create\.go'\) \}\)/);
});

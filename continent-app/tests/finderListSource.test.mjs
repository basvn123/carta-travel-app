// G12 plan rethink B7a: source checks on Trips for you, where a render test
// (vite SSR) cannot run on every machine (progress.md, orchestrator note
// 2026-11-24). Run: npm test (continent-app/). Pure: reads the source.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/planner/finder/TripsForYou.jsx", import.meta.url), "utf8");

test("Search more shows under the list with rows and without (B6 deferral)", () => {
  assert.equal(src.split("{searchMoreSection}").length - 1, 2, "both list branches draw it");
  assert.match(src, /const searchMoreSection = input && trips\.length > 0 &&/, "only with a list, never on its own");
  assert.doesNotMatch(src, /const searchMoreSection = [^\n]*rows\.length/, "not tied to the themed rows");
});

// K1 step D, stage 3 (the flow comp, merge 5): the phone tabs and the
// 820 to 1023 px pill became one floating List and Map pill below 1024 px.
test("R7, K1 stage 3: below 1024 px List and Map are one floating pill; the side map from 1024 px", () => {
  assert.match(src, /\{!wide && trips\.length > 0 && \(\s*<div className="tff-fab-slot">\s*<Segmented[^>]*className="tff-viewtabs"/);
  assert.match(src, /const WIDE = '\(min-width: 1024px\)'/, "desktop keeps its layout");
});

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

// K1 (reel tabs v2, checkpoint D2+D3): below 1024 px List and Map are one
// small control at the right of the head (it was a floating pill).
test("R7, K1 D2+D3: below 1024 px List and Map sit in the head; the side map from 1024 px", () => {
  assert.match(src, /const viewTabs = !wide && trips\.length > 0 && \(\s*<Segmented[^>]*className="tff-viewtabs"/);
  assert.match(src, /<SheetHead onBack=\{onBack\}[^>]*end=\{viewTabs \|\| null\}/);
  assert.doesNotMatch(src, /tff-fab-slot/, "no floating pill left");
  assert.match(src, /const WIDE = '\(min-width: 1024px\)'/, "desktop keeps its layout");
});

test("K1 D2+D3: the card menu is More like this and Not for me; Compare is a tick on the card", () => {
  const card = readFileSync(new URL("../src/planner/finder/TripCard.jsx", import.meta.url), "utf8");
  assert.match(card, /tf\.menu\.notForMe/);
  assert.match(card, /tf\.ml\.more/);
  assert.doesNotMatch(card, /tf\.keep\.skipFor|tf\.ml\.less\b/, "Skip and Less like this merged into Not for me");
  assert.match(card, /className=\{`tff-card-cmp/);
  assert.match(src, /onLess: lessLike/, "Not for me is the list's own lessLike (hide, move down, one Undo)");
});

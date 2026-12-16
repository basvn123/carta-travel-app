// G12 plan rethink B7a: source checks on Trips for you, where a render test
// (vite SSR) cannot run on every machine (progress.md, orchestrator note
// 2026-11-24). Run: npm test (continent-app/). Pure: reads the source.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/planner/finder/TripsForYou.jsx", import.meta.url), "utf8");

test("Search more shows under every list view: the swipe deck, the list with rows and without (B6 deferral)", () => {
  // K1 Plan round 2: the swipe deck is a third view of the same trips.
  assert.equal(src.split("{searchMoreSection}").length - 1, 3, "the deck and both list branches draw it");
  assert.match(src, /const list = swipe \? \([\s\S]*?\{deck\}[\s\S]*?\{searchMoreSection\}[\s\S]*?\) : rows\.length/, "the deck view draws it under the deck");
  assert.match(src, /const searchMoreSection = input && trips\.length > 0 &&/, "only with a list, never on its own");
  assert.doesNotMatch(src, /const searchMoreSection = [^\n]*rows\.length/, "not tied to the themed rows");
});

// K1 (reel tabs v2, checkpoint D2+D3): the view switch is one small control
// at the right of the head (it was a floating pill). K1 Plan round 2: Swipen,
// Lijst and Kaart below 1024 px; from 1024 px Swipen and Lijst, the map the
// column beside them.
test("R7, K1 D2+D3, round 2: the view switch sits in the head, Kaart below 1024 px; the side map from 1024 px", () => {
  assert.match(src, /const viewTabs = trips\.length > 0 && \(\s*<Segmented[^>]*className="r2l-views"/);
  assert.match(src, /\.\.\.\(wide \? \[\] : \[\{ value: 'map'/, "Kaart only below 1024 px");
  assert.match(src, /<div className="r2l-head">[\s\S]*?\{viewTabs\}\s*<\/div>/, "the switch at the right of the head");
  assert.match(src, /const side = wide && sort\.side !== false;/, "from 1024 px the map stands beside the trips");
  assert.match(src, /const onMap = !wide && view === 'map';/, "the map view only below 1024 px");
  assert.doesNotMatch(src, /tff-fab-slot/, "no floating pill left");
  assert.match(src, /const WIDE = '\(min-width: 1024px\)'/, "desktop keeps its layout");
});

test("K1 D2+D3: the card menu is More like this and Not for me; Compare is a tick on the card", () => {
  const card = readFileSync(new URL("../src/planner/finder/TripCard.jsx", import.meta.url), "utf8");
  assert.match(card, /tf\.menu\.notForMe/);
  assert.match(card, /tf\.ml\.more/);
  assert.doesNotMatch(card, /tf\.keep\.skipFor|tf\.ml\.less\b/, "Skip and Less like this merged into Not for me");
  assert.match(card, /className=\{`tff-card-cmp/);
  // K1 Plan round 2: the list and swipe cards keep the same menu and tick.
  const r2 = readFileSync(new URL("../src/planner/finder/ResultCards.jsx", import.meta.url), "utf8");
  assert.match(r2, /<CardMenu name=\{name\}/);
  assert.match(r2, /className=\{`r2l-cmp/);
  assert.match(src, /onLess: lessLike/, "Not for me is the list's own lessLike (hide, move down, one Undo)");
});

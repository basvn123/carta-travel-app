// K1 Plan round 2: the trips' place names in the app's language
// (src/planner/finder/usePlaceNames.js localTownName): a town's own name in
// the language, else its main (local) name, so Dutch reads "Brugge".
import test from "node:test";
import assert from "node:assert/strict";
import { localTownName } from "../src/planner/finder/usePlaceNames.js";

const town = (names, l, lat, lon, pop = 1000) => ({ names, folds: names.map((n) => n.toLowerCase()), l, lat, lon, pop });
const TOWNS = [
  town(["Brugge", "Bruges"], { en: "Bruges", fr: "Bruges", es: "Brujas" }, 51.21, 3.22, 118000),
  town(["Roma", "Rome"], { en: "Rome", nl: "Rome", de: "Rom" }, 41.9, 12.5, 2800000),
  town(["Bruges"], {}, 44.8, -0.6, 2000),
];

test("the language's own name wins", () => {
  assert.equal(localTownName(TOWNS, "Rome", 41.9, 12.5, "de"), "Rom");
  assert.equal(localTownName(TOWNS, "Bruges", 51.21, 3.22, "es"), "Brujas");
});

test("no name of its own: the main, local name (Brugge in Dutch)", () => {
  assert.equal(localTownName(TOWNS, "Bruges", 51.21, 3.22, "nl"), "Brugge");
});

test("only a town near the place counts, else null", () => {
  assert.equal(localTownName(TOWNS, "Bruges", 44.8, -0.6, "nl"), "Bruges", "the French Bruges, not Brugge");
  assert.equal(localTownName(TOWNS, "Gent", 51.05, 3.72, "nl"), null);
});

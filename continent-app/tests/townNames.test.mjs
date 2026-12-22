// A town's name in the reader's language on every card (src/lib/townNames.js) and the script that builds its tables
// (scripts/build-town-names.mjs). The catalogue's English name stays the key and the fallback.
import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { localTownName, townNameIn, loadTownNames } from "../src/lib/townNames.js";
import { TABLE_LANGS, buildTables, nameFor } from "../scripts/build-town-names.mjs";
import { prepareTowns } from "../src/lib/search/gazetteer.js";
import { cachedName } from "../src/together/placeNameCache.js";

test("before its table is here a name is the English one, without the airport", () => {
  assert.equal(townNameIn("LIS", "nl"), undefined);
  assert.equal(localTownName("LIS", "Lisbon", "nl"), "Lisbon");
  assert.equal(localTownName("FCO", "Rome (Fiumicino)", "nl"), "Rome");
  assert.equal(localTownName("LIS", "Lisbon", undefined), "Lisbon");
});

test("with the table: the reader's name, and English where it stands", async () => {
  await loadTownNames("nl");
  await loadTownNames("de");
  assert.equal(localTownName("LIS", "Lisbon", "nl"), "Lissabon");
  assert.equal(localTownName("gem:bruges", "Bruges", "nl"), "Brugge");
  assert.equal(localTownName("gem:bruges", "Bruges", "de"), "Brügge");
  assert.equal(localTownName("MUC", "Munich", "de"), "München");
  assert.equal(localTownName("FCO", "Rome (Fiumicino)", "de"), "Rom");
  assert.equal(townNameIn("OPO", "nl"), null, "Porto is Porto");
  assert.equal(localTownName("OPO", "Porto", "nl"), "Porto");
  assert.equal(localTownName("LIS", "Lisbon", "en"), "Lisbon");
  assert.equal(localTownName("HER", "Heraklion (Crete)", "nl"), "Heraklion (Crete)", "a region in brackets stays");
  assert.equal(localTownName(undefined, undefined, "nl"), "");
  assert.equal(localTownName("toString", "Nowhere", "nl"), "Nowhere", "an id is never an object's own method");
});

test("an unknown language or place loads nothing and breaks nothing", async () => {
  await loadTownNames("pt");
  assert.equal(localTownName("LIS", "Lisbon", "pt"), "Lisbon");
});

test("Vrienden reads the same table, so one town has one name on every screen", () => {
  assert.equal(cachedName("LIS", "nl"), "Lissabon");
  assert.equal(cachedName("OPO", "nl"), null);
});

test("every table is small and holds plain, different names", async () => {
  for (const lang of TABLE_LANGS) {
    const { default: table } = await import(`../src/data/town-names/${lang}.js`);
    const names = Object.values(table);
    assert.ok(names.length > 100, `${lang}: ${names.length} names`);
    assert.ok(gzipSync(JSON.stringify(table)).length < 25 * 1024, lang);
    for (const n of names) assert.ok(n && n === n.trim() && !/[()–—]/.test(n), `${lang}: "${n}"`);
  }
});

test("the script: a language's own name, the main name, and what says nothing new", () => {
  const [bruges, chamonix, paros, macerata, lodz] = prepareTowns([
    [1, ["Brugge", "Bruges", "Brujas"], 51.2, 3.22, "BE", "VLG", 118000, { en: "Bruges", es: "Brujas", fr: "Bruges" }],
    [2, ["Chamonix-Mont-Blanc", "Chamonix"], 45.9, 6.87, "FR", "84", 10000],
    [3, ["Páros", "Paros"], 37.08, 25.15, "GR", "ESYE42", 6000],
    [4, ["Macerata"], 43.3, 13.45, "IT", "11", 40000, { nl: "Provincie Macerata" }],
    [5, ["Łódź", "Lodz"], 51.75, 19.46, "PL", "74", 700000],
  ]);
  assert.equal(nameFor(bruges, "Bruges", "BE", "nl"), "Brugge");
  assert.equal(nameFor(bruges, "Bruges", "BE", "es"), "Brujas");
  assert.equal(nameFor(bruges, "Bruges", "BE", "fr"), null);
  assert.equal(nameFor(chamonix, "Chamonix", "FR", "fr"), null, "only longer");
  assert.equal(nameFor(paros, "Paros", "GR", "nl"), null, "a Greek accent");
  assert.equal(nameFor(macerata, "Macerata", "IT", "nl"), null, "the province");
  assert.equal(nameFor(lodz, "Lodz", "PL", "nl"), "Łódź");
  assert.equal(nameFor(null, "Paris", "FR", "es"), "París", "a reviewed name needs no town");
});

test("the script: the town near the place, in its own country", () => {
  const towns = prepareTowns([
    [1, ["Brugge", "Bruges"], 51.2, 3.22, "BE", "VLG", 118000],
    [2, ["Bruges"], 44.88, -0.61, "FR", "75", 12650],
  ]);
  const t = buildTables({
    "gem:bruges": { city: "Bruges", iso2: "BE", lat: 51.21, lon: 3.22 },
    "gem:fr": { city: "Bruges", iso2: "FR", lat: 44.88, lon: -0.61 },
    "gem:far": { city: "Bruges", iso2: "BE", lat: 50, lon: 5.9 },
  }, towns);
  assert.deepEqual(t.nl, { "gem:bruges": "Brugge" });
});

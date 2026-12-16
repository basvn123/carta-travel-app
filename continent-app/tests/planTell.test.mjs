// K1 Plan round 1 (owner notes 72 a, 73 b, 75 b): "Zeg het in een zin" is
// the Plan flow's first question, with the ticket on top filling as the
// words are read, and the departure has one editor (the Settings start step,
// also the flow's From question).
// Run: node --test tests/planTell.test.mjs (from continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { ticketFields } from "../src/planner/flow/tellTicket.js";
import { recQuery, toPick } from "../src/planner/flow/placeRecs.js";
import { startAsFrom } from "../src/browse/settings/startModel.js";
import { tellSettings } from "../src/planner/flow/tellChips.js";
import { parseTrip } from "../src/lib/plan/parseTrip.js";
import { normalizeSettings } from "../src/planner/flow/tripSettings.js";
import { askOpen } from "../src/planner/flow/flowGraph.js";

const NAMES = { BE: "België", PT: "Portugal", NL: "Nederland" };
const nameOf = (iso) => NAMES[iso] || iso;

test("the ticket: Van is the app's start until the trip has its own From", () => {
  const start = { name: "Leuven", iso2: "BE" };
  assert.deepEqual(ticketFields(normalizeSettings({}), { start, countryName: nameOf }),
    { from: "Leuven", fromCountry: "België", to: "", toCountry: "" });
  const own = normalizeSettings({ from: { name: "Utrecht", lat: 52.09, lng: 5.12, countryCode: "NL" } });
  assert.equal(ticketFields(own, { start, countryName: nameOf }).from, "Utrecht");
  assert.equal(ticketFields(own, { start, countryName: nameOf }).fromCountry, "Nederland");
  // A country start reads once.
  assert.equal(ticketFields(normalizeSettings({}), { start: { name: "België", iso2: "BE" }, countryName: nameOf }).fromCountry, "");
});

test("the ticket: Naar fills from the places the words name, with their country", () => {
  const town = normalizeSettings({ places: [{ kind: "place", id: "LIS", iso2: "PT", name: "Lissabon" }] });
  assert.deepEqual(ticketFields(town, { countryName: nameOf }), { from: "", fromCountry: "", to: "Lissabon", toCountry: "Portugal" });
  const country = normalizeSettings({ places: [{ kind: "country", id: "PT", iso2: "PT", name: "Portugal" }] });
  assert.equal(ticketFields(country, { countryName: nameOf }).toCountry, "");
  const two = normalizeSettings({ places: [
    { kind: "place", id: "LIS", iso2: "PT", name: "Lissabon" }, { kind: "place", id: "OPO", iso2: "PT", name: "Porto" },
  ] });
  assert.deepEqual([ticketFields(two, { countryName: nameOf }).to, ticketFields(two, { countryName: nameOf }).toCountry], ["Lissabon, Porto", "Portugal"]);
});

test("the words are read once, on Tell: a month said answers When, so the flow skips it", () => {
  const now = tellSettings(normalizeSettings({}), parseTrip("met z'n tweeën in mei", {}), {});
  assert.ok(now.words.includes("when"));
  assert.deepEqual(now.settings.when.months, [5]);
  assert.equal(askOpen(now.settings, "when"), false);
  // Nothing typed: When stays a question.
  assert.equal(askOpen(tellSettings(normalizeSettings({}), parseTrip("", {}), {}).settings, "when"), true);
});

test("place recommendations: only while a name is typed and the words named no place", () => {
  assert.equal(recQuery("L"), "");
  assert.equal(recQuery("Lis"), "Lis");
  assert.equal(recQuery("Costa Brava"), "Costa Brava");
  assert.equal(recQuery("een week naar zee in mei"), "", "a sentence is for the parser");
  assert.equal(recQuery("Lissabon", [{ kind: "place", id: "LIS" }]), "");
});

test("a recommendation becomes the trip's place", () => {
  assert.deepEqual(toPick({ type: "country", cc: "PT", name: "Portugal" }, []), { kind: "country", id: "PT", iso2: "PT", name: "Portugal" });
  assert.deepEqual(toPick({ type: "place", id: "LIS", cc: "PT", name: "Lissabon" }, [{ id: "LIS", iso2: "PT" }]),
    { kind: "place", id: "LIS", iso2: "PT", name: "Lissabon" });
  assert.equal(toPick(null, []), null);
  assert.equal(toPick({ type: "country", name: "Nowhere" }, []), null);
});

test("one departure editor: the app's start as the trip's From", () => {
  const town = { name: "Leuven", lat: 50.88, lon: 4.7, iso2: "BE" };
  assert.deepEqual(startAsFrom({ originKind: "place", fromPlace: town }, null, nameOf),
    { name: "Leuven", lat: 50.88, lng: 4.7, countryCode: "BE" });
  // A country start is named after the country, at its start town.
  assert.deepEqual(startAsFrom({ originKind: "country", originCountry: "BE", fromPlace: { name: "Brussel", lat: 50.85, lon: 4.35 } }, null, nameOf),
    { name: "België", lat: 50.85, lng: 4.35, countryCode: "BE" });
  // No start picked: the home airport's town.
  assert.deepEqual(startAsFrom({ originKind: "place", fromPlace: null }, { name: "Brussel", lat: 50.9, lon: 4.48 }, nameOf),
    { name: "Brussel", lat: 50.9, lng: 4.48, countryCode: "" });
  assert.equal(startAsFrom({}, null, nameOf), null);
});

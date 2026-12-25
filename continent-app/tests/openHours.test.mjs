// E8 (rows I-3, I-7): opening hours on one date. A wrong "open" sends somebody to a
// shut door, so what cannot be read must answer "unknown".
// Run: node --test tests/openHours.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { hoursOn, openFor, nextOpen, dateParts } from "../src/lib/openHours.js";

const WED = "2027-07-07"; const MON = "2027-06-14"; const SUN = "2027-06-13"; const WINTER = "2027-01-21";
const spans = (text, day) => { const h = hoursOn(text, day); return h.state === "open" ? h.spans : h.state; };

test("weekdays are Monday first", () => {
  assert.deepEqual(dateParts(MON), { year: 2027, month: 6, day: 14, weekday: 0 });
  assert.equal(dateParts("2027-02-30"), null);
  assert.equal(dateParts(null), null);
});

const CASES = [
  ["We-Mo 09:00-18:00", [[540, 1080]], [[540, 1080]], [[540, 1080]], [[540, 1080]]],
  ["24/7", [[0, 1440]], [[0, 1440]], [[0, 1440]], [[0, 1440]]],
  ["Tu-Su 10:00-18:00", [[600, 1080]], "closed", [[600, 1080]], [[600, 1080]]],
  ["Mo off; Tu-Su 10:00-18:00", [[600, 1080]], "closed", [[600, 1080]], [[600, 1080]]],
  ["Apr-Oct: Tu-Su 10:00-17:00; Nov-Mar: Sa,Su 11:00-16:00", [[600, 1020]], "closed", [[600, 1020]], "closed"],
  ["Tu-Fr 09:00-12:00,14:00-18:00; Sa 10:00-12:00; PH off", [[540, 720], [840, 1080]], "closed", "closed", [[540, 720], [840, 1080]]],
  ["Mo-Fr 10:00-12:00, Sa,Su 10:00-14:00", [[600, 720]], [[600, 720]], [[600, 840]], [[600, 720]]],
  ["Apr 01-Oct 31 10:00-18:00", [[600, 1080]], [[600, 1080]], [[600, 1080]], "closed"],
  ["Dec 20-Jan 31 10:00-16:00", "closed", "closed", "closed", [[600, 960]]],
  ["Mo-Sa 10:00-18:00; Su,PH 12:00-18:00", [[600, 1080]], [[600, 1080]], [[720, 1080]], [[600, 1080]]],
  ["Fr-Su 10:00-02:00", "closed", "closed", [[600, 1560]], "closed"],
  ["10:00 - 18:00", [[600, 1080]], [[600, 1080]], [[600, 1080]], [[600, 1080]]],
  // A list whose hours come last, and a day off after a comma.
  ["Tu-Su 11:00-17:00; Jan 01,May 01,Dec 25 off", [[660, 1020]], "closed", [[660, 1020]], [[660, 1020]]],
  ["09:00-13:00, Mo closed", [[540, 780]], "closed", [[540, 780]], [[540, 780]]],
  ["Mar 01-Jun 30,Sep 01-Oct 31 09:30-17:00; Jul 01-Aug 31 09:30-18:00", [[570, 1080]], [[570, 1020]], [[570, 1020]], "closed"],
  // Under repair for years; and hours of a year that is over.
  ["2026 Feb 09-2028 Dec 02 off", "closed", "closed", "closed", "closed"],
  ["2025 Mar 31-2025 Nov 02 10:00-16:30", "unknown", "unknown", "unknown", "unknown"],
  // Only a season is named as shut: the rest of the year says nothing.
  ["Oct-Mar off", "unknown", "unknown", "unknown", "closed"],
];
for (const [text, wed, mon, sun, winter] of CASES) {
  test(`"${text}"`, () => {
    assert.deepEqual([spans(text, WED), spans(text, MON), spans(text, SUN), spans(text, WINTER)], [wed, mon, sun, winter]);
  });
}

test("what cannot be read is unknown, never open", () => {
  for (const text of ["", null, "by appointment", "Mo[1] 10:00-12:00", "week 10-40 10:00-18:00", "Su[1] 14:00-17:00", "Mo-Fr", "zondag 10 tot 12", "10:00-18:00 \"on request\"", "easter-Oct 10:00-18:00"]) {
    assert.equal(hoursOn(text, WED).state, "unknown", String(text));
    assert.equal(openFor(text, WED, 600, 660), "unknown", String(text));
  }
  assert.equal(hoursOn("Mo-Su 10:00-18:00", null).state, "unknown");
});

test("sunset is on the early side in winter", () => {
  assert.equal(openFor("sunrise-sunset", WINTER, 1000, 1030), "closed_at_time");
  assert.equal(openFor("sunrise-sunset", WED, 1000, 1030), "open");
  assert.deepEqual(spans("sunrise-(sunset-00:30)", WED), [[345, 1245]]);
});

test("the whole visit has to fit", () => {
  assert.equal(openFor("Tu-Su 10:00-18:00", WED, 1050, 1140), "closed_at_time");
  assert.equal(openFor("Tu-Su 10:00-18:00", WED, 990, 1080), "open");
  assert.equal(openFor("Tu-Fr 09:00-12:00,14:00-18:00", WED, 700, 760), "closed_at_time");
  assert.equal(openFor("Tu-Su 10:00-18:00", MON, 700, 760), "closed_day");
  assert.equal(nextOpen("Tu-Su 10:00-18:00", MON), "2027-06-15");
});

// The line under "Day done" (owner, 2026-12-24; ROADMAP G4, switch 'day-home'): "Home about
// 17:40", or "Closed on Monday: Prado". Silent without a stay, closed or not, and never "closed"
// without a source and a recent month for the hours, nor of a season.
// Run: node --test tests/dayHome.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withFlags } from "../src/lib/flags.js";
import { fmtClockLoose, clockToMin } from "../src/planner/daySchedule.js";
import { dayLegs, returnLegFor, stayAnchorFor, stayLegFor, clockDay } from "../src/planner/dayClock.js";
import { closedStops, dayEndNote, homeAboutMin } from "../src/planner/dayHome.js";
import { shutThatWeekday } from "../src/lib/openHours.js";
import { rule } from "../src/lib/price/config.js";

const PARIS = { city: "Paris", lat: 48.8566, lon: 2.3522 };
const DOOR = { lat: 48.8566, lon: 2.3522 };
const FAR = { lat: 48.892, lon: 2.2389 }; // 9 km out
const LYON = { lat: 45.764, lon: 4.8357 };
const ITEMS = [
  { name: "Notre-Dame", lat: 48.853, lon: 2.3499 },
  { name: "Louvre", lat: 48.8606, lon: 2.3376 },
  { name: "Orangerie", lat: 48.8638, lon: 2.3227 },
];
const MONDAY = "2027-07-12";
const TUESDAY = "2027-07-13";
const SHUT = { name: "Prado", lat: 48.86, lon: 2.34, hours: "Tu-Su 10:00-18:00", hoursSource: "openstreetmap.org", hoursMonth: "2027-05" };

// What DayPlannerTab.jsx does with its own state.
function note(stay, { items = ITEMS, date = TUESDAY, party = {} } = {}) {
  const anchor = stayAnchorFor(stay, PARIS);
  const legs = dayLegs(items, null, party);
  const stayLeg = stayLegFor({ stay: anchor, first: items[0], party });
  const schedule = clockDay({ items, legMin: (i) => legs[i]?.min ?? null, dwellMin: () => 60, stayLegMin: stayLeg?.min || 0, returnLegMin: returnLegFor({ stay: anchor, last: items.at(-1), stayLeg, party })?.min || 0 });
  return { schedule, stayLeg, out: dayEndNote({ items, date, schedule, stay: anchor, stayLeg, party }) };
}
const on = (E8, fn) => withFlags({ "day-home": "new", E8 }, fn);

test("switch old: no line, whatever the day holds", () => {
  for (const E8 of ["old", "new"]) {
    withFlags({ "day-home": "old", E8 }, () => {
      assert.equal(note(DOOR).out, null);
      assert.equal(note(DOOR, { items: [SHUT], date: MONDAY }).out, null);
    });
  }
});

for (const E8 of ["old", "new"]) {
  test(`E8 ${E8}: home is the end of the day plus the way back, to ten minutes`, () => {
    on(E8, () => {
      const items = ITEMS.slice(0, 2);
      const { schedule, out } = note(DOOR, { items });
      // The Louvre is 1.2 km off as the crow flies, 1.6 km of street: 21 minutes at a stroll.
      const back = returnLegFor({ stay: DOOR, last: items[1], measured: true }).min;
      assert.ok(back >= 18 && back <= 24, `${back} min`);
      assert.equal(out.homeMin % 10, 0);
      assert.ok(Math.abs(out.homeMin - (schedule.endMin + back)) <= 5);
      if (E8 === "new") assert.ok(Math.abs(out.homeMin - schedule.homeMin) <= 5, "the same as the clock's own homeMin");
    });
  });

  test(`E8 ${E8}: a stay out of walking range rides back, never a walk of two hours`, () => {
    on(E8, () => {
      const { schedule, stayLeg, out } = note(FAR);
      assert.equal(stayLeg.mode, "car");
      const back = out.homeMin - schedule.endMin;
      assert.ok(back >= 15 && back <= 35, `by car: ${back} min`);
      // The first stop near the door and the last one far off: a bus, not nine km on foot.
      const bus = homeAboutMin({ endMin: 1000, stay: DOOR, last: FAR, stayLeg: { mode: undefined, min: 5 } }) - 1000;
      assert.ok(bus >= 30 && bus <= 55, `by bus: ${bus} min`);
    });
  });

  test(`E8 ${E8}: no stay, a stay in another town or a last stop without a place says nothing`, () => {
    on(E8, () => {
      assert.equal(note(null).out, null);
      assert.equal(note(LYON).out, null);
      assert.equal(note(DOOR, { items: [...ITEMS, { name: "Somewhere" }] }).out, null);
      assert.equal(dayEndNote({ items: ITEMS, schedule: null, stay: DOOR }), null);
      assert.equal(dayEndNote({ items: [], schedule: { endMin: 900 }, stay: DOOR }), null);
    });
  });
}

test("home is never before the end the row prints, at any minute of the day", () => {
  const last = { lat: DOOR.lat + 0.0005, lon: DOOR.lon }; // a minute from the door
  for (let endMin = 600; endMin < 1500; endMin += 1) {
    const home = homeAboutMin({ endMin, stay: DOOR, last });
    const printed = Math.round(endMin / 15) * 15;
    assert.ok(home >= printed, `${endMin}: home ${home}, day done ${printed}`);
    assert.ok(home - endMin <= 20, `${endMin}: ${home}`);
    if (endMin < 1430) assert.equal(clockToMin(fmtClockLoose(endMin)), printed, "the rule reads the clock the row prints");
  }
});

test("a small child walks home slower", () => {
  const at = (party) => homeAboutMin({ endMin: 1000, stay: DOOR, last: { lat: 48.866, lon: 2.3522 }, party });
  assert.ok(at({ smallChild: true }) >= at({}));
});

test("closed: a stop shut that day goes before the way home, and says nothing without a stay", () => {
  on("old", () => {
    const items = [ITEMS[0], SHUT, ITEMS[2]];
    assert.deepEqual(note(DOOR, { items, date: MONDAY }).out, { closed: ["Prado"] });
    assert.equal(note(null, { items, date: MONDAY }).out, null);
    assert.equal(note(LYON, { items, date: MONDAY }).out, null, "a stay in another town");
    assert.ok(note(DOOR, { items, date: TUESDAY }).out.homeMin, "open on Tuesday: the way home again");
  });
});

test("closed is never said without a source and a month, nor of hours nobody can read", () => {
  const says = (over, date = MONDAY) => closedStops([{ ...SHUT, ...over }], date);
  assert.deepEqual(says({}), ["Prado"]);
  assert.deepEqual(says({ hoursMonth: "2027-05-14" }), ["Prado"]);
  for (const hoursSource of [undefined, null, "", "  "]) assert.deepEqual(says({ hoursSource }), []);
  for (const hoursMonth of [undefined, null, "", "2027", "2027-13", "May"]) assert.deepEqual(says({ hoursMonth }), []);
  for (const hours of [undefined, "", "by appointment", "Tu-Su 10:00-18:00 || \"ask\""]) assert.deepEqual(says({ hours }), []);
  assert.deepEqual(says({}, null), [], "a day without a date has no weekday");
  assert.deepEqual(says({}, TUESDAY), []);
  assert.deepEqual(closedStops(ITEMS, MONDAY), [], "today's catalogue: no hours, so silence");
  assert.deepEqual(closedStops([SHUT, ITEMS[0], { ...SHUT, name: "Thyssen" }], MONDAY), ["Prado", "Thyssen"]);
});

test("old hours, and hours from a month still to come, say nothing", () => {
  const says = (hoursMonth, date = MONDAY, today = null) => closedStops([{ ...SHUT, hoursMonth }], date, today).length > 0;
  assert.equal(rule("hours.max_age_months"), 12);
  assert.ok(says("2026-07") && says("2027-07"));
  for (const month of ["2026-06", "1999-05", "2027-08", "2099-01"]) assert.ok(!says(month), month);
  // Read "next month" by today's clock: a mistake in the data, whatever the date of the trip.
  assert.ok(says("2027-03", MONDAY, "2027-03-02"));
  assert.ok(!says("2027-04", MONDAY, "2027-03-02"));
  assert.ok(says("2027-06", MONDAY, "2027-08-01"), "a day that is over is read by its own date");
});

test("shut for the season, for a holiday or for years is not \"closed on Monday\"", () => {
  const shut = (hours, date) => closedStops([{ ...SHUT, hours, hoursMonth: date.slice(0, 7) }], date).length > 0;
  const WINTER_MON = "2027-01-11";
  assert.ok(shut("Apr-Oct Tu-Su 10:00-18:00", MONDAY), "in season it is the weekday");
  assert.ok(!shut("Apr-Oct Tu-Su 10:00-18:00", WINTER_MON), "out of season it is the season");
  assert.ok(!shut("Apr-Oct 10:00-18:00", WINTER_MON));
  assert.ok(!shut("Mo-Su 10:00-18:00; Nov-Mar off", WINTER_MON));
  // The last and the first Mondays around a season: not sure, so silent.
  assert.ok(!shut("Apr-Oct Tu-Su 10:00-18:00", "2027-03-29"));
  assert.ok(!shut("Apr-Oct Mo-Su 10:00-18:00", "2027-03-31"));
  assert.ok(!shut("Mo-Su 10:00-18:00; Jul 12 off", MONDAY), "one day off");
  assert.ok(!shut("Mo-Su 10:00-18:00; Jul 5-Jul 25 off", MONDAY), "works in July");
  assert.ok(!shut("Mo-Su 10:00-18:00; 2027 Feb 01-2028 Dec 01 off", MONDAY), "under repair");
  assert.ok(shut("Nov-Mar Sa-Su 11:00-16:00; Apr-Oct Tu-Su 10:00-18:00", WINTER_MON), "weekends only in winter: shut on Mondays too");
  assert.equal(shutThatWeekday("Tu-Su 10:00-18:00", null), false);
  assert.equal(shutThatWeekday("", MONDAY), false);
});

test("the two lines in six languages hold their figure", async () => {
  for (const l of ["en", "nl", "de", "fr", "es", "it"]) {
    const cat = (await import(`../src/i18n/${l}.js`))[l];
    assert.match(cat["dayws.homeAbout"], /\{time\}/, l);
    assert.match(cat["dayws.closedOn"], /\{day\}.*\{places\}/, l);
    assert.ok(cat["dayws.homeAbout"].length <= 40, l);
  }
});

test("the screen draws the line only from dayEndNote, in the slot under Day done", () => {
  const read = (f) => readFileSync(new URL(`../src/planner/${f}`, import.meta.url), "utf8");
  assert.match(read("DayPlannerTab.jsx"), /const endNote = dayEndNote\(/);
  const end = read("DayPlanPanel.jsx").split("t('dayws.dayDone')")[1].split("</li>")[0];
  assert.match(end, /endNote &&/);
});

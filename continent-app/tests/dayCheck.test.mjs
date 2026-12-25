// E8 (I-3, V-10, I-9, I-12): can this day really be walked and visited. One test per
// reason code of the contract, and the rule that unknown is never open.
// Run: node --test tests/dayCheck.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dayCheck, notAPlace, hasDoor, stopKey } from "../src/lib/dayCheck.js";

const WED = "2027-07-07"; const MON = "2027-06-14"; const JAN = "2027-01-21";
const at = (i) => ({ lat: 50.85 + i * 0.005, lon: 4.35 });
const stop = (i, extra = {}) => ({ name: `Museum ${i}`, kind: "Museum", dwellMin: 60, hours: "Mo-Su 09:00-18:00", ...at(i), ...extra });
const codes = (r) => r.issues.map((x) => x.code);
const issue = (r, code) => r.issues.find((x) => x.code === code);

test("a good day is ok, timed here when no times are given", () => {
  const r = dayCheck({ date: WED, stay: at(0), stops: [stop(1), stop(2), stop(3)] });
  assert.deepEqual(codes(r), []);
  assert.equal(r.verdict, "ok");
  assert.equal(r.estimated, true);
  assert.ok(r.homeMin > r.endMin);
  assert.deepEqual(r.stops.map((s) => s.open), ["open", "open", "open"]);
});

test("no hours: never open, at best unsure", () => {
  const r = dayCheck({ date: WED, stops: [stop(1, { hours: undefined }), stop(2)] });
  assert.equal(r.verdict, "unsure");
  assert.equal(r.stops[0].open, "unknown");
  assert.deepEqual(issue(r, "hours_unknown").data, { why: "none" });
  assert.equal(issue(dayCheck({ date: WED, stops: [stop(1, { hours: "by appointment" })] }), "hours_unknown").data.why, "unreadable");
  assert.equal(issue(dayCheck({ stops: [stop(1)] }), "hours_unknown").data.why, "no_date");
  assert.equal(dayCheck({ date: WED, stops: [{ name: "Trevi Fountain", kind: "Fountain", ...at(1) }] }).stops[0].open, "always");
});

test("closed that day, with the next open day; closed at that hour", () => {
  const r = dayCheck({ date: MON, stops: [stop(1, { hours: "Tu-Su 10:00-18:00" })] });
  assert.equal(r.verdict, "fail");
  assert.deepEqual(issue(r, "closed_day").data, { day: "Mo", nextOpen: "2027-06-15" });
  const early = dayCheck({ date: WED, stops: [stop(1, { hours: "Tu-Su 10:00-18:00" })] });
  assert.deepEqual(issue(early, "closed_at_time").data, { open: [[600, 1080]], needMin: 60 });
});

test("too little time between two stops, a walk that is too long, no way at all", () => {
  const near = dayCheck({ date: WED, stops: [stop(1, { arrive: "10:00" }), stop(5, { arrive: "11:05" })] });
  assert.equal(issue(near, "leg_too_short").leg, 0);
  assert.equal(issue(near, "leg_too_short").data.haveMin, 5);
  const long = dayCheck({ date: WED, stops: [stop(1), stop(2)], legs: [{ min: 60, km: 4.2, mode: "walk", status: "long" }] });
  assert.deepEqual(issue(long, "leg_too_far").data, { km: 4.2, maxKm: 3 });
  const river = dayCheck({ date: WED, stops: [stop(1), stop(2)], legs: [{ min: 20, km: 1, mode: "walk", status: "unrouted" }] });
  assert.equal(issue(river, "leg_unreachable").data.status, "unrouted");
  const bus = dayCheck({ date: WED, stops: [stop(1), stop(2)], legs: [{ min: 20, km: 5, mode: "ride", status: "far" }] });
  assert.deepEqual(codes(bus), []);
});

test("a small child walks slower and less, and the day ends sooner", () => {
  const day = { date: WED, stops: [stop(1), stop(2)], legs: [{ min: 34, km: 2.5, mode: "walk", status: "ok" }] };
  assert.deepEqual(codes(dayCheck(day)), []);
  assert.equal(issue(dayCheck(day, { party: { size: 3, kidAges: [4] } }), "leg_too_far").data.maxKm, 2);
  assert.deepEqual(codes(dayCheck(day, { party: { size: 3, kidAges: [9] } })), []);
});

test("nine museums are too full, and it says how many to take off", () => {
  const stops = Array.from({ length: 9 }, (_, i) => stop(i, { dwellMin: 90, hours: undefined }));
  const r = dayCheck({ date: WED, stay: at(0), stops });
  const late = issue(r, "ends_late");
  assert.ok(r.homeMin > 1440, "an end past midnight is not wrapped");
  assert.equal(late.data.overMin, r.homeMin - 1200);
  const less = dayCheck({ date: WED, stay: at(0), stops: stops.slice(0, 9 - late.data.dropLast) });
  assert.equal(codes(less).includes("ends_late"), false);
});

test("twice the same sight, on this day or on another", () => {
  const a = stop(1, { id: "wd:Q10285" });
  assert.deepEqual(issue(dayCheck({ date: WED, stops: [a, stop(2), { ...a }] }), "repeat_same_day").data, { first: 0 });
  assert.deepEqual(issue(dayCheck({ date: WED, stops: [stop(2), a] }, { otherDays: [[], [], ["wd:Q10285"]] }), "repeat_other_day").data, { day: 2 });
  assert.equal(stopKey(stop(1)), stopKey({ ...stop(1), name: "MUSEUM  1" }));
});

test("an empty answer, a stop nobody can find, times that run backward, no lunch", () => {
  assert.deepEqual(codes(dayCheck({ date: WED, stops: [] })), ["empty_day"]);
  assert.equal(dayCheck(null).verdict, "fail");
  assert.ok(codes(dayCheck({ date: WED, stops: [stop(1, { lat: undefined })] })).includes("no_position"));
  assert.ok(codes(dayCheck({ date: WED, stops: [stop(1, { arrive: "11:00" }), stop(2, { arrive: "10:00" })] })).includes("out_of_order"));
  const packed = [stop(1, { arrive: "10:00", dwellMin: 150 }), stop(2, { arrive: "12:40", dwellMin: 150 })];
  assert.ok(codes(dayCheck({ date: WED, stops: packed })).includes("lunch_late"));
});

test("what is not a place to visit", () => {
  const why = (name, extra = {}, o = {}) => notAPlace({ name, kind: "Square", ...extra }, o);
  assert.equal(why("Marseille Provence Airport"), "transport");
  assert.equal(why("Nottingham Midland Station"), "transport");
  assert.equal(why("Antwerpen-Centraal Station", { heritage: true }), null);
  assert.equal(why("Paris", {}, { town: "Paris" }), "town");
  assert.equal(why("Järvsö socken"), "area");
  assert.equal(why("Second Siege of Missolonghi"), "event");
  assert.equal(why("Battle of Britain Memorial"), null);
  assert.equal(why("immeuble, 10, rue Dominique-Grenet", { heritage: true }), "private");
  assert.equal(why("Hereford Cathedral School", { heritage: true }), "service");
  assert.equal(why("Trinity College"), null);
  assert.equal(why("Old palace", { desc: "The palace was a royal residence, demolished in 1883." }), "gone");
  assert.equal(why("Piste de Bellevue", { kind: "Skiing" }, { month: 7 }), "season");
  assert.equal(why("Piste de Bellevue", { kind: "Skiing" }, { month: 1 }), null);
  assert.equal(hasDoor({ kind: "Square", name: "Louvre Museum" }), true);
  assert.equal(hasDoor({ kind: "Square", name: "Piazza Navona" }), false);
  assert.ok(codes(dayCheck({ date: JAN, stops: [stop(1, { name: "Rome" })] }, { town: "Rome" })).includes("not_a_place"));
});

test("odd input never throws, and never turns into a pass", () => {
  const bare = Object.create(null); // no toString: String() throws on it
  const odd = [undefined, null, 0, 5, -1, NaN, Infinity, 7n, true, "", "x", "10:00", [], [null], [[1]], {}, { min: 5 }, bare, () => 1, Symbol("s"), new Date(0)];
  const answers = (r, what) => {
    assert.ok(["ok", "unsure", "fail"].includes(r.verdict), what);
    assert.ok(Number.isFinite(r.endMin) && Number.isFinite(r.homeMin), what);
    assert.equal(r.issues.length, r.counts.fail + r.counts.warn + r.counts.unknown, what);
  };
  const good = () => ({ date: WED, startMin: 570, stay: at(0), stops: [stop(1), stop(2)], legs: [{ min: 12, km: 0.9, mode: "walk", status: "ok" }] });
  for (const v of odd) {
    const name = typeof v === "symbol" || v === bare ? "odd" : `${typeof v} ${typeof v === "bigint" ? "7n" : JSON.stringify(v)}`;
    answers(dayCheck(v), name);
    answers(dayCheck(good(), v), `options ${name}`);
    for (const k of ["date", "startMin", "stops", "legs", "stay", "stayLeg", "returnLeg"]) answers(dayCheck({ ...good(), [k]: v }), `day.${k} ${name}`);
    for (const k of ["id", "name", "lat", "lon", "kind", "dwellMin", "arriveMin", "arrive", "departMin", "hours", "heritage", "desc"]) {
      answers(dayCheck({ ...good(), stops: [stop(1, { [k]: v }), stop(2, { [k]: v })] }, { town: "Rome" }), `stop.${k} ${name}`);
    }
    for (const k of ["min", "km", "mode", "status"]) answers(dayCheck({ ...good(), legs: [{ min: 12, km: 1, mode: "walk", status: "ok", [k]: v }] }), `leg.${k} ${name}`);
    for (const k of ["party", "endBy", "town", "otherDays", "maxLegKm"]) answers(dayCheck(good(), { [k]: v }), `options.${k} ${name}`);
    for (const k of ["size", "kidAges", "stepFree"]) answers(dayCheck(good(), { party: { [k]: v } }), `party.${k} ${name}`);
    answers(dayCheck(good(), { otherDays: [v, [v]], party: { kidAges: [v] } }), `in a list ${name}`);
    answers(dayCheck({ ...good(), stops: [v, stop(2)] }), `a stop that is ${name}`);
  }
  // What it cannot read it does not call open, and a lone age is still a child.
  assert.equal(dayCheck({ ...good(), stops: [stop(1, { hours: {} })] }).stops[0].open, "unknown");
  assert.equal(issue(dayCheck({ ...good(), stops: [stop(1, { hours: {} })] }), "hours_unknown").data.why, "unreadable");
  const long = { date: WED, stops: [stop(1), stop(2)], legs: [{ min: 34, km: 2.5, mode: "walk", status: "ok" }] };
  assert.equal(issue(dayCheck(long, { party: { kidAges: 4 } }), "leg_too_far").data.maxKm, 2);
});

test("it is pure: no React, no network, no JSON, so an Edge Function can run it", () => {
  for (const f of ["../src/lib/dayCheck.js", "../src/lib/openHours.js", "../src/planner/daySchedule.js"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    const from = [...src.matchAll(/^import .*from '([^']+)'/gm)].map((m) => m[1]);
    assert.ok(from.every((x) => ["./openHours.js", "../planner/daySchedule.js"].includes(x)), `${f} imports ${from}`);
    assert.doesNotMatch(src, /\bfetch\(|localStorage|sessionStorage|Date\.now\(\)[^,]*;/);
  }
});

// D10 (2026-12-25): a source that keeps answering without Google's data is refusing us.
// Run: node --test tests/pageHealth.test.mjs (continent-app/)
import test, { after, before, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { searchDay } from "../workers/shared/flightSearch.mjs";
import { nextPause, pauseAfter } from "../workers/flight-sweep/src/plan.mjs";
import {
  RULE, addHour, cleanCounts, cleanPause, count, isDead, isQuiet, lowAlarm, noCounts, refusing, refusingRuns, seen, seenRun, sourceReport, unasked,
} from "../workers/shared/pageHealth.mjs";

// fli refuses a past travel date, so the clock stands before the oldest saved page (flightSearch.test.mjs).
before(() => mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-11T12:00:00Z") }));
after(() => mock.timers.reset());
const HOUR = 3600000;
const DAY = 24 * HOUR;
const NOW = Date.parse("2026-12-25T12:30:00Z");
const saved = (f) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8");
const serve = (body, status = 200) => async () => Object.defineProperty(new Response(body, { status }), "url", { value: "https://www.google.com/travel/flights" });
/** A saved page with its data changed by `fn`. */
const alter = (body, fn) => {
  const at = /AF_initDataCallback\(\{key:\s*'ds:1'[\s\S]*?data:/.exec(body);
  const from = at.index + at[0].length;
  const to = body.indexOf(", sideChannel:", from);
  const data = JSON.parse(body.slice(from, to));
  fn(data);
  return body.slice(0, from) + JSON.stringify(data) + body.slice(to);
};
const run = (marks, s = null) => [...marks].reduce((x, m) => seen(x, m === "1"), s);

test("every page we saved is normal, with flights, without, not finished and not read", async () => {
  for (const [f, from, to, date] of [
    ["gflights-BRU-BCN-2026-11-18.txt", "BRU", "BCN", "2026-11-18"],
    ["gflights-none-CRA-CRL-2027-07-11.txt", "CRA", "CRL", "2027-07-11"],
    ["gflights-unread-MAD-AOI-2027-06-18.txt", "MAD", "AOI", "2027-06-18"],
    ["gflights-failed-BRU-NCL-2027-04-17.txt", "BRU", "NCL", "2027-04-17"],
  ]) {
    const r = await searchDay({ from, to, date, whole: true, fetchImpl: serve(saved(f)) });
    assert.equal(r.normal, true, f);
    assert.equal("page" in r, false, "the page itself stays inside");
  }
});

test("a page without the session id or without the data is not normal, and never a 'no direct flight'", async () => {
  const q = { from: "BRU", to: "NCL", date: "2027-04-17" };
  const bare = alter(saved("gflights-failed-BRU-NCL-2027-04-17.txt"), (d) => { d[0][4] = null; });
  for (const body of [bare, "<html>no data</html>", ""]) {
    for (const directOnly of [false, true]) {
      const r = await searchDay({ ...q, directOnly, fetchImpl: serve(body) });
      assert.deepEqual([r.ok, r.blocked, r.normal], [false, false, false]);
    }
  }
});

test("Google's own proof of an empty day counts only on a page with a session id", async () => {
  const q = { from: "CRA", to: "CRL", date: "2027-07-11", whole: true };
  const page = saved("gflights-none-CRA-CRL-2027-07-11.txt");
  const whole = await searchDay({ ...q, fetchImpl: serve(page) });
  assert.ok(whole.ok && whole.none);
  const bare = await searchDay({ ...q, fetchImpl: serve(alter(page, (d) => { d[0][4] = null; })) });
  assert.deepEqual([bare.ok, bare.blocked, bare.normal, bare.reason], [false, false, false, "empty-unproven"]);
});

test("a page that gives a price counts as normal whatever is missing, so a source that works is never stopped", async () => {
  const body = alter(saved("gflights-BRU-BCN-2026-11-18.txt"), (d) => { d[0][4] = null; });
  const r = await searchDay({ from: "BRU", to: "BCN", date: "2026-11-18", fetchImpl: serve(body) });
  assert.deepEqual([r.ok, r.normal], [true, true]);
});

test("a refusal is not normal; no answer at all, or a question never asked, says nothing", async () => {
  const q = { from: "BRU", to: "NCL", date: "2027-04-17" };
  assert.equal((await searchDay({ ...q, fetchImpl: serve("", 429) })).normal, false);
  assert.equal((await searchDay({ ...q, fetchImpl: async () => { throw new Error("offline"); } })).normal, undefined);
  assert.equal((await searchDay({ ...q, date: "soon" })).normal, undefined);
  assert.deepEqual(seen({ run: 3, last: "000" }, undefined), { run: 3, last: "000" });
});

test("20 in a row is a refusal, 19 is not, and one normal page starts the count again", () => {
  assert.equal(refusing(null), null);
  assert.equal(refusing(run("0".repeat(RULE.run - 1))), null);
  assert.equal(refusing(run("0".repeat(RULE.run))), "no-normal-pages");
  assert.equal(refusing(run(`${"0".repeat(19)}1${"0".repeat(19)}`)), null);
});

test("under a fifth normal over the last 60 is a refusal, a fifth is not, and not before 60 are in", () => {
  const mix = (good) => Array.from({ length: 60 }, (_, i) => (i % Math.floor(60 / good) === 0 && i / Math.floor(60 / good) < good ? "1" : "0")).join("");
  const [enough, few] = [mix(12), mix(12).replace("1", "0")];
  assert.equal(enough.replaceAll("0", "").length, 12);
  assert.equal(refusing(run(enough)), null);
  assert.equal(refusing(run(few)), "few-normal-pages");
  assert.equal(refusing(run(few.slice(0, 59))), null);
  assert.equal(run("1".repeat(200)).last.length, RULE.last);
  assert.ok(isQuiet("no-normal-pages") && isQuiet("few-normal-pages") && !isQuiet("http429") && !isQuiet(null));
});

test("a quiet refusal pauses an hour, then a day and more; a refusal that is said keeps its own steps", () => {
  let p = nextPause(NOW, 0, 0, true);
  const steps = [p.until - NOW];
  for (let i = 0, at = NOW; i < 5; i += 1) {
    at = p.until + HOUR;
    p = nextPause(at, p.until, p.level, true);
    steps.push(p.until - at);
  }
  assert.deepEqual(steps.map((ms) => ms / HOUR), [1, 24, 48, 96, 168, 168]);
  assert.equal(nextPause(NOW, NOW - 2 * DAY, 3, true).until - NOW, HOUR, "a day of rest and it starts again");
  assert.equal(nextPause(NOW, NOW - HOUR, 0).until - NOW, 2 * HOUR);
});

test("steps of an hour that doubled do not count as steps of days; once quiet it stays quiet for a day", () => {
  const at = (why, last) => { const p = pauseAfter(why, NOW, last); return [(p.until - NOW) / HOUR, p.level, p.reason]; };
  assert.deepEqual(at("no-normal-pages", null), [1, 0, "no-normal-pages"]);
  assert.deepEqual(at("no-normal-pages", { until: NOW - 15 * HOUR, level: 3, reason: "http429" }), [24, 1, "no-normal-pages"]);
  assert.deepEqual(at("no-normal-pages", { until: NOW - 2 * DAY, level: 3, reason: "http429" }), [1, 0, "no-normal-pages"]);
  assert.deepEqual(at("http429", { until: NOW - 3 * HOUR, level: 1, reason: "few-normal-pages" }), [48, 2, "few-normal-pages"]);
  assert.deepEqual(at("http429", { until: NOW - 2 * DAY, level: 1, reason: "few-normal-pages" }), [1, 0, "http429"]);
  assert.deepEqual(at("http429", { until: NOW - HOUR, level: 1, reason: "http429" }), [4, 2, "http429"]);
});

test("a stop the box sends is believed only when it can be one", () => {
  const p = { since: NOW, until: NOW + 7 * DAY, reason: "no-normal-pages" };
  assert.deepEqual(cleanPause({ ...p, by: "x" }, NOW), p);
  for (const bad of [null, {}, { ...p, until: 1e300 }, { ...p, since: -9e15 }, { ...p, since: 0.5 }, { ...p, until: NOW + 9 * DAY },
    { ...p, since: NOW + 2 * DAY }, { ...p, until: NOW - 1 }, { ...p, reason: 5 }]) assert.equal(cleanPause(bad, NOW), null);
});

test("an answer is counted once, and a page that is not normal is refused and not failed", () => {
  const c = noCounts();
  count(c, { ok: true, flights: [{}], normal: true });
  count(c, { ok: true, flights: [], normal: true });
  count(c, { ok: false, blocked: false, normal: true });
  count(c, { ok: false, blocked: false }); // a timeout
  count(c, { ok: false, blocked: false, normal: false });
  count(c, { ok: false, blocked: true, normal: false });
  assert.deepEqual(c, { asked: 6, ok: 1, empty: 1, failed: 2, refused: 2, normal: 3 });
  assert.deepEqual(cleanCounts(c), c);
  for (const bad of [null, {}, { ...c, ok: -1 }, { ...c, ok: "1" }, { ...c, asked: 5000 }]) assert.equal(cleanCounts(bad), null);
});

/** An hour whose bad answers were refusals, or `failed`: answers that never came. */
const hour = (asked, normal, bad = "refused") => ({ ...noCounts(), asked, ok: normal, normal, [bad]: asked - normal });
const hoursOf = (list, bad) => list.reduce((h, [ago, asked, normal]) => addHour(h, hour(asked, normal, bad), NOW - ago * HOUR), {});

test("the hours add up, keep two days, and an hour without a question leaves no line", () => {
  let h = addHour({}, hour(10, 9), NOW);
  h = addHour(h, hour(10, 1), NOW + 60000);
  assert.deepEqual(h, { "2026-12-25T12": [20, 10, 0, 0, 10, 10] });
  assert.equal(addHour(h, noCounts(), NOW), h);
  assert.deepEqual(Object.keys(addHour(h, hour(1, 1), NOW + 49 * HOUR)), ["2026-12-27T13"]);
});

test("the alarm: three hours under a fifth, not two, and not when one of the three was good", () => {
  const alarm = (list) => sourceReport("worker", { hours: hoursOf(list) }, NOW).alarm;
  assert.deepEqual(alarm([[2, 100, 95], [1, 100, 5], [0, 100, 5]]), []);
  assert.deepEqual(alarm([[1, 100, 5], [0, 100, 5]]), []);
  assert.deepEqual(alarm([[2, 100, 19], [1, 100, 5], [0, 100, 0]]), ["worker got a normal page on 24 of its last 300 searches, over 3 hours"]);
  assert.deepEqual(alarm([[2, 100, 20], [1, 100, 5], [0, 100, 0]]), []);
  assert.deepEqual(sourceReport("worker", { hours: hoursOf([[2, 100, 0], [1, 100, 0], [0, 100, 0]]), off: true }, NOW).alarm, [], "switched off on purpose");
});

test("the alarm: a long stop, a source that fell silent, and nothing for one hour's pause", () => {
  const good = hoursOf([[1, 100, 95]]);
  const paused = (ms, reason) => sourceReport("box", { hours: good, pause: { since: NOW - HOUR, until: NOW - HOUR + ms, reason } }, NOW);
  assert.deepEqual(paused(2 * HOUR, "http429").alarm, []);
  assert.deepEqual(paused(DAY, "no-normal-pages").alarm, ["box is refused by Google (no-normal-pages) and stopped until 2026-12-26 11:30 UTC"]);
  assert.equal(paused(HOUR / 2, "x").paused, null, "over");
  assert.deepEqual(sourceReport("worker", { hours: hoursOf([[30, 100, 95]]) }, NOW).alarm, ["worker has asked nothing since 2026-12-24 06:00 UTC"]);
  const none = sourceReport("box", {}, NOW);
  assert.deepEqual([none.alarm, none.share, none.day.asked], [[], null, 0]);
});

test("the alarm: three hours with one timeout each say nothing, 20 searches do", () => {
  const alarm = (list) => sourceReport("worker", { hours: hoursOf(list, "failed") }, NOW).alarm.length;
  assert.equal(alarm([[2, 1, 0], [1, 1, 0], [0, 1, 0]]), 0);
  assert.equal(alarm([[2, 7, 0], [1, 7, 0], [0, 5, 0]]), 0);
  assert.equal(alarm([[2, 7, 0], [1, 7, 0], [0, 6, 0]]), 1);
});

test("the alarm: one 429 an hour is red after three hours, for it ends the hour's searches", () => {
  const alarm = (list) => sourceReport("worker", { hours: hoursOf(list) }, NOW).alarm;
  assert.deepEqual(alarm([[1, 1, 0], [0, 1, 0]]), []);
  assert.deepEqual(alarm([[4, 1, 0], [2, 1, 0], [0, 1, 0]]), ["worker got a normal page on 0 of its last 3 searches, over 3 hours"]);
});

test("the report gives every hour of the last day by name", () => {
  const r = sourceReport("worker", { hours: hoursOf([[30, 9, 9], [1, 100, 95], [0, 20, 0]]) }, NOW);
  assert.deepEqual(r.hours, {
    "2026-12-25T11": { asked: 100, ok: 95, empty: 0, failed: 0, refused: 5, normal: 95 },
    "2026-12-25T12": { asked: 20, ok: 0, empty: 0, failed: 0, refused: 20, normal: 0 },
  });
  assert.equal(r.day.asked, 120);
});

test("the alarm: a stop is no silence, and a source switched off for good is silent for one day", () => {
  const hours = hoursOf([[40, 100, 95]]);
  const alarm = (s) => sourceReport("box", { hours, ...s }, NOW).alarm.length;
  assert.equal(alarm({}), 1);
  assert.equal(alarm({ pause: { since: NOW - 40 * HOUR, until: NOW - HOUR, reason: "http429" } }), 0, "it stopped an hour ago");
  const old = { "2026-12-20T10": [100, 95, 0, 0, 5, 95] };
  assert.equal(sourceReport("worker", { hours: old }, NOW).alarm.length, 1, "the Worker's silence is said for as long as it lasts");
  assert.equal(sourceReport("box", { hours: old, mayEnd: true }, NOW).alarm.length, 0);
  assert.equal(alarm({ mayEnd: true }), 1);
});

test("a run is dead after 5 pages without data and none with, and what it left out still counts as odd", () => {
  const c = (normal, refused, failed = 0) => ({ ...noCounts(), asked: normal + refused + failed, normal, refused, failed });
  assert.deepEqual([c(0, 5), c(0, 4), c(1, 5), c(0, 4, 9)].map(isDead), [true, false, false, false]);
  assert.equal(refusing(unasked(run("00000"), 15)), "no-normal-pages");
  assert.equal(refusing(unasked(run("00000"), 14)), null);
  assert.equal(unasked(null, 0), null);
});

test("what a dead run left out counts in the last 60 too: the stop comes at the same page as if it was asked", () => {
  const goodInFour = "0001".repeat(15);
  const [asked, left] = [run("0".repeat(14)), unasked(run("00000"), 9)];
  assert.deepEqual(left, asked);
  const at = (s) => { for (let i = 0; i < goodInFour.length; i += 1) { s = seen(s, goodInFour[i] === "1"); if (refusing(s)) return [i, refusing(s)]; } return null; };
  assert.deepEqual(at(left), [45, "few-normal-pages"], "14 and 46 are the 60");
  assert.equal(unasked(run("1".repeat(60)), 30).last.length, RULE.last);
});

test("the last 15 runs are a refusal together under one normal page in five, a run of timeouts says nothing", () => {
  const runs = (list) => list.reduce((s, [normal, refused]) => seenRun(s, { normal, refused }), null);
  const dead = Array(14).fill([0, 5]);
  assert.equal(refusingRuns(runs(dead)), null, "14 runs are too few");
  assert.equal(refusingRuns(runs([...dead, [0, 5]])), "few-normal-pages");
  assert.equal(refusingRuns(runs([...dead, [18, 2]])), null, "18 of 90 is one in five");
  assert.equal(refusingRuns(runs([...dead, [17, 3]])), "few-normal-pages");
  assert.equal(runs([...dead, [0, 0]]).length, 14);
  assert.equal(runs(Array(40).fill([3, 0])).length, RULE.runs);
});

test("the warning before that stop is said for eight hours, so the monitor sees it", () => {
  const low = { at: NOW - 7 * HOUR, share: 0.23 };
  assert.deepEqual(lowAlarm("worker", low, NOW), ["worker came close to a stop: 23% normal pages over its last 15 runs at 2026-12-25 05:30 UTC, it stops under 20%"]);
  assert.deepEqual(lowAlarm("worker", low, NOW + HOUR), []);
  assert.deepEqual(lowAlarm("worker", null, NOW), []);
});

test("a page without data is described in a few words, a normal one and a timeout are not", async () => {
  const q = { from: "BRU", to: "BCN", date: "2026-11-18" };
  const odd = await searchDay({ ...q, fetchImpl: serve("<html><title> A  very odd page </title>") });
  assert.deepEqual([odd.normal, odd.odd], [false, { title: "A  very odd page", length: 39, data: false }]);
  const long = await searchDay({ ...q, fetchImpl: serve(`<title>${"x".repeat(200)}</title>`) });
  assert.equal(long.odd.title, "x".repeat(80));
  const bare = alter(saved("gflights-failed-BRU-NCL-2027-04-17.txt"), (d) => { d[0][4] = null; });
  assert.equal((await searchDay({ from: "BRU", to: "NCL", date: "2027-04-17", fetchImpl: serve(bare) })).odd.data, true, "Google's data, but no session id");
  assert.equal((await searchDay({ ...q, fetchImpl: serve(saved("gflights-BRU-BCN-2026-11-18.txt")) })).odd, undefined);
  assert.equal((await searchDay({ ...q, fetchImpl: async () => { throw new Error("timeout"); } })).odd, undefined);
});

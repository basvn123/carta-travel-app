// D10 (2026-12-26): half pace after a day with too many dead minutes, only with SWEEP_STOP "runs".
// Run: node --test tests/flightSweepBrake.test.mjs (continent-app/)
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { d1 } from "./helpers/d1.mjs";
import worker, { HEALTH_KEY, publish, sweepMinute } from "../workers/flight-sweep/src/index.mjs";
import { BRAKE, brake, brakeCount, brakeReport, deadShare, whole } from "../workers/flight-sweep/src/brake.mjs";
import { flattenRoutes, isoDay, jobsForMinute, oweLater, oweMinutes, owedJobs, putOff, settleOwed } from "../workers/flight-sweep/src/plan.mjs";

const HOUR = 3600000;
const DAY = 24 * HOUR;
const TEN = Math.floor(Date.now() / DAY) * DAY + DAY + 10 * HOUR;
/** The state after `runs` runs in the hour of `now`, `dead` of them dead. */
const day = (runs, dead, now = TEN, s = null) => {
  for (let i = 0; i < runs; i += 1) s = brakeCount(s, now, { asked: 9, dead: i < dead });
  return s;
};

test("half pace starts over 18% dead runs in a day, not at 18%, and not before 400 runs", () => {
  assert.equal(brake(day(500, 90), TEN).until, undefined);
  const s = brake(day(500, 91), TEN);
  assert.deepEqual([s.from, s.until], [TEN, TEN + DAY]);
  assert.equal(brake(day(399, 399), TEN).until, undefined);
  assert.equal(brake(day(400, 399), TEN).until, TEN + DAY);
});

test("three refusals in so many words within a day start it too, two do not, nor three over more than a day", () => {
  const said = (...at) => at.reduce((s, ms) => brake(brakeCount(s, ms, { asked: 1, said: true }), ms), null);
  assert.equal(said(TEN, TEN + HOUR).until, undefined);
  assert.equal(said(TEN, TEN + HOUR, TEN + 23 * HOUR).until, TEN + 47 * HOUR);
  assert.equal(said(TEN, TEN + HOUR, TEN + DAY).until, undefined);
});

test("it lasts 24 hours and goes back up only after a day under 14% with fewer than three refusals", () => {
  const from = brake(day(500, 150), TEN);
  const next = (runs, dead, refusals = 0) => {
    let s = day(runs, dead, TEN + 20 * HOUR, { ...from, hours: {} });
    for (let i = 0; i < refusals; i += 1) s = brakeCount(s, TEN + 20 * HOUR, { asked: 1, said: true });
    assert.equal(brake(s, TEN + DAY - 1).until, TEN + DAY, "not before the day is over");
    return brake(s, TEN + DAY).until;
  };
  assert.equal(next(500, 69), 0);
  assert.equal(next(500, 70), TEN + 2 * DAY, "14% is not under 14%");
  assert.equal(next(399, 0), TEN + 2 * DAY, "too few runs to say");
  assert.equal(next(500, 0, 2), 0);
  assert.equal(next(500, 0, 3), TEN + 2 * DAY);
});

test("a run counts from 5 pages on, and an hour of yesterday leaves the count", () => {
  assert.deepEqual(brakeCount(null, TEN, { asked: 4, dead: false }).hours, {});
  const s = brakeCount(day(420, 60), TEN + 23 * HOUR, { asked: 5, dead: true });
  assert.equal(deadShare(s), 61 / 421);
  assert.equal(deadShare(brakeCount(s, TEN + DAY)), null, "one run left");
});

test("the report: the share always, an alarm only at half pace", () => {
  assert.deepEqual(brakeReport(null, TEN), { deadRuns: null, half: null, halfBefore: [], alarm: [] });
  assert.deepEqual(brakeReport(day(500, 150), TEN), { deadRuns: 0.3, half: null, halfBefore: [], alarm: [] });
  const r = brakeReport(brake(day(500, 150), TEN), TEN);
  assert.deepEqual(r.half, { since: new Date(TEN).toISOString(), until: new Date(TEN + DAY).toISOString(), why: "dead" });
  assert.match(r.alarm.join(), /^worker runs at half pace since .* 10:00 UTC, until .* 10:00 UTC or later \(last 24 hours: 30% dead runs, 0 refusals\)$/);
  const late = brakeReport(brake(day(500, 150), TEN), TEN + 30 * HOUR);
  assert.match(late.alarm.join(), /half pace since .*too few runs to say, 0 refusals/, "in a stop it is still at half pace, and yesterday is gone");
});

test("half pace keeps its first moment when it goes on, and is remembered with its reason when it ends", () => {
  let s = brake(day(500, 150), TEN);
  s = brake(day(500, 150, TEN + 20 * HOUR, s), TEN + DAY);
  assert.deepEqual([s.from, s.until, s.past], [TEN, TEN + 2 * DAY, undefined]);
  s = brake({ ...s, hours: day(500, 0).hours }, TEN + 2 * DAY);
  assert.deepEqual([s.until, s.past], [0, [[TEN, TEN + 2 * DAY, "dead"]]]);
  const late = brake({ ...brake(day(500, 150), TEN), hours: day(500, 0).hours }, TEN + 31 * HOUR);
  assert.deepEqual(late.past, [[TEN, TEN + 31 * HOUR, "dead"]], "when it really ended, after a stop");
  assert.deepEqual(brakeReport(s, TEN + 2 * DAY).halfBefore, [{ since: new Date(TEN).toISOString(), until: new Date(TEN + 2 * DAY).toISOString(), why: "dead" }]);
  for (let i = 0; i < 50; i += 1) s = whole({ ...s, from: i, until: i + 1, why: "said" }, i + 1);
  assert.deepEqual([s.past.length, s.past.at(-1)], [40, [49, 50, "said"]]);
  assert.equal(whole(s, 99), s, "whole already");
});

const m0 = TEN / 60000;
const at = (k, tier = "far", o = "AAA", ms = TEN) => ({ o, d: "BBB", date: isoDay(ms + k * DAY), tier });

test("half pace takes every second turn of a route, there and back alike, in each day's own cycle, and never a find", () => {
  const turns = (k, tier, days) => Array.from({ length: 6 }, (_, i) => putOff(at(k, tier, "AAA", TEN + i * days * DAY), m0 + i * days * 1440));
  for (const [k, tier, days] of [[5, "near", 3], [9, "dense", 3], [14, "dense", 3], [15, "dense", 14], [14, "far", 14], [16, "far", 14], [104, "far", 14], [105, "far", 28], [170, "far", 28]]) {
    const t = turns(k, tier, days);
    assert.ok(t.every((x, i) => i === 0 || x !== t[i - 1]), `${tier} day ${k}: ${t}`);
  }
  assert.ok(turns(21, "find", 1).every(Boolean));
  const [there, back] = [at(20), { ...at(20), o: "BBB", d: "AAA" }];
  assert.equal(putOff(there, m0), putOff(back, m0));
  const shares = ["near", "far"].map((tier) => CODES.flatMap((o) => CODES.map((d) => putOff({ ...at(9, tier), o, d }, m0))).filter(Boolean).length / 1600);
  assert.ok(shares.every((x) => x > 0.45 && x < 0.55), `${shares}`);
});

test("a day at half pace is one span; what was asked then is not asked again, what was put off is, once", () => {
  let spans = [[m0 - 9, m0 - 9, 2]];
  for (let i = 0; i < 5; i += 1) spans = oweLater(spans, m0 + i);
  spans = oweLater(spans, m0 + 7);
  assert.deepEqual(spans, [[m0 - 9, m0 - 9, 2], [m0, m0 + 4, 0, 1], [m0 + 7, m0 + 7, 0, 1]]);
  assert.deepEqual(oweMinutes(spans, m0 + 8, m0 + 9), spans, "kept from minute to minute");
  const [x, y] = [at(40), at(40, "far", "AAB")]; // two routes, one of them put off in this turn
  const [off, on] = putOff(x, m0) ? [x, y] : [y, x];
  assert.deepEqual([putOff(off, m0), putOff(on, m0)], [true, false]);
  const turn = () => [on, off, on, { ...off, date: isoDay(TEN + 47 * DAY) }, at(21, "find")];
  const only = [[m0, m0 + 1, 0, 1]];
  // Another turn by now: the minute's own turn decides.
  const now = TEN + 5 * DAY;
  const got = owedJobs(only, turn, now, 3);
  assert.deepEqual(got.jobs.map((j) => [j.minute - m0, j.index]), [[0, 1], [0, 3], [1, 1]]);
  const left = settleOwed(only, got.next);
  assert.deepEqual(left, [[m0 + 1, m0 + 1, 3, 1]]);
  assert.deepEqual(owedJobs(left, turn, now, 9).jobs.map((j) => j.index), [3]);
  assert.deepEqual(owedJobs([[m0, m0, 0]], turn, now, 9).jobs.map((j) => j.index), [0, 1, 2, 3], "a minute missed whole is asked whole");
  assert.deepEqual(settleOwed([[m0, m0, 0], [m0 + 1, m0 + 9, 0, 1]], [m0 + 1, 0]), [[m0 + 1, m0 + 9, 0, 1]]);
  assert.deepEqual(settleOwed([[m0, m0, 0], [m0 + 1, m0 + 9, 0, 1]], [m0, 2]), [[m0, m0, 2], [m0 + 1, m0 + 9, 0, 1]]);
  assert.deepEqual(oweMinutes([[m0 - 8 * 1440, m0, 0, 1]], m0, m0 + 1), [[m0 + 1 - 7 * 1440, m0, 0, 1]]);
});

// ---- the Worker itself ----
const real = { fetch: globalThis.fetch, setTimeout: globalThis.setTimeout };
const GOOD = readFileSync(new URL("./fixtures/gflights-BRU-BCN-2026-11-18.txt", import.meta.url), "utf8");
let body = GOOD;
let status = 200;
let asked = [];
before(() => {
  globalThis.fetch = async (url) => {
    const q = Buffer.from(new URL(String(url?.url || url)).searchParams.get("tfs"), "base64").toString("latin1");
    const [from, to] = q.match(/[A-Z]{3}/g);
    asked.push(`${from}${to} ${/\d{4}-\d\d-\d\d/.exec(q)[0]}`);
    return Object.defineProperty(new Response(body, { status }), "url", { value: "https://www.google.com/travel/flights" });
  };
  globalThis.setTimeout = (fn, ms, ...a) => real.setTimeout(fn, ms < 15000 ? 0 : ms, ...a);
});
after(() => Object.assign(globalThis, real));
const CODES = "AMS ATH BCN BER BGY BHX BIO BLQ BRU BUD CDG CPH CRL DUB EDI FAO FCO FRA GVA HAM HEL KRK LGW LHR LIS LYS MAD MAN MRS MUC MXP NAP NCE NCL OPO OSL PMI PRG VCE VIE".split(" ");
const MANY = { routes: Object.fromEntries(CODES.map((o) => [o, Object.fromEntries(CODES.filter((d) => d !== o).map((d) => [d, 4095]))])), airports: {} };
const files = {};
const DATA = { get: async (k) => (k.endsWith("_routes.json") ? { json: async () => MANY } : null), put: async (k, v) => { files[k] = JSON.parse(v); } };
const name = (j) => `${j.o}${j.d} ${j.date}`;
const jobsOf = (ms) => jobsForMinute(flattenRoutes(MANY.routes), {}, ms);
const turnOf = (ms) => jobsOf(ms).map(name);
/** That minute's turn at half pace, and what it puts off. */
const halfOf = (ms) => jobsOf(ms).filter((j) => !putOff(j, ms / 60000)).map(name);
const restOf = (ms) => jobsOf(ms).filter((j) => putOff(j, ms / 60000)).map(name);
const stateOf = (db, k) => JSON.parse(db.prepare("SELECT v FROM state WHERE k = ?").get(k)?.v || "null");
const put = (db, k, v) => db.prepare("INSERT OR REPLACE INTO state (k, v) VALUES (?, ?)").run(k, JSON.stringify(v));
/** The first minute from 10:00 that asks at least `n` at half pace and puts some off. */
const mixed = (n = 1) => { for (let t = TEN; ; t += 60000) if (halfOf(t).length >= n && restOf(t).length) return t; };

test("at half pace a minute asks half its turn and makes nothing up; when it is over the rest is asked, nothing twice", async () => {
  const { db, DB } = d1();
  const e = { DB, DATA, SWEEP_STOP: "runs" };
  const t = mixed();
  const slow = { hours: {}, said: [], from: t - HOUR, until: t + 23 * HOUR };
  put(db, "brake", slow);
  put(db, "owed", [[t / 60000 - 1, t / 60000 - 1, 0]]);
  put(db, "swept_to", t / 60000 - 1);
  body = GOOD;
  asked = [];
  await sweepMinute(e, t);
  assert.deepEqual(asked, halfOf(t));
  assert.deepEqual(stateOf(db, "owed"), [[t / 60000 - 1, t / 60000 - 1, 0], [t / 60000, t / 60000, 0, 1]]);
  put(db, "owed", [[t / 60000, t / 60000, 0, 1]]);
  put(db, "brake", { ...slow, until: 0 });
  asked = [];
  await sweepMinute(e, t + 60000);
  assert.deepEqual(asked, [...turnOf(t + 60000), ...restOf(t)]);
  assert.deepEqual(stateOf(db, "owed"), []);
});

test("a minute at half pace that a 429 ended is owed whole", async () => {
  const { db, DB } = d1();
  const t = mixed(4);
  put(db, "brake", { hours: {}, said: [], from: t - HOUR, until: t + 23 * HOUR });
  body = GOOD;
  asked = [];
  const same = globalThis.fetch;
  globalThis.fetch = async (url) => { status = asked.length >= 2 ? 429 : 200; return same(url); };
  try { await sweepMinute({ DB, DATA, SWEEP_STOP: "runs" }, t); } finally { globalThis.fetch = same; status = 200; }
  assert.ok(asked.length >= 3);
  assert.deepEqual(stateOf(db, "owed"), [[t / 60000, t / 60000, 0]]);
});

test("a dead minute at half pace is owed whole", async () => {
  const { db, DB } = d1();
  const t = mixed(5);
  put(db, "brake", { hours: {}, said: [], from: t - HOUR, until: t + 23 * HOUR });
  body = "<title>odd</title>";
  assert.equal((await sweepMinute({ DB, DATA, SWEEP_STOP: "runs" }, t)).jobs, 5);
  assert.deepEqual(stateOf(db, "owed"), [[t / 60000, t / 60000, 0]]);
  assert.deepEqual(Object.values(stateOf(db, "brake").hours), [[1, 1]]);
});

test("with the strict rule nothing slows down: the state is counted, half pace is not kept", async () => {
  const { db, DB } = d1();
  const t = mixed();
  put(db, "brake", { ...day(500, 490, t), from: t - HOUR, until: t + 23 * HOUR });
  body = GOOD;
  asked = [];
  await sweepMinute({ DB, DATA, SWEEP_STOP: "pages" }, t);
  assert.deepEqual(asked, turnOf(t));
  assert.equal(stateOf(db, "brake").until, 0);
  assert.equal(stateOf(db, "brake").past.length, 1);
  const { health } = await (await worker.fetch(new Request("https://x/status"), { DB, DATA })).json();
  assert.equal(health.sources.worker.half, null);
  assert.deepEqual(health.alarm, []);
});

test("three 429s in a day: half pace, and the alarm in the health file says so", async () => {
  const { db, DB } = d1();
  const e = { DB, DATA, SWEEP_STOP: "runs" };
  let t = TEN;
  status = 429;
  try {
    for (let i = 0; i < BRAKE.said; i += 1) {
      assert.ok(!(stateOf(db, "brake")?.until > 0), `${i} refusals`);
      await sweepMinute(e, t);
      t = stateOf(db, "pause_until") + 60000;
    }
  } finally { status = 200; }
  assert.ok(stateOf(db, "brake").until > 0);
  await publish(e, t);
  assert.match(files[HEALTH_KEY].alarm.join(), /worker runs at half pace since .* 3 refusals/);
  assert.equal(files[HEALTH_KEY].sources.worker.half.why, "said");
  await publish({ ...e, LADDER_STOP_GOOGLE_FLIGHTS: "1" }, t);
  assert.deepEqual(files[HEALTH_KEY].alarm, [], "switched off on purpose");
});

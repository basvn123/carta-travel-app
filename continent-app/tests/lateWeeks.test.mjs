// D10 (2026-12-25): known empties and weeks 27 to 45 inside the Worker's own searches.
// Run: node --test tests/lateWeeks.test.mjs (continent-app/)
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { d1 } from "./helpers/d1.mjs";
import worker, { sweepMinute } from "../workers/flight-sweep/src/index.mjs";
import { flattenRoutes, jobsForMinute, slotsAt, FAR_WEEKS, LATE_WEEKS, MINUTE_CAP } from "../workers/flight-sweep/src/plan.mjs";
import {
  lateFill, leftOut, teaches, weekdayNo, CREDIT_MAX, DAY_STOP, LATE_DAY_CAP, LATE_TURN_DAYS,
} from "../workers/flight-sweep/src/late.mjs";
import { Q } from "../workers/flight-sweep/src/queries.mjs";
import { countFile } from "../../scripts/quality/sweep_coverage.mjs";
import { Airport } from "../workers/shared/fli/src/models/airport.ts";
import * as flights from "../functions/api/flights.js";
import { fareRow, keepFound, lessonRow, wakeRow } from "../workers/shared/keepFare.mjs";

const DAY = 86400000;
// Tomorrow at ten: the live search takes no day that is past. The minutes differ from day to day, so after a change run it with
// START_DAY from 0 to 60 too.
const TEN = Math.floor(Date.now() / DAY) * DAY + Number(process.env.START_DAY || 1) * DAY + 10 * 3600000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const GOOD = read("./fixtures/gflights-BRU-BCN-2026-11-18.txt");
const EMPTY = read("./fixtures/gflights-none-CRA-CRL-2027-07-11.txt");
const real = { fetch: globalThis.fetch, setTimeout: globalThis.setTimeout };
let body = GOOD;
before(() => {
  globalThis.fetch = async () => Object.defineProperty(new Response(body), "url", { value: "https://www.google.com/travel/flights" });
  globalThis.setTimeout = (fn, ms, ...a) => real.setTimeout(fn, ms < 15000 ? 0 : ms, ...a);
});
after(() => Object.assign(globalThis, real));

const CODES = "AMS ATH BCN BER BGY BHX BIO BLQ BRU BUD CDG CPH".split(" ");
const ROUTES = { routes: Object.fromEntries(CODES.map((o) => [o, Object.fromEntries(CODES.filter((d) => d !== o).map((d) => [d, 4095]))])), airports: {}, rank: ["BRUBCN", "AMSATH"] };
const env = (DB, more) => ({ DB, DATA: { get: async () => ({ json: async () => ROUTES }) }, SWEEP_STOP: "runs", ...more });
const stateOf = (db) => Object.fromEntries(db.prepare("SELECT k, v FROM state").all().map((r) => [r.k, r.v]));
const job = (date, tier = "near") => ({ o: "BRU", d: "BCN", date, tier });

test("a weekday known as empty is asked on one of its dates in four, each date always the same", () => {
  const days = Array.from({ length: 280 }, (_, i) => iso(TEN + i * DAY)).filter((d) => weekdayNo(d) % 7 === 2);
  const known = new Map([["BRUBCN", (1 << 2) | (1 << 9)]]);
  const asked = days.filter((d) => !leftOut(job(d), known, TEN));
  assert.equal(asked.length, days.length / 4);
  assert.deepEqual(days.filter((d) => !leftOut(job(d), known, TEN + 5 * DAY)), asked);
  assert.ok(days.every((d) => !leftOut(job(d), new Map(), TEN) && !leftOut({ ...job(d), d: "MAD" }, known, TEN) && !leftOut(job(d, "find"), known, TEN)));
  // Not the same dates for every route, or whole days would go without a price.
  const first = (d) => days.findIndex((x) => !leftOut({ ...job(x), d }, new Map([[`BRU${d}`, known.get("BRUBCN")]]), TEN));
  assert.equal(new Set(["BCN", "ATH", "CPH", "BGY", "CDG", "AMS", "BLQ", "BIO"].map(first)).size, 4);
  // Known in winter only: the summer dates are all asked.
  assert.ok(days.filter((d) => weekdayNo(d) > 6).every((d) => !leftOut(job(d), new Map([["BRUBCN", 1 << 2]]), TEN)));
});

test("the summer plan runs from April to October", () => {
  assert.deepEqual(["2027-03-31", "2027-04-01", "2027-10-31", "2027-11-01"].map((d) => weekdayNo(d) - new Date(d).getUTCDay()), [0, 7, 7, 0]);
});

test("of a busy route's days past 60 one in three is left out, never one before", () => {
  const out = (from, to, tier) => Array.from({ length: to - from + 1 }, (_, i) => leftOut(job(iso(TEN + (from + i) * DAY), tier), new Map(), TEN));
  assert.equal(out(1, 60, "dense").filter(Boolean).length, 0);
  assert.equal(out(61, 102, "dense").filter((x) => x === "thin").length, 14);
  assert.equal(out(61, 102, "far").filter(Boolean).length, 0);
});

test("only a normal page teaches", () => {
  const flights = [{ price: 1 }];
  assert.deepEqual([
    { ok: true, flights, normal: true }, { ok: true, flights: [], none: {}, normal: true }, { ok: false, reason: "empty-unproven", normal: true },
    { ok: false, reason: "empty-unproven", normal: false }, { ok: false, reason: "unfinished", normal: true }, { ok: false, reason: "timeout" }, { ok: false, blocked: true, reason: "http429", normal: false }, undefined,
  ].map(teaches), [1, 0, 0, null, null, null, null, null]);
});

test("three empty answers make a weekday known, one fare ends it at once, and a route that is often empty needs one", async () => {
  const { db, DB } = d1();
  const learn = async () => { await DB.batch([DB.prepare(Q.forgetKnown), DB.prepare(Q.learnKnown)]); return Object.fromEntries(db.prepare(Q.known).all().map((r) => [r.k, r.days])); };
  const teach = (date, fare, o = "BRU") => lessonRow(DB, { ...job(date), o }, fare).run();
  await teach("2027-01-05", 0); await teach("2027-01-12", 0);
  assert.deepEqual(await learn(), {});
  await teach("2027-01-19", 0);
  assert.deepEqual(await learn(), { BRUBCN: 1 << 2 });
  await wakeRow(DB, job("2027-02-02")).run();
  assert.equal(db.prepare(Q.known).all()[0].days, 0, "from the next minute on");
  await teach("2027-02-02", 1);
  assert.deepEqual(await learn(), {}, "and it stays off the list the next day");
  // AMS: four weekdays asked twice or less, all empty: 5 of 5, so each asked weekday is known.
  for (const d of ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"]) await teach(d, 0, "AMS");
  assert.deepEqual(await learn(), { AMSBCN: 0b111110 });
  await teach("2027-07-05", 1, "AMS"); await teach("2027-07-06", 1, "AMS");
  assert.deepEqual(await learn(), { AMSBCN: 0b111110 }, "a summer flight says nothing about winter");
  // ATH: five empty summer weekdays, a winter that flies but for one Tuesday asked once.
  for (const d of ["2027-07-05", "2027-07-06", "2027-07-07", "2027-07-08", "2027-07-09"]) await teach(d, 0, "ATH");
  for (const d of ["2027-01-04", "2027-01-06", "2027-01-07"]) await teach(d, 1, "ATH");
  await teach("2027-01-05", 0, "ATH");
  assert.equal((await learn()).ATHBCN, 0b111110 << 7);
  // CDG flies on two of six weekdays asked: not a route that is empty four times out of five.
  for (const [d, fare] of [["2027-01-04", 1], ["2027-01-05", 0], ["2027-01-06", 0], ["2027-01-07", 1], ["2027-01-08", 0], ["2027-01-09", 0]]) await teach(d, fare, "CDG");
  assert.equal((await learn()).CDGBCN, undefined);
});

test("an old fare fades: a weekday empty for a year is known again", async () => {
  const { db, DB } = d1();
  await lessonRow(DB, job("2027-01-05"), 1).run();
  for (let i = 0; i < 40; i += 1) await lessonRow(DB, job("2027-01-05"), 0).run();
  await DB.batch([DB.prepare(Q.learnKnown)]);
  assert.equal(db.prepare(Q.known).all()[0]?.days, 1 << 2);
  assert.ok(db.prepare("SELECT asked FROM weekdays").get().asked <= 13);
});

test("what was left out is saved once: not in a minute that was cut, but when that minute is made up", async () => {
  const list = flattenRoutes(ROUTES.routes);
  const known = new Map(list.filter((_, i) => i % 2).map(([o, d]) => [o + d, 2 ** 14 - 1]));
  const turn = (t) => jobsForMinute(list, {}, t, new Set(), new Set(ROUTES.rank.map((k) => list.findIndex(([o, d]) => o + d === k))));
  const left = (t) => turn(t).filter((j) => leftOut(j, known, t)).length;
  let t = TEN;
  while (left(t) < 2 || left(t) === turn(t).length) t += 60000;
  const { db, DB } = d1();
  const e = env(DB, { SWEEP_LATE: "on" });
  for (const [k, days] of known) db.prepare("INSERT INTO known (k, days) VALUES (?, ?)").run(k, days);
  db.prepare("INSERT INTO state (k, v) VALUES ('day', ?), ('late', ?)").run(JSON.stringify({ date: iso(t), n: LATE_DAY_CAP }), JSON.stringify({ credit: 5, at: 0, since: t }));
  const credit = () => JSON.parse(stateOf(db).late).credit;
  const same = globalThis.fetch;
  body = EMPTY;
  globalThis.fetch = async () => Object.defineProperty(new Response("", { status: 429 }), "url", { value: "https://www.google.com/" });
  try { await sweepMinute(e, t); } finally { globalThis.fetch = same; }
  const cut = JSON.parse(stateOf(db).owed).length > 0;
  assert.ok(cut, "the minute had something to ask");
  assert.equal(credit(), 5);
  db.prepare("UPDATE state SET v = '0' WHERE k = 'pause_until'").run();
  await sweepMinute(e, t + 60000);
  assert.equal(JSON.parse(stateOf(db).owed).length, 0);
  assert.equal(credit(), 5 + left(t) + left(t + 60000));
  db.prepare("UPDATE state SET v = json_set(v, '$.credit', ?) WHERE k = 'late'").run(CREDIT_MAX);
  let u = t + 120000;
  while (!left(u)) u += 60000;
  await sweepMinute(e, u);
  assert.equal(credit(), CREDIT_MAX, "never more than about a week");
});

test("cut anywhere, in its own searches or in the owed ones, a minute counts each search left out once", async () => {
  // Seventy airports, so a minute holds about a dozen searches.
  const codes = Object.keys(Airport).slice(0, 70);
  const many = { airports: {}, rank: [], routes: Object.fromEntries(codes.map((o) => [o, Object.fromEntries(codes.filter((d) => d !== o).map((d) => [d, 4095]))])) };
  const { sweepMinute: minute } = await import("../workers/flight-sweep/src/index.mjs?cut"); // the Worker keeps its route list for an hour
  const list = flattenRoutes(many.routes);
  const known = new Map(list.filter((_, i) => i % 7 < 4).map(([o, d]) => [o + d, 2 ** 14 - 1]));
  const near = (t, m) => jobsForMinute(list, {}, m, new Set()).filter((j) => leftOut(j, known, t)).length;
  const same = globalThis.fetch;
  body = EMPTY;
  const odd = EMPTY.replace(/(AF_initDataCallback\(\{key:\s*'ds:1'[\s\S]*?data:)([\s\S]*?)(,\s*sideChannel:)/, (_, a, v, z) => `${a}[]${z}`);
  // Four minutes are owed. The next one is cut after 0 to 16 searches, or is dead; then everything is made up.
  let cuts = 0;
  // From a minute with searches left out before its first and enough of its own to cut between.
  const own = (m) => jobsForMinute(list, {}, m, new Set()).map((job, index) => ({ job, index })).filter((x) => !leftOut(x.job, known, m));
  let from = TEN;
  while (!(own(from).length > 3 && own(from).length < 14 && own(from)[0].index > 0)) from += 60000;
  for (const cut of [0, 1, 2, 3, 4, 6, 8, 10, 13, 16, "dead"]) {
    const { db, DB } = d1();
    const e = { ...env(DB, { SWEEP_LATE: "on" }), DATA: { get: async () => ({ json: async () => many }) } };
    for (const [k, days] of known) db.prepare("INSERT INTO known (k, days) VALUES (?, ?)").run(k, days);
    db.prepare("INSERT INTO state (k, v) VALUES ('day', ?), ('swept_to', ?), ('late', ?)").run(JSON.stringify({ date: iso(from), n: LATE_DAY_CAP }), String(from / 60000 - 5), JSON.stringify({ credit: 5, at: 0, since: from }));
    let n = 0;
    globalThis.fetch = async (...a) => (cut === "dead" ? Object.defineProperty(new Response(odd), "url", { value: "https://www.google.com/travel/flights" })
      : n++ < cut ? same(...a) : Object.defineProperty(new Response("", { status: 429 }), "url", { value: "https://www.google.com/" }));
    try { await minute(e, from); } finally { globalThis.fetch = same; }
    cuts += JSON.parse(stateOf(db).owed).length > 0;
    let t = from;
    let left = [-4, -3, -2, -1, 0].reduce((x, i) => x + near(from, from + i * 60000), 0);
    do {
      t += 60000;
      db.prepare("UPDATE state SET v = '0' WHERE k = 'pause_until'").run();
      await minute(e, t);
      left += near(t, t);
    } while (JSON.parse(stateOf(db).owed).length);
    assert.equal(JSON.parse(stateOf(db).late).credit, 5 + left, `cut after ${cut}`);
  }
  assert.ok(cuts > 6, `${cuts} of the runs were really cut`);
});

test("winter and spring: the late weeks get what was left out, and the Worker asks no more than its plan", () => {
  const winterOnly = 0b111000000111; const list = flattenRoutes(ROUTES.routes).map(([o, d], i) => [o, d, i % 3 ? 4095 : winterOnly]);
  const dense = new Set([0, 1, 2, 3, 4, 5]); const known = new Map(list.slice(0, 40).map(([o, d]) => [o + d, 0b0010010]));
  for (const from of ["2027-01-04", "2027-04-05"]) {
    let s = {}; let plan = 0; let own = 0; let late = 0; let at = 0;
    for (let m = Date.parse(from) / 60000, end = m + 14 * 1440; m < end; m += 1) {
      const now = m * 60000; const all = jobsForMinute(list, {}, now, new Set(), dense); const left = all.filter((j) => !leftOut(j, known, now));
      plan += all.length; own += left.length;
      if (slotsAt(m + 1) === slotsAt(m)) continue;
      const f = lateFill(list, list.map((_, i) => i), s, now, left.length, 0, () => null);
      late += f.jobs.length; at = f.at; s = { credit: (s.credit || 0) - f.jobs.length + all.length - left.length, at: f.at, since: f.since };
    }
    assert.ok(plan - own > 50, `${from}: ${plan - own} left out`);
    assert.ok(own + late <= plan && own + late > plan - 40, `${from}: plan ${plan}, own ${own}, late ${late}`);
    assert.ok(at > 0);
  }
});

test("the late fill: busiest first, every week once, never over the minute, the credit or the day", () => {
  const list = flattenRoutes(ROUTES.routes);
  const order = [40, 3, 7];
  const none = () => null;
  const all = [];
  let s = { credit: 1e9, at: 0, since: TEN };
  for (let i = 0; i < 20; i += 1) {
    const f = lateFill(list, order, s, TEN, 14, 1000, none);
    assert.ok(f.jobs.length <= MINUTE_CAP - 14);
    all.push(...f.jobs); s = { ...s, at: f.at };
  }
  assert.equal(all.length, 3 * LATE_WEEKS, "each once, then it waits for its next turn");
  assert.deepEqual([...new Set(all.map((x) => x.job.o + x.job.d))], order.map((r) => list[r][0] + list[r][1]));
  const ahead = all.slice(0, LATE_WEEKS).map((x) => Math.floor((Date.parse(x.job.date) - Math.floor(TEN / DAY) * DAY) / DAY / 7) - 2);
  assert.deepEqual(ahead, Array.from({ length: LATE_WEEKS }, (_, w) => FAR_WEEKS + w));
  const n = (credit, used, today) => lateFill(list, order, { credit, at: 0, since: TEN }, TEN, used, today, none).jobs.length;
  assert.deepEqual([n(3.9, 0, 0), n(-1, 0, 0), n(99, MINUTE_CAP - 2, 0), n(99, MINUTE_CAP + 3, 0), n(99, 0, LATE_DAY_CAP - 2), n(99, 0, LATE_DAY_CAP + 5)], [3, 0, 2, 0, 2, 0]);
  const again = lateFill(list, order, { credit: 5, at: 3 * LATE_WEEKS, since: TEN - LATE_TURN_DAYS * DAY }, TEN, 0, 0, none);
  assert.deepEqual([again.jobs[0].at, again.since], [0, TEN]);
  assert.equal(lateFill(list, order, { credit: 5, at: 0, since: TEN }, TEN, 0, 0, () => "empty").jobs.length, 0);
});

for (const SWEEP_LATE of [undefined, "off", "known"]) test(`SWEEP_LATE ${SWEEP_LATE}: the Worker asks ${SWEEP_LATE === "known" ? "what is not left out of" : "exactly"} its plan, adds no late week, and still learns`, async () => {
  const { db, DB } = d1();
  const list = flattenRoutes(ROUTES.routes);
  const known = new Map(list.filter((_, i) => i % 2).map(([o, d]) => [o + d, 2 ** 14 - 1])); // half the routes never fly, so a switch read wrongly shows
  for (const [k, days] of known) db.prepare("INSERT INTO known (k, days) VALUES (?, ?)").run(k, days);
  db.prepare("INSERT INTO state (k, v) VALUES ('day', ?)").run(JSON.stringify({ date: iso(TEN), n: 0 })); // or the list is made anew
  const dense = new Set(ROUTES.rank.map((k) => list.findIndex(([o, d]) => o + d === k)));
  body = EMPTY;
  let asked = 0; let planned = 0; let left = 0; let tested = 0;
  for (let i = 0; i < 240; i += 1) {
    const t = TEN + i * 60000;
    const turn = jobsForMinute(list, {}, t, new Set(), dense);
    asked += (await sweepMinute(env(DB, { SWEEP_LATE }), t)).jobs;
    planned += turn.length; left += turn.filter((j) => leftOut(j, known, t)).length;
    tested += turn.filter((j) => known.has(j.o + j.d) && !leftOut(j, known, t)).length;
  }
  assert.ok(left > 0 && tested > 0);
  assert.equal(asked, SWEEP_LATE === "known" ? planned - left : planned);
  assert.equal(db.prepare("SELECT SUM(asked) AS n FROM weekdays").get().n, asked);
  assert.equal(stateOf(db).late, undefined);
  assert.equal(JSON.parse(stateOf(db).day).n, asked);
  const shown = (await (await worker.fetch(new Request("https://x/status"), env(DB, { SWEEP_LATE }))).json()).late;
  assert.equal(shown?.knownTested?.asked, SWEEP_LATE === "known" ? tested : undefined, "what the known empties got wrong is on /status while they are left out");
  // A proven empty day is kept as one: no price, never a price of 0.
  assert.deepEqual(db.prepare("SELECT DISTINCT price, flight_no FROM fares").all().map((r) => ({ ...r })), [{ price: null, flight_no: "NONE" }]);
});

test("a dead or refused minute teaches nothing, nor does the search for new routes", async () => {
  const same = globalThis.fetch;
  const run = async (answer, routes = ROUTES, from = TEN, minute = sweepMinute) => {
    const { db, DB } = d1();
    globalThis.fetch = async () => Object.defineProperty(answer(), "url", { value: "https://www.google.com/travel/flights" });
    let jobs = 0;
    try { for (let i = 0; i < 12; i += 1) jobs += (await minute({ ...env(DB, { SWEEP_LATE: "on" }), DATA: { get: async () => ({ json: async () => routes }) } }, from + i * 60000)).jobs || 0; } finally { globalThis.fetch = same; }
    assert.equal(JSON.parse(stateOf(db).day).n, jobs, "the day counts what was asked, not what was planned");
    return [jobs > 0, db.prepare("SELECT COUNT(*) AS n FROM weekdays").get().n, db.prepare("SELECT COUNT(*) AS n FROM fares").get().n];
  };
  // A page with data but without Google's session, and no flights: Google did not answer, whatever it looks like.
  const odd = EMPTY.replace(/(AF_initDataCallback\(\{key:\s*'ds:1'[\s\S]*?data:)([\s\S]*?)(,\s*sideChannel:)/, (_, a, v, z) => `${a}[]${z}`);
  assert.deepEqual(await run(() => new Response(odd)), [true, 0, 0], "dead");
  assert.deepEqual(await run(() => new Response("", { status: 429 })), [true, 0, 0], "refused");
  const pairs = { airports: { BRU: [50.9, 4.5], BCN: [41.3, 2.1], AMS: [52.3, 4.8], ATH: [37.9, 23.9] }, routes: {}, rank: [] };
  let from = TEN;
  while (!jobsForMinute([], pairs.airports, from, new Set()).length) from += 60000;
  const fresh = await import("../workers/flight-sweep/src/index.mjs?other-routes"); // the Worker keeps its route list for an hour
  assert.deepEqual(await run(() => new Response(EMPTY), pairs, from, fresh.sweepMinute), [true, 0, 0], "find");
});

test("switched on it fills the minute with weeks 27 to 45, goes on where it stopped, and a cut minute loses nothing", async () => {
  const { db, DB } = d1();
  body = GOOD;
  const e = env(DB, { SWEEP_LATE: "on" });
  db.prepare("INSERT INTO state (k, v) VALUES ('late', ?)").run(JSON.stringify({ credit: 120, at: 0, since: TEN, left: 1 }));
  const late = () => db.prepare("SELECT origin || dest || date AS k FROM fares WHERE date > ?").all(iso(TEN + 184 * DAY)).map((r) => r.k);
  for (let i = 0; i < 6; i += 1) await sweepMinute(e, TEN + i * 60000);
  const held = late();
  assert.ok(held.length > 30 && held.length <= 6 * MINUTE_CAP, `${held.length} late fares`);
  assert.ok(held.every((k) => k.startsWith("BRUBCN") || k.startsWith("AMSATH") || held.length > 2 * LATE_WEEKS));
  assert.equal(JSON.parse(stateOf(db).owed).length, 0);
  // The seventh minute is refused after three searches of the late fill.
  db.prepare("UPDATE state SET v = json_set(v, '$.credit', 30, '$.at', 4) WHERE k = 'late'").run();
  const before7 = JSON.parse(stateOf(db).late); const t = TEN + 6 * 60000;
  const same = globalThis.fetch; let n = 0; const own = jobsForMinute(flattenRoutes(ROUTES.routes), {}, t, new Set()).length;
  globalThis.fetch = async (...a) => (n++ < own + 3 ? same(...a) : Object.defineProperty(new Response("", { status: 429 }), "url", { value: "https://www.google.com/" }));
  try { await sweepMinute(e, t); } finally { globalThis.fetch = same; }
  const after7 = JSON.parse(stateOf(db).late);
  assert.ok(Number(stateOf(db).pause_until) > t);
  const { late: shown, today } = await (await worker.fetch(new Request("https://x/status"), e)).json();
  assert.deepEqual([shown.at, shown.knownTested, today.date], [after7.at, null, iso(TEN)]);
  assert.ok(after7.at > before7.at && after7.at <= before7.at + 12, `${before7.at} to ${after7.at}`);
});

test("the live setting is off, and what known empties got wrong is counted while it is on", async () => {
  assert.match(read("../workers/flight-sweep/wrangler.toml"), /^SWEEP_LATE = "off"\r?$/m);
  const { db, DB } = d1();
  const e = env(DB, { SWEEP_LATE: "on" });
  // Every weekday of every route is known as empty: a minute asks one date in four, and each finds a flight.
  for (const [o, d] of flattenRoutes(ROUTES.routes)) db.prepare("INSERT INTO known (k, days) VALUES (?, ?)").run(o + d, 2 ** 14 - 1);
  db.prepare("INSERT INTO state (k, v) VALUES ('day', ?)").run(JSON.stringify({ date: iso(TEN), n: 0 }));
  body = GOOD;
  let asked = 0;
  for (let i = 0; i < 10; i += 1) asked += (await sweepMinute(e, TEN + i * 60000)).jobs;
  const t = JSON.parse(stateOf(db).known_tested);
  assert.ok(t.asked > 0 && t.asked <= asked && t.flew === t.asked, JSON.stringify(t));
  body = EMPTY;
  db.prepare("UPDATE known SET days = ?").run(2 ** 14 - 1);
  for (let i = 10; i < 90; i += 1) await sweepMinute(e, TEN + i * 60000);
  const u = JSON.parse(stateOf(db).known_tested);
  assert.ok(u.asked > t.asked && u.flew === t.flew);
});

test("the turn keeps its start, and no late search is added on a full day", async () => {
  const run = async (n) => {
    const { db, DB } = d1();
    db.prepare("INSERT INTO state (k, v) VALUES ('day', ?), ('late', ?)").run(JSON.stringify({ date: iso(TEN), n }), JSON.stringify({ credit: 90, at: 4, since: TEN - 5 * DAY, left: 1 }));
    body = GOOD;
    await sweepMinute(env(DB, { SWEEP_LATE: "on" }), TEN);
    return JSON.parse(stateOf(db).late);
  };
  const free = await run(0);
  assert.equal(free.since, TEN - 5 * DAY);
  assert.ok(free.at > 4 && free.credit < 90);
  assert.equal((await run(LATE_DAY_CAP)).at, 4);
  const known = new Map(flattenRoutes(ROUTES.routes).map(([o, d]) => [o + d, 0]));
  let t = TEN - 60000; let freed = 0; let all = 0;
  while (!freed || freed === all) {
    t += 60000;
    const turn = jobsForMinute(flattenRoutes(ROUTES.routes), {}, t, new Set(), new Set([2, 13]));
    all = turn.length; freed = turn.filter((j) => leftOut(j, known, t)).length;
  }
  const { db, DB } = d1();
  const one = await import("../workers/flight-sweep/src/index.mjs?dense");
  const two = flattenRoutes(ROUTES.routes); const rank = [2, 13].map((i) => two[i][0] + two[i][1]);
  db.prepare("INSERT INTO state (k, v) VALUES ('day', ?), ('late', ?)").run(JSON.stringify({ date: iso(t), n: LATE_DAY_CAP }), JSON.stringify({ credit: 1, at: 0, since: t, left: 0 }));
  await one.sweepMinute({ ...env(DB, { SWEEP_LATE: "on" }), DATA: { get: async () => ({ json: async () => ({ ...ROUTES, rank }) }) } }, t);
  assert.equal(JSON.parse(stateOf(db).late).credit, 1 + freed, "what was left out is saved, and nothing else");
  assert.deepEqual([LATE_DAY_CAP, DAY_STOP, CREDIT_MAX, LATE_TURN_DAYS], [29250, 40000, 10000, 31], "said to the owner (docs/owner/flights-late-weeks-deploy.md); a turn ends before a late fare is too old (32 days)");
});

test("in the Worker: the list is made anew each day, a flight takes its weekday off at once, and the late fill is paid for", async () => {
  const { db, DB } = d1();
  const e = env(DB, { SWEEP_LATE: "on" });
  await DB.batch([1, 2, 3].map(() => lessonRow(DB, { ...job("2027-01-05"), d: "MAD" }, 0))); // a route this minute cannot ask
  db.prepare("INSERT INTO state (k, v) VALUES ('day', ?), ('late', ?)").run(JSON.stringify({ date: iso(TEN - DAY), n: 9 }), JSON.stringify({ credit: 40, at: 0, since: TEN, left: 1 }));
  body = GOOD;
  const { jobs } = await sweepMinute(e, TEN);
  assert.ok(jobs > 20, `${jobs} asked`);
  assert.ok(JSON.parse(stateOf(db).late).credit < 40 + 26 - 20, "what was asked is off the credit");
  assert.equal(JSON.parse(stateOf(db).day).n, jobs);
  assert.equal(db.prepare(Q.known).all()[0].days & (1 << 2), 1 << 2);
  for (const [o, d] of flattenRoutes(ROUTES.routes)) db.prepare("INSERT OR REPLACE INTO known (k, days) VALUES (?, ?)").run(o + d, 2 ** 14 - 1);
  const flown = () => new Set(db.prepare("SELECT origin || dest || date AS k FROM fares WHERE price IS NOT NULL").all().map((r) => r.k));
  const was = flown();
  for (let i = 1; i < 200; i += 1) await sweepMinute(e, TEN + i * 60000);
  const known = new Map(db.prepare(Q.known).all().map((r) => [r.k, r.days]));
  const fresh = [...flown()].filter((k) => !was.has(k));
  assert.ok(fresh.length > 3);
  assert.ok(fresh.every((k) => !((known.get(k.slice(0, 6)) >> weekdayNo(k.slice(6))) & 1)));
});

test("no late search is saved up or asked at night, nor at half pace", async () => {
  const { db, DB } = d1();
  body = GOOD;
  await sweepMinute(env(DB, { SWEEP_LATE: "on" }), TEN + 13 * 3600000);
  assert.equal(stateOf(db).late, undefined);
  db.prepare("INSERT OR REPLACE INTO state (k, v) VALUES ('brake', ?)").run(JSON.stringify({ hours: {}, said: [], from: TEN, until: TEN + 2 * DAY }));
  await sweepMinute(env(DB, { SWEEP_LATE: "on" }), TEN + DAY);
  assert.equal(stateOf(db).late, undefined);
});

test("a cut minute goes on at the right place when known empties are left out before it", async () => {
  const { db, DB } = d1();
  const e = env(DB, { SWEEP_LATE: "on" });
  for (const [o, d] of flattenRoutes(ROUTES.routes)) db.prepare("INSERT INTO known (k, days) VALUES (?, ?)").run(o + d, 2 ** 14 - 1);
  const known = new Map(db.prepare(Q.known).all().map((r) => [r.k, r.days]));
  const dense = new Set(ROUTES.rank.map((k) => flattenRoutes(ROUTES.routes).findIndex(([o, d]) => o + d === k)));
  const turn = (t) => jobsForMinute(flattenRoutes(ROUTES.routes), {}, t, new Set(), dense).map((j, index) => ({ j, index })).filter((x) => !leftOut(x.j, known, t));
  let t = TEN;
  while (!(turn(t).length > 3 && turn(t)[2].index > 2)) t += 60000;
  db.prepare("INSERT INTO state (k, v) VALUES ('day', ?)").run(JSON.stringify({ date: iso(t), n: 0 }));
  const same = globalThis.fetch;
  let n = 0;
  body = GOOD;
  globalThis.fetch = async (...a) => (n++ < 2 ? same(...a) : Object.defineProperty(new Response("", { status: 429 }), "url", { value: "https://www.google.com/" }));
  try { await sweepMinute(e, t); } finally { globalThis.fetch = same; }
  assert.deepEqual(JSON.parse(stateOf(db).owed), [[t / 60000, t / 60000, turn(t)[2].index]]);
});

test("a known empty that is asked and found empty stays known, and an owed minute leaves out the same dates", async () => {
  const { db, DB } = d1();
  const e = env(DB, { SWEEP_LATE: "on" });
  for (const [o, d] of flattenRoutes(ROUTES.routes)) db.prepare("INSERT INTO known (k, days) VALUES (?, ?)").run(o + d, 2 ** 14 - 1);
  db.prepare("INSERT INTO state (k, v) VALUES ('day', ?), ('swept_to', ?), ('late', ?)").run(JSON.stringify({ date: iso(TEN), n: 0 }), String(TEN / 60000 - 290), JSON.stringify({ credit: 900, at: 0, since: TEN }));
  body = EMPTY;
  const asked = [];
  const same = globalThis.fetch;
  globalThis.fetch = async (url) => { const q = Buffer.from(new URL(String(url?.url || url)).searchParams.get("tfs"), "base64").toString("latin1"); const [o, d] = q.match(/[A-Z]{3}/g); asked.push({ o, d, date: /\d{4}-\d\d-\d\d/.exec(q)[0], tier: "far" }); return same(url); };
  try { for (let i = 0; i < 60; i += 1) await sweepMinute(e, TEN + i * 60000); } finally { globalThis.fetch = same; }
  const known = new Map(db.prepare(Q.known).all().map((r) => [r.k, r.days]));
  assert.ok(asked.length > 10 && asked.every((j) => leftOut(j, known, TEN) !== "empty"), `${asked.length} asked`);
  assert.ok([...known.values()].every((x) => x === 2 ** 14 - 1));
});

test("a day has an end, whatever the fault", async () => {
  const { db, DB } = d1();
  db.prepare("INSERT INTO state (k, v) VALUES ('day', ?)").run(JSON.stringify({ date: iso(TEN), n: DAY_STOP }));
  assert.deepEqual(await sweepMinute(env(DB), TEN), { full: true });
  const alarm = async () => (await (await worker.fetch(new Request("https://x/status"), env(DB))).json()).health.alarm.filter((x) => /stopped until midnight/.test(x));
  const real_now = Date.now;
  Date.now = () => TEN;
  try {
    assert.equal((await alarm()).length, 1);
    db.prepare("UPDATE state SET v = ? WHERE k = 'day'").run(JSON.stringify({ date: iso(TEN), n: DAY_STOP - 1 }));
    assert.equal((await alarm()).length, 0);
    db.prepare("UPDATE state SET v = ? WHERE k = 'day'").run(JSON.stringify({ date: iso(TEN - DAY), n: DAY_STOP }));
    assert.equal((await alarm()).length, 0, "yesterday is over");
    db.prepare("UPDATE state SET v = ? WHERE k = 'day'").run(JSON.stringify({ date: iso(TEN), n: DAY_STOP }));
  } finally { Date.now = real_now; }
  assert.ok((await sweepMinute(env(DB), TEN + DAY)).jobs >= 0, "and the next day begins again");
});

test("without the two new tables the fares still come in", async () => {
  const { db, DB } = d1();
  db.exec("DROP TABLE known; DROP TABLE weekdays");
  body = GOOD;
  db.prepare("INSERT INTO state (k, v) VALUES ('late', ?)").run(JSON.stringify({ credit: 40, at: 0, since: TEN, left: 1 }));
  for (let i = 0; i < 5; i += 1) await sweepMinute(env(DB, { SWEEP_LATE: "on" }), TEN + i * 60000);
  assert.ok(db.prepare("SELECT COUNT(*) AS n FROM fares WHERE price IS NOT NULL").get().n > 20);
});

test("a traveller's own search puts its fare into the sweep and wakes the weekday, on a followed route only", async () => {
  const { db, DB } = d1();
  const best = { price: 61, airline: "SN", flightNo: "SN1", dep: "10:00", arr: "12:00", stops: 0 };
  await fareRow(DB, { ...job("2027-01-20"), flightNo: "NONE" }, 1).run();
  db.prepare("INSERT INTO known (k, days) VALUES ('BRUBCN', ?)").run((1 << 2) | (1 << 4));
  await DB.batch([1, 2, 3].map(() => lessonRow(DB, job("2027-01-05"), 0)));
  await keepFound(DB, job("2027-01-19"), best, TEN);
  await keepFound(DB, { o: "XXX", d: "BCN", date: "2027-01-19" }, best, TEN);
  await keepFound(DB, { o: "BRU", d: "MAD", date: "2027-01-19" }, best, TEN);
  assert.deepEqual(db.prepare("SELECT origin, price, checked FROM fares WHERE date = '2027-01-19'").all().map((r) => ({ ...r })), [{ origin: "BRU", price: 61, checked: Math.floor(TEN / 1000) }]);
  assert.equal(db.prepare(Q.known).all()[0].days, 1 << 4);
  await DB.batch([DB.prepare(Q.forgetKnown), DB.prepare(Q.learnKnown)]);
  assert.deepEqual(db.prepare(Q.known).all(), [], "and it stays off the list made that night");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM weekdays").get().n, 1, "a traveller adds no row");
  db.exec("DROP TABLE known");
  await assert.rejects(keepFound(DB, job("2027-01-26"), best, TEN));
  assert.ok(db.prepare("SELECT price FROM fares WHERE date = '2027-01-26'").get(), "the fare is in, whatever happens to the list");
});

test("the coverage script counts a week with one fare that is young enough, by route size", () => {
  const max = { near: 5, far: 16, far_after_days: 14, late: 32, late_after_days: 90 };
  const now = Date.parse("2027-01-10T12:00:00Z");
  const day = (ahead) => iso(now + ahead * DAY);
  const fare = (age) => [50, "SN", "", "", 0, (now - age * DAY) / 60000];
  const to = { BCN: { [day(3)]: fare(4), [day(9)]: fare(6), [day(20)]: fare(15), [day(30)]: fare(17), [day(200)]: fare(31), [day(201)]: null, [day(208)]: fare(33) }, ATH: {} };
  const sum = countFile("BRU", to, new Map([["BRUBCN", 3]]), max, now);
  assert.deepEqual(sum.map((b) => b.map(([n, has]) => `${has}/${n}`)), [["1/2", "0/0", "0/2"], ["1/11", "0/0", "0/11"], ["0/14", "0/0", "0/14"], ["1/19", "0/0", "0/19"]]);
  const sizeAt = (rank) => countFile("BRU", { BCN: {} }, new Map([["BRUBCN", rank]]), max, now)[0].findIndex(([n]) => n);
  assert.deepEqual([0, 399, 400, 1999, 2000].map(sizeAt), [0, 0, 1, 1, 2]);
});

test("/api/flights hands what it found to the sweep, and never fails over it", async () => {
  const date = iso(TEN + 40 * DAY);
  const ask = async (SWEEP_DB) => {
    const later = [];
    globalThis.caches = { default: { match: async () => null, put: async () => {} } };
    try {
      const res = await flights.onRequestGet({ request: new Request(`https://x/api/flights?o=BRU&d=BCN&date=${date}`), env: { SWEEP_DB }, waitUntil: (p) => later.push(p) });
      await Promise.all(later);
      return res.status === 200 ? (await res.json()).flights : res.status;
    } finally { delete globalThis.caches; }
  };
  const { db, DB } = d1();
  await fareRow(DB, { ...job(date), flightNo: "NONE" }, 1).run();
  db.prepare("INSERT INTO known (k, days) VALUES ('BRUBCN', ?)").run(1 << weekdayNo(date));
  body = EMPTY;
  await ask(DB);
  assert.equal(db.prepare(Q.known).all()[0].days, 1 << weekdayNo(date), "an empty answer changes nothing");
  // A list Google had not finished is a real answer for the traveller, not for the sweep.
  body = GOOD.replace(/(AF_initDataCallback\(\{key:\s*'ds:1'[\s\S]*?data:)([\s\S]*?)(,\s*sideChannel:)/, (_, a, v, z) => { const x = JSON.parse(v); x[20] = 1; return `${a}${JSON.stringify(x)}${z}`; });
  assert.ok((await ask(DB)).length);
  assert.equal(db.prepare(Q.known).all()[0].days, 1 << weekdayNo(date));
  body = GOOD;
  const [best] = await ask(DB);
  assert.deepEqual({ ...db.prepare("SELECT price, flight_no, stops FROM fares").get() }, { price: best.price, flight_no: best.flightNo, stops: best.stops });
  assert.equal(db.prepare(Q.known).all()[0].days, 0);
  assert.ok((await ask(undefined)).length, "no binding");
  assert.ok((await ask({ prepare: () => { throw new Error("down"); } })).length, "a broken database");
});

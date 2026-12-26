// D10 (2026-12-25): the sweep Worker when Google answers without its data, against a real SQLite.
// Run: node --test tests/flightSweepRefusal.test.mjs (continent-app/)
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { d1 } from "./helpers/d1.mjs";
import worker, { HEALTH_KEY, publish, sweepMinute } from "../workers/flight-sweep/src/index.mjs";
import { flattenRoutes, jobsForMinute } from "../workers/flight-sweep/src/plan.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const real = { fetch: globalThis.fetch, setTimeout: globalThis.setTimeout };
let body = "";
let status = 200;
before(() => {
  globalThis.fetch = async () => Object.defineProperty(new Response(body, { status }), "url", { value: "https://www.google.com/travel/flights" });
  // Neither the polite gap after a search nor the wait before a second try is tested; 15 s is the search's own limit.
  globalThis.setTimeout = (fn, ms, ...a) => real.setTimeout(fn, ms < 15000 ? 0 : ms, ...a);
});
after(() => Object.assign(globalThis, real));

const ODD = "<html><title>Google Flights</title></html>";
const stateOf = (db) => Object.fromEntries(db.prepare("SELECT k, v FROM state").all().map((r) => [r.k, r.v]));
/** 1,560 routes, so that every minute of the day has searches. */
const CODES = "AMS ATH BCN BER BGY BHX BIO BLQ BRU BUD CDG CPH CRL DUB EDI FAO FCO FRA GVA HAM HEL KRK LGW LHR LIS LYS MAD MAN MRS MUC MXP NAP NCE NCL OPO OSL PMI PRG VCE VIE".split(" ");
const MANY = { routes: Object.fromEntries(CODES.map((o) => [o, Object.fromEntries(CODES.filter((d) => d !== o).map((d) => [d, 4095]))])), airports: {} };
/** Minute after minute from `from`, 10:00 on a day, until the sweep pauses or `most` minutes are done. */
async function runOn(e, from, most = 30) {
  let asked = 0;
  for (let i = 0; i < most; i += 1) {
    const got = await sweepMinute(e, from + i * 60000);
    if (got.paused) return { asked, minutes: i };
    asked += got.jobs;
  }
  return { asked, minutes: most };
}
const TEN = Math.floor(Date.now() / 86400000) * 86400000 + 86400000 + 10 * 3600000;
/** R2 that keeps what is written. */
function r2() {
  const files = {};
  return { files, DATA: {
    get: async (k) => (k.endsWith("_routes.json") ? { json: async () => MANY } : null),
    put: async (k, v) => { files[k] = JSON.parse(v); },
  } };
}

test("20 pages without data stop the sweep for an hour, a second time for a day, and the alarm goes on", async () => {
  const { db, DB } = d1();
  const { files, DATA } = r2();
  const e = { DB, DATA, INGEST_TOKEN: "t" };
  db.prepare("INSERT INTO fares (origin, dest, date, price, airline, checked) SELECT 'AMS', 'ATH', date('now', '+' || value || ' days'), 87, 'SN', 1 FROM json_each(?)").run(JSON.stringify(Array.from({ length: 200 }, (_, i) => i + 2)));
  body = ODD;
  const first = await runOn(e, TEN);
  // A minute without one normal page ends after 5; what it left out counts as odd.
  assert.ok(first.asked <= 20 && first.asked <= 5 * first.minutes, `${first.asked} asked in ${first.minutes} minutes`);
  assert.ok(db.prepare("SELECT price, checked FROM fares").all().every((r) => r.price === 87 && r.checked === 1), "no fare is touched");
  const one = JSON.parse(stateOf(db)["pause:worker"]);
  assert.deepEqual([one.reason, one.until - one.since], ["no-normal-pages", 3600000]);
  await publish(e, one.since + 60000);
  assert.deepEqual(files[HEALTH_KEY].alarm, [], "an hour is no alarm yet");
  assert.deepEqual(files[HEALTH_KEY].sources.worker.hours, { [new Date(TEN).toISOString().slice(0, 13)]: { asked: first.asked, ok: 0, empty: 0, failed: 0, refused: first.asked, normal: 0 } });
  assert.deepEqual({ ...db.prepare("SELECT SUM(jobs) AS jobs, SUM(failed) AS failed, SUM(blocked) AS blocked FROM runs").get() }, { jobs: first.asked, failed: 0, blocked: first.asked }, "what /status adds up as lastHour");

  const second = await runOn(e, one.until + 60000);
  assert.ok(second.asked <= 20);
  const two = JSON.parse(stateOf(db)["pause:worker"]);
  assert.equal(two.until - two.since, 86400000);
  await publish(e, two.since + 60000);
  assert.equal(files[HEALTH_KEY].alarm.length, 1);
  assert.match(files[HEALTH_KEY].alarm[0], /^worker is refused by Google \(no-normal-pages\)/);
  assert.deepEqual(files[HEALTH_KEY].sources.worker.day, { asked: first.asked + second.asked, ok: 0, empty: 0, failed: 0, refused: first.asked + second.asked, normal: 0 });
  assert.equal(files[HEALTH_KEY].sources.box, undefined, "a source that never reported is not there");
});

test("normal pages without a fare never stop the sweep", async () => {
  const { DB } = d1();
  body = read("./fixtures/gflights-failed-BRU-NCL-2027-04-17.txt");
  const got = await runOn({ DB, DATA: r2().DATA }, TEN, 12);
  assert.equal(got.minutes, 12);
  assert.ok(got.asked >= 40, `${got.asked} asked`);
});

test("the box's counts and its stop come in with /ingest, junk does not, and /status shows both sources", async () => {
  const { db, DB } = d1();
  const e = { DB, DATA: r2().DATA, INGEST_TOKEN: "t" };
  const post = (b) => worker.fetch(new Request("https://x/ingest", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify(b) }), e);
  const counts = { asked: 3, ok: 1, empty: 0, failed: 0, refused: 2, normal: 1 };
  const t = Date.now();
  assert.equal((await post({ rows: [], counts })).status, 200);
  assert.equal((await post({ rows: [], counts, pause: { since: t, until: t + 86400000, reason: "no-normal-pages" } })).status, 200);
  assert.equal((await post({ rows: [], counts: { asked: "many" }, pause: { until: "soon" } })).status, 200);
  const { health } = await (await worker.fetch(new Request("https://x/status"), e)).json();
  assert.deepEqual(health.sources.box.day, { asked: 6, ok: 2, empty: 0, failed: 0, refused: 4, normal: 2 });
  assert.equal(health.sources.box.share, 0.33);
  assert.match(health.alarm.join(), /^box is refused by Google/);
  assert.equal(stateOf(db)["pause_until"], undefined, "the box's stop is not the Worker's");
});

test("a refusal that is said, after a quiet stop, stays on the steps of days", async () => {
  const { db, DB } = d1();
  const e = { DB, DATA: r2().DATA };
  body = ODD;
  await runOn(e, TEN);
  const one = JSON.parse(stateOf(db)["pause:worker"]);
  status = 429;
  try {
    assert.equal((await runOn(e, one.until + 60000)).asked, 1, "the first 429 is enough");
  } finally { status = 200; }
  const two = JSON.parse(stateOf(db)["pause:worker"]);
  assert.deepEqual([two.until - two.since, two.reason], [86400000, "no-normal-pages"]);
});

test("after three doublings of an hour the first quiet stop is a day, not a week", async () => {
  const { db, DB } = d1();
  const put = db.prepare("INSERT INTO state (k, v) VALUES (?, ?)");
  const ended = TEN - 15 * 3600000;
  put.run("pause_until", String(ended));
  put.run("pause_level", "3");
  put.run("pause:worker", JSON.stringify({ since: ended - 8 * 3600000, until: ended, reason: "http429" }));
  body = ODD;
  await runOn({ DB, DATA: r2().DATA }, TEN);
  const p = JSON.parse(stateOf(db)["pause:worker"]);
  assert.deepEqual([p.until - p.since, p.reason], [86400000, "no-normal-pages"]);
});

test("a stop that cannot be one is not stored, and a broken health file never holds up the fares", async () => {
  const { db, DB } = d1();
  const { files, DATA } = r2();
  const e = { DB, DATA, INGEST_TOKEN: "t" };
  const pause = { since: Date.now(), until: 1e300, reason: "no-normal-pages" };
  const sent = await worker.fetch(new Request("https://x/ingest", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ rows: [], pause }) }), e);
  assert.equal(sent.status, 200);
  assert.equal(stateOf(db)["pause:box"], undefined);
  assert.equal((await worker.fetch(new Request("https://x/status"), e)).status, 200);

  db.prepare("INSERT INTO state (k, v) VALUES ('pause:box', ?)").run(JSON.stringify(pause));
  assert.deepEqual(await publish(e, TEN), { files: 0, queued: 0, rejected: 0, moved: 0 });
  assert.equal(files[HEALTH_KEY], undefined);
  assert.ok(files["data/flights/_index.json"]);
  assert.equal(stateOf(db).published_at, String(TEN));
  assert.equal(stateOf(db).publish_queue, "");
});

test("through publish: the Worker's silence stays an alarm, the box's ends, and a stop of 8 hours is one", async () => {
  const { db, DB } = d1();
  const { files, DATA } = r2();
  const put = db.prepare("INSERT OR REPLACE INTO state (k, v) VALUES (?, ?)");
  const ago = (h) => new Date(TEN - h * 3600000).toISOString().slice(0, 13);
  for (const who of ["worker", "box"]) put.run(`hours:${who}`, JSON.stringify({ [ago(120)]: [100, 95, 0, 0, 5, 95] }));
  await publish({ DB, DATA }, TEN);
  assert.equal(files[HEALTH_KEY].alarm.length, 1);
  assert.match(files[HEALTH_KEY].alarm[0], /^worker has asked nothing since/);
  assert.deepEqual(Object.keys(files[HEALTH_KEY].sources), ["worker"]);

  put.run("hours:worker", JSON.stringify({ [ago(1)]: [100, 95, 0, 0, 5, 95] }));
  for (const [h, said] of [[7, 0], [8, 1]]) {
    put.run("pause:worker", JSON.stringify({ since: TEN - 3600000, until: TEN + (h - 1) * 3600000, reason: "http429" }));
    await publish({ DB, DATA }, TEN);
    assert.equal(files[HEALTH_KEY].alarm.length, said, `${h} hours`);
  }
});

test("switched off on purpose is no alarm", async () => {
  const { db, DB } = d1();
  const { files, DATA } = r2();
  body = ODD;
  const one = await runOn({ DB, DATA }, TEN);
  assert.ok(one.asked > 0 && one.asked <= 20);
  const later = TEN + 40 * 3600000;
  await publish({ DB, DATA }, later);
  assert.match(files[HEALTH_KEY].alarm.join(), /has asked nothing since/);
  await publish({ DB, DATA, LADDER_STOP_GOOGLE_FLIGHTS: "1" }, later);
  assert.deepEqual(files[HEALTH_KEY].alarm, []);
  assert.ok(stateOf(db)["pause:worker"]);
});

const GOOD = () => read("./fixtures/gflights-BRU-BCN-2026-11-18.txt");
/** The first minute from 10:00 on with at least `n` searches of its own. */
const busy = (n) => { for (let t = TEN; ; t += 60000) if (jobsForMinute(flattenRoutes(MANY.routes), {}, t).length >= n) return t; };

test("a minute without one normal page ends after 5, keeps the fares and is asked again; the page is described", async () => {
  const { db, DB } = d1();
  const e = { DB, DATA: r2().DATA, SWEEP_STOP: "runs" };
  const t = busy(8);
  body = "<html><title>Before you continue</title></html>";
  assert.equal((await sweepMinute(e, t)).jobs, 5);
  assert.equal(stateOf(db).pause_until, undefined);
  assert.deepEqual(JSON.parse(stateOf(db).owed), [[t / 60000, t / 60000, 0]], "all of it, the five odd pages too");
  const odd = JSON.parse(stateOf(db).odd_page);
  assert.deepEqual([odd.title, odd.length, odd.data, odd.ofRun], ["Before you continue", body.length, false, "5/5"]);
  body = GOOD();
  for (let i = 1; JSON.parse(stateOf(db).owed).length; i += 1) { assert.ok(i < 10); await sweepMinute(e, t + i * 60000); }
  const wanted = jobsForMinute(flattenRoutes(MANY.routes), {}, t);
  const has = db.prepare("SELECT COUNT(*) AS n FROM fares WHERE origin = ? AND dest = ? AND date = ? AND price IS NOT NULL");
  assert.ok(wanted.every((j) => has.get(j.o, j.d, j.date).n === 1), "every search of the dead minute was made after all");
});

test("the live setting is the strict rule: runs needs the owner's yes", () => {
  assert.match(read("../workers/flight-sweep/wrangler.toml"), /^SWEEP_STOP = "pages"\r?$/m);
});

test("a dead minute counts all its searches as odd pages, the ones it left out too", async () => {
  const t = busy(8);
  const size = jobsForMinute(flattenRoutes(MANY.routes), {}, t).length;
  assert.ok(size < 20, `${size} would stop the sweep`);
  const { db, DB } = d1();
  body = ODD;
  assert.equal((await sweepMinute({ DB, DATA: r2().DATA }, t)).jobs, 5);
  assert.deepEqual(JSON.parse(stateOf(db).pages), { run: size, last: "0".repeat(size) });
});

test("/status describes the last odd page of the run, why it gave nothing, and how much of the run was odd", async () => {
  const { DB } = d1();
  const e = { DB, DATA: r2().DATA, SWEEP_STOP: "runs" };
  const same = globalThis.fetch;
  const seenDates = new Map();
  // One answer a search, whatever it asks twice: a timeout first, then odd pages with a number of their own.
  globalThis.fetch = async (url) => {
    const k = String(url);
    if (!seenDates.has(k)) seenDates.set(k, seenDates.size);
    const i = seenDates.get(k);
    if (i === 0) throw new Error("timeout");
    return Object.defineProperty(new Response(`<title>odd ${i}</title>`), "url", { value: "https://www.google.com/travel/flights" });
  };
  try { assert.equal((await sweepMinute(e, busy(8))).jobs, 6); } finally { globalThis.fetch = same; }
  const { oddPage } = await (await worker.fetch(new Request("https://x/status"), e)).json();
  assert.deepEqual([oddPage.title, oddPage.ofRun, oddPage.data], [`odd ${seenDates.size - 1}`, "5/6", false]);
  assert.ok(oddPage.reason, "the reason is there");
  assert.equal(oddPage.at, new Date(busy(8)).toISOString());
});

test("a minute that had one normal page goes on", async () => {
  const { DB } = d1();
  const t = busy(8);
  let n = 0;
  const same = globalThis.fetch;
  globalThis.fetch = async () => Object.defineProperty(new Response(n++ ? ODD : GOOD()), "url", { value: "https://www.google.com/travel/flights" });
  try { assert.ok((await sweepMinute({ DB, DATA: r2().DATA, SWEEP_STOP: "runs" }, t)).jobs >= 8); } finally { globalThis.fetch = same; }
});

test("the stop rule stays as it was unless SWEEP_STOP says runs: one dead minute of 20 searches is a stop", async () => {
  const t = busy(20);
  body = ODD;
  for (const [stop, paused] of [[undefined, true], ["pages", true], ["runs", false]]) {
    const { db, DB } = d1();
    assert.equal((await sweepMinute({ DB, DATA: r2().DATA, SWEEP_STOP: stop }, t)).jobs, 5);
    assert.equal(stateOf(db).pause_until !== undefined, paused, String(stop));
  }
});

test("by runs: one dead minute in three never stops the sweep, 15 dead ones do, within 75 searches", async () => {
  const { db, DB } = d1();
  const e = { DB, DATA: r2().DATA, SWEEP_STOP: "runs" };
  for (let i = 0; i < 45; i += 1) { body = i % 3 ? GOOD() : ODD; await sweepMinute(e, TEN + i * 60000); }
  assert.equal(stateOf(db).pause_until, undefined);
  assert.equal(stateOf(db).page_low, undefined, "far from the stop");
  body = ODD;
  const end = await runOn(e, TEN + 45 * 60000);
  assert.ok(end.minutes <= 15 && end.asked <= 75, `${end.asked} asked in ${end.minutes} minutes`);
  assert.equal(JSON.parse(stateOf(db)["pause:worker"]).reason, "few-normal-pages");
  assert.deepEqual(JSON.parse(stateOf(db).page_runs), [], "judged afresh after the pause");
  assert.equal(stateOf(db).page_low, undefined, "a stop is a stop, not a near miss");
});

test("by runs: a quarter normal pages or less is a warning in the health file, only with that rule", async () => {
  const t = busy(8);
  for (const [stop, near, alarms] of [["runs", 0.25, 1], ["runs", 0.3, 0], ["pages", 0.25, 0]]) {
    const { db, DB } = d1();
    const { files, DATA } = r2();
    // 14 runs of 10 pages; the last one, all normal, brings the share to about a quarter.
    const n = jobsForMinute(flattenRoutes(MANY.routes), {}, t).length;
    const normal = Math.floor(near * (140 + n)) - n;
    db.prepare("INSERT INTO state (k, v) VALUES ('page_runs', ?)").run(JSON.stringify([[10, normal], ...Array(13).fill([10, 0])]));
    body = GOOD();
    await sweepMinute({ DB, DATA, SWEEP_STOP: stop }, t);
    await publish({ DB, DATA, SWEEP_STOP: stop }, t + 60000);
    assert.equal(files[HEALTH_KEY].alarm.filter((a) => /came close to a stop/.test(a)).length, alarms, `${stop} ${near}`);
  }
});

test("the log of runs is kept three weeks, to compare half and whole pace", async () => {
  const { db, DB } = d1();
  const now = TEN / 60000;
  for (const ago of [20, 22]) db.prepare("INSERT INTO runs (minute, jobs) VALUES (?, 1)").run(now - ago * 1440);
  await publish({ DB, DATA: r2().DATA }, TEN);
  assert.deepEqual(db.prepare("SELECT minute FROM runs").all().map((r) => now - r.minute), [20 * 1440]);
});

// D10 (2026-12-25): the sweep Worker when Google answers without its data, against a real SQLite.
// Run: node --test tests/flightSweepRefusal.test.mjs (continent-app/)
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { d1 } from "./helpers/d1.mjs";
import worker, { HEALTH_KEY, publish, sweepMinute } from "../workers/flight-sweep/src/index.mjs";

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
  assert.equal(first.asked, 20, "not one search more");
  assert.ok(db.prepare("SELECT price, checked FROM fares").all().every((r) => r.price === 87 && r.checked === 1), "no fare is touched");
  const one = JSON.parse(stateOf(db)["pause:worker"]);
  assert.deepEqual([one.reason, one.until - one.since], ["no-normal-pages", 3600000]);
  await publish(e, one.since + 60000);
  assert.deepEqual(files[HEALTH_KEY].alarm, [], "an hour is no alarm yet");
  assert.deepEqual(files[HEALTH_KEY].sources.worker.hours, { [new Date(TEN).toISOString().slice(0, 13)]: { asked: 20, ok: 0, empty: 0, failed: 0, refused: 20, normal: 0 } });
  assert.deepEqual({ ...db.prepare("SELECT SUM(jobs) AS jobs, SUM(failed) AS failed, SUM(blocked) AS blocked FROM runs").get() }, { jobs: 20, failed: 0, blocked: 20 }, "what /status adds up as lastHour");

  const second = await runOn(e, one.until + 60000);
  assert.equal(second.asked, 20);
  const two = JSON.parse(stateOf(db)["pause:worker"]);
  assert.equal(two.until - two.since, 86400000);
  await publish(e, two.since + 60000);
  assert.equal(files[HEALTH_KEY].alarm.length, 1);
  assert.match(files[HEALTH_KEY].alarm[0], /^worker is refused by Google \(no-normal-pages\)/);
  assert.deepEqual(files[HEALTH_KEY].sources.worker.day, { asked: 40, ok: 0, empty: 0, failed: 0, refused: 40, normal: 0 });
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
  assert.equal(one.asked, 20);
  const later = TEN + 40 * 3600000;
  await publish({ DB, DATA }, later);
  assert.match(files[HEALTH_KEY].alarm.join(), /has asked nothing since/);
  await publish({ DB, DATA, LADDER_STOP_GOOGLE_FLIGHTS: "1" }, later);
  assert.deepEqual(files[HEALTH_KEY].alarm, []);
  assert.ok(stateOf(db)["pause:worker"]);
});

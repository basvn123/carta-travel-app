// T513: one Google Flights search through the vendored fli-js, read from a
// saved results page (the ds:1 data script only), so it runs offline.
// Run: npm test (continent-app/)
import test, { before, after, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { searchDay, blockReason, googleLink, provenNone } from "../workers/shared/flightSearch.mjs";

const page = readFileSync(new URL("./fixtures/gflights-BRU-BCN-2026-11-18.txt", import.meta.url), "utf8");
// fli refuses a past travel date, and the saved page is of 2026-11-18: the
// clock stands a week before it so the fixture never ages out (G12, D10).
before(() => mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-11T12:00:00Z") }));
after(() => mock.timers.reset());
const serve = (body, status = 200, url = "https://www.google.com/travel/flights") =>
  async () => Object.defineProperty(new Response(body, { status }), "url", { value: url });

test("a saved page gives every flight of the day, cheapest first", async () => {
  const r = await searchDay({ from: "BRU", to: "BCN", date: "2026-11-18", fetchImpl: serve(page) });
  assert.equal(r.ok, true);
  assert.ok(r.flights.length >= 5);
  const [first] = r.flights;
  assert.deepEqual(
    { price: first.price, airline: first.airline, dep: first.dep, arr: first.arr, stops: first.stops },
    { price: 87, airline: "VY", dep: "21:55", arr: "23:59", stops: 0 },
  );
  assert.equal(first.airlineName, "Vueling");
  for (let i = 1; i < r.flights.length; i++) assert.ok(r.flights[i].price >= r.flights[i - 1].price);
  assert.ok(r.flights.some((f) => f.stops > 0 && f.via.length === f.stops));
  assert.match(r.link, /^https:\/\/www\.google\.com\/travel\/flights\?q=/);
});

test("a refusal is reported as blocked, never as no flights", async () => {
  const sorry = await searchDay({
    from: "BRU", to: "BCN", date: "2026-11-18",
    fetchImpl: serve("<html>Our systems have detected unusual traffic</html>", 200),
  });
  assert.equal(sorry.ok, false);
  assert.equal(sorry.blocked, true);
  const limited = await searchDay({ from: "BRU", to: "BCN", date: "2026-11-18", fetchImpl: serve("", 429) });
  assert.equal(limited.blocked, true);
});

const saved = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

test("a day Google itself says has no flight, with nowhere to change, is a none with the other days it offers (l9)", async () => {
  // Read in a browser on 2026-12-24: no flight that day, 10 July from 53 euro.
  const r = await searchDay({ from: "CRA", to: "CRL", date: "2027-07-11", fetchImpl: serve(saved("gflights-none-CRA-CRL-2027-07-11.txt")) });
  assert.equal(r.ok, true);
  assert.deepEqual(r.flights, []);
  assert.ok(r.none.days.some((d) => d.date === "2027-07-10" && d.price > 0));
});

test("an empty page is never a none while a change of planes is possible, with or without Google's block (l9)", async () => {
  // The browser showed 2 flights (from 223) and 12 flights (from 87) on these days.
  for (const [name, from, to, date] of [
    ["gflights-unread-MAD-AOI-2027-06-18.txt", "MAD", "AOI", "2027-06-18"],
    ["gflights-failed-BRU-NCL-2027-04-17.txt", "BRU", "NCL", "2027-04-17"],
  ]) {
    const body = saved(name);
    assert.equal(provenNone(body), null, name);
    const r = await searchDay({ from, to, date, fetchImpl: serve(body) });
    assert.deepEqual([r.ok, r.blocked, r.reason], [false, false, "connections-unread"], name);
    // The find tier asks for direct flights only: "none direct" is an answer, not a "no flight".
    const direct = await searchDay({ from, to, date, directOnly: true, fetchImpl: serve(body) });
    assert.deepEqual([direct.ok, direct.flights.length, direct.none], [true, 0, null], name);
  }
});

test("a list Google has not finished says so (l9)", async () => {
  const q = { from: "BRU", to: "BCN", date: "2026-11-18" };
  assert.equal((await searchDay({ ...q, fetchImpl: serve(page) })).partial, undefined);
  const DS = /(AF_initDataCallback\(\{key:\s*'ds:1'[\s\S]*?data:)([\s\S]*?)(,\s*sideChannel:)/;
  const half = page.replace(DS, (_, a, d, z) => { const x = JSON.parse(d); x[20] = 1; return `${a}${JSON.stringify(x)}${z}`; });
  const r = await searchDay({ ...q, fetchImpl: serve(half) });
  assert.equal(r.partial, true);
  assert.ok(r.flights.length > 0, "its flights are real and stay");
  // The sweep stores prices, so for the sweep it is a failed check.
  const swept = await searchDay({ ...q, whole: true, fetchImpl: serve(half) });
  assert.deepEqual([swept.ok, swept.blocked, swept.reason], [false, false, "unfinished"]);
  // Looking for a new route stores no price: a direct flight on such a list is one, and the pair is not asked again for months.
  assert.ok((await searchDay({ ...q, directOnly: true, fetchImpl: serve(half) })).flights.length > 0);
  for (const [file, ask] of [["flight-sweep/src/index.mjs", "whole: j.tier !== 'find'"], ["late-sweep/run.mjs", "whole: !j.direct"]]) assert.ok(readFileSync(new URL(`../workers/${file}`, import.meta.url), "utf8").includes(ask), file);
  assert.equal((await searchDay({ ...q, whole: true, fetchImpl: serve(page) })).ok, true);
});

test("a fare on separate tickets is never a plain fare, only a mark (l9)", async () => {
  const q = { from: "BRU", to: "BCN", date: "2026-11-18" };
  const DS = /(AF_initDataCallback\(\{key:\s*'ds:1'[\s\S]*?data:)([\s\S]*?)(,\s*sideChannel:)/;
  // The page's cheapest flight (87 euro), turned into a self transfer as Google marks one.
  const marked = page.replace(DS, (_, a, d, z) => {
    const x = JSON.parse(d);
    for (const i of [2, 3]) for (const r of x[i]?.[0] || []) if (r[1]?.[0]?.[1] === 87) r[0][26] = [1];
    return `${a}${JSON.stringify(x)}${z}`;
  });
  const plain = await searchDay({ ...q, fetchImpl: serve(page) });
  const r = await searchDay({ ...q, fetchImpl: serve(marked) });
  assert.equal(plain.selfTransfer, undefined);
  assert.equal(r.selfTransfer, 87);
  assert.ok(r.flights[0].price > 87);
  // D10: a price is Google's data, so such a page is a normal one, also without the session id.
  const only = page.replace(DS, (_, a, d, z) => {
    const x = JSON.parse(d);
    for (const i of [2, 3]) for (const row of x[i]?.[0] || []) row[0][26] = [1];
    x[0][4] = null;
    return `${a}${JSON.stringify(x)}${z}`;
  });
  const own = await searchDay({ ...q, fetchImpl: serve(only) });
  assert.deepEqual([own.ok, own.reason, own.normal], [false, "self-transfer-only", true]);
});

test("block reasons", () => {
  assert.equal(blockReason(429, "https://www.google.com/x", ""), "http429");
  assert.equal(blockReason(200, "https://www.google.com/sorry/index", ""), "sorry");
  assert.equal(blockReason(200, "https://consent.google.com/m", "ds:1"), "consent");
  assert.equal(blockReason(200, "https://www.google.com/travel/flights", "no data"), "empty");
  // A normal page mentions reCAPTCHA in its scripts; that alone is not a block.
  assert.equal(blockReason(200, "https://www.google.com/travel/flights", "recaptcha ds:1"), null);
});

test("bad queries never reach Google", async () => {
  let called = false;
  const spy = async () => { called = true; return new Response(page); };
  for (const q of [
    { from: "BRU", to: "BRU", date: "2026-11-18" },
    { from: "bru", to: "BCN", date: "2026-11-18" },
    { from: "BRU", to: "BCN", date: "18-11-2026" },
  ]) {
    const r = await searchDay({ ...q, fetchImpl: spy });
    assert.equal(r.ok, false);
    assert.equal(r.blocked, false);
  }
  assert.equal(called, false);
});

test("the booking link names the route and the day", () => {
  assert.equal(
    googleLink("CRL", "BGY", "2026-11-18"),
    "https://www.google.com/travel/flights?q=Flights%20from%20CRL%20to%20BGY%20on%202026-11-18%20one%20way&curr=EUR&hl=en",
  );
});

test("an unfinished empty page, or one without its filters, proves no empty day", async () => {
  const body = saved("gflights-none-CRA-CRL-2027-07-11.txt");
  const alter = (fn) => {
    const at = /AF_initDataCallback\(\{key:\s*'ds:1'[\s\S]*?data:/.exec(body);
    const from = at.index + at[0].length;
    const to = body.indexOf(", sideChannel:", from);
    const data = JSON.parse(body.slice(from, to));
    fn(data);
    return body.slice(0, from) + JSON.stringify(data) + body.slice(to);
  };
  assert.ok(provenNone(alter(() => {})), "the page as saved is proof");
  const day = { from: "CRA", to: "CRL", date: "2027-07-11" };
  const half = await searchDay({ ...day, fetchImpl: serve(alter((d) => { d[20] = 1; })) });
  assert.deepEqual([half.ok, half.reason], [false, "unfinished"]);
  const bare = await searchDay({ ...day, fetchImpl: serve(alter((d) => { d[7] = null; })) });
  assert.equal(bare.ok, false);
});

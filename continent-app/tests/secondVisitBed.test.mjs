// B-17: a trip that ends in the town it began in has two beds there. The price typed at the second visit used to land on
// the first, which then lost its own. Run: node --test tests/secondVisitBed.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";
import { moveOwnStays } from "../src/lib/plan/ownStays.js";

const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent", optimizeDeps: { noDiscovery: true } });
test.after(() => vite.close());

test("the price field of the second visit writes that visit's own bed", async () => {
  const { bookRows } = await vite.ssrLoadModule("/src/planner/trip/ReadyToBook.jsx");
  const stop = (id, arriveDate, departDate) => ({ destinationId: id, dest: { city: id, country: "Spain", iso2: "ES" }, nights: 2, arriveDate, departDate });
  const typed = [];
  const rows = bookRows({
    tripStart: "2027-03-06", tripEnd: "2027-03-12", flight: { driving: true }, party: { adults: 2 },
    stopDetails: [stop("BCN", "2027-03-06", "2027-03-08"), stop("VLC", "2027-03-08", "2027-03-10"), stop("BCN", "2027-03-10", "2027-03-12")],
    book: { onOwnStay: (key, n) => typed.push([key, n]) },
  }, { t: (k) => k, lang: "en", airlines: null });
  const beds = rows.filter((r) => r.key.startsWith("stay-"));
  beds.forEach((r, i) => r.paid.props.onChange(400 + i));
  assert.deepEqual(typed, [["BCN", 400], ["VLC", 401], ["BCN#2", 402]]);
});

test("D10: a stop priced at another kind than the one asked for names that kind, and still searches for the asked one", async () => {
  const { bookRows } = await vite.ssrLoadModule("/src/planner/trip/ReadyToBook.jsx");
  const berlin = { destinationId: "BER", dest: { city: "Berlin", country: "Germany", iso2: "DE" }, nights: 3, arriveDate: "2027-03-06", departDate: "2027-03-09" };
  const bed = (tier) => ({ accomTotal: 381, day: { lines: [{ key: "bed", basis: { tier, tierAsked: "home", tierFallback: tier !== "home" } }] } });
  // One stop and no flight: the stay is the only row.
  const row = (sc) => bookRows({
    tripStart: "2027-03-06", tripEnd: "2027-03-09", flight: { driving: true }, party: { adults: 2 },
    stopDetails: [berlin], stayCosts: [sc], stayTier: "home",
  }, { t: (k) => k, lang: "en", airlines: null })[0];
  const four = row(bed("hotel4"));
  assert.match(four.sub, /^stay\.hotel4/);
  assert.equal(four.pass.what, "stay.hotel4");
  assert.equal(four.link.href, row(bed("home")).link.href, "the link looks for the entire place that was asked for");
  assert.match(row(bed("home")).sub, /^stay\.home/);
  assert.match(row({ ...bed("hotel4"), ownAccom: true }).sub, /^trip\.sum\.ownStay/, "an own stay keeps its own name");
  const page = readFileSync(new URL("../src/planner/TripItinerary.jsx", import.meta.url), "utf8");
  assert.match(page, /const pricedAt = bedFallback\(sc\?\.day\)\?\.tier;/);
  assert.match(page, /: pricedAt \? t\(`stay\.\$\{pricedAt\}`\)/);
  assert.match(page, /const kind = stayKind;/);
});

test("the trip's own bed field uses the same key", () => {
  const src = readFileSync(new URL("../src/planner/TripItinerary.jsx", import.meta.url), "utf8");
  assert.match(src, /const bedKeys = ownStayKeys\(stopDetails\.map\(\(s\) => s\.destinationId\)\);/);
  assert.match(src, /onChange=\{\(n\) => onOwnStay\(bedKeys\[i\], n\)\}/);
  assert.doesNotMatch(src, /onOwnStay\(s\.destinationId/);
});

test("R8: a price goes where its visit goes, and with it when it goes", () => {
  const before = ["BCN", "VLC", "BCN"];
  const own = { BCN: 400, VLC: 90, "BCN#2": 250 };
  const to = (...from) => moveOwnStays(own, before, from.map((f) => (typeof f === "number" ? { id: before[f], from: f } : { id: f, from: -1 })));
  assert.deepEqual(to(1, 2), { VLC: 90, BCN: 250 }, "the first Barcelona is taken off");
  assert.deepEqual(to(0, 1), { BCN: 400, VLC: 90 }, "the second one is");
  assert.deepEqual(to(2, 1, 0), { BCN: 250, VLC: 90, "BCN#2": 400 }, "the two change places");
  assert.deepEqual(to("SEV", 1, 2), { VLC: 90, BCN: 250 }, "another town in place of the first");
  assert.deepEqual(to(0, 1, 2), own);
  assert.deepEqual(moveOwnStays({ "BCN#2": 250 }, before, [{ id: "BCN", from: 2 }]), { BCN: 250 }, "only the second had a price");
  const none = {};
  assert.equal(moveOwnStays(none, before, []), none);
});

test("R8: in the planner every change of the route takes the prices along", () => {
  const src = readFileSync(new URL("../src/hooks/useTripPlanner.js", import.meta.url), "utf8");
  for (const name of ["removeStop", "moveStop", "swapStop", "reorderStop", "optimizeRoute", "applyCheaperOrder"]) {
    const at = src.indexOf(`const ${name} = useCallback(`);
    const body = src.slice(at, src.indexOf("\n  }, [", at));
    assert.match(body, /changeRoute\(\(prev\) =>/, name);
    assert.doesNotMatch(body, /setStops\(/, name);
  }
});

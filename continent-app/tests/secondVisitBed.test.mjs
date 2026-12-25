// B-17: a trip that ends in the town it began in has two beds there. The price typed at the second visit used to land on
// the first, which then lost its own. Run: node --test tests/secondVisitBed.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "vite";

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

test("the trip's own bed field uses the same key", () => {
  const src = readFileSync(new URL("../src/planner/TripItinerary.jsx", import.meta.url), "utf8");
  assert.match(src, /const bedKeys = ownStayKeys\(stopDetails\.map\(\(s\) => s\.destinationId\)\);/);
  assert.match(src, /onChange=\{\(n\) => onOwnStay\(bedKeys\[i\], n\)\}/);
  assert.doesNotMatch(src, /onOwnStay\(s\.destinationId/);
});

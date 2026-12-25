// A region page opened from a link survives a reload (orchestrator, 2026-12-24): the address keeps
// #region= while the page is open, through the state writer, and drops it when the page closes.
// Run: node --test tests/regionReload.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { persistState } from "../src/lib/urlState.js";

/** One browser tab: its address and history step outlive a reload, the modules do not. */
function tab(url, state = null) {
  const t = { url, state, backs: 0 };
  globalThis.window = {
    location: {
      pathname: "/nl/",
      get search() { const q = t.url.split("#")[0]; return q.includes("?") ? q.slice(q.indexOf("?")) : ""; },
      get hash() { return t.url.includes("#") ? t.url.slice(t.url.indexOf("#")) : ""; },
    },
    history: { get state() { return t.state; }, replaceState: (s, _t, u) => { t.state = s; t.url = u; }, back: () => { t.backs += 1; } },
    localStorage: { setItem: () => {}, getItem: () => null },
  };
  return t;
}
let loads = 0;
const load = () => import(`../src/lib/regions.js?load=${loads += 1}`); // a fresh module, as a reload gives

for (const [name, hash, left] of [["alone", "#region=COAST:ES-LUZ-CADIZ", ""], ["over a country page", "#country=ES&region=COAST:ES-LUZ-CADIZ", "#country=ES"]]) {
  test(`open, reload, reload, close: a region ${name}`, async () => {
    const t = tab(`/nl/${hash}`);
    try {
      let regions;
      for (const step of ["open", "reload", "reload again"]) {
        regions = await load();
        assert.deepEqual(regions.readRegionFromUrl(), { id: "COAST:ES-LUZ-CADIZ" }, step);
        assert.deepEqual(regions.readRegionFromUrl(), { id: "COAST:ES-LUZ-CADIZ" }, "StrictMode reads twice");
        persistState({ choices: { group_size: 2 } });
        assert.ok(t.url.endsWith(hash), `${step}: ${t.url}`);
      }
      regions.closeRegionAddress("COAST:ES-LUZ-CADIZ");
      assert.equal(t.url.includes("#") ? t.url.slice(t.url.indexOf("#")) : "", left);
      assert.equal((await load()).readRegionFromUrl(), null, "a reload after closing opens nothing");
      assert.equal(t.backs, 0);
    } finally { delete globalThis.window; }
  });
}

test("a region opened inside the app closes by stepping back over its own entry, also after a reload", async () => {
  const id = "COAST:ES-LUZ-CADIZ";
  const t = tab(`/nl/?g=2#region=${id}`, { cartaRegion: id });
  try {
    const { closeRegionAddress } = await load();
    closeRegionAddress(id);
    assert.deepEqual([t.backs, t.url], [1, `/nl/?g=2#region=${id}`]);
    closeRegionAddress(id, true);
    assert.deepEqual([t.backs, t.url], [1, "/nl/?g=2"], "left for another surface: the entry stays, its address does not name the region");
  } finally { delete globalThis.window; }
});

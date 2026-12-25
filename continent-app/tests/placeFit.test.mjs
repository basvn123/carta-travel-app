// The new For you order and match percent (engine E6, lib/placeFit.js, ROADMAP G4). Run: npm test
// Two promises: with the flag at old nothing changes, whatever a caller passes;
// with it at new the order, the percent and the reasons tell one story.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fit, forYou, matchPoints, qualityOf, sortForYou, MATCH } from "../src/lib/match.js";
import { barValue, chanceOf, evidence, inSeason, orderOf } from "../src/lib/placeFit.js";
import { withFlags } from "../src/lib/flags.js";
import { exploreRow, useExploreCatalog } from "../src/hooks/useExploreCatalog.js";
import { shownAvoidHeat } from "../src/lib/heatRisk.js";

const NEW = (fn) => withFlags({ E6: "new" }, fn);
const OLD = (fn) => withFlags({ E6: "old" }, fn);
const place = (id, { score = 7, likes = {}, categories = [], fame = 100, ...taste } = {}) => ({
  id,
  categories,
  rating: { score, fame },
  taste: {
    likes: Object.fromEntries(Object.entries(likes).map(([k, v]) => [k, [v, null]])),
    size: "town",
    crowd_by_month: Array(12).fill(1),
    car_need: false,
    tmax_by_month: [5, 7, 11, 15, 20, 25, 28, 28, 23, 17, 10, 6],
    ...taste,
  },
});
const pct = (p, taste, month = 7) => NEW(() => fit(taste, p.taste, month, { place: p })).pct;

test("E6 old: passing the place changes nothing, and For you is Q + lambda (F - 0.5)", () => {
  const taste = { likes: ["beach", "food"], size: "town", quiet: "quiet", noCar: true };
  for (const p of [place("a", { likes: { beach: 0.9, food: 0.4 }, categories: ["party"] }), place("b", { likes: { beach: 0.2 }, car_need: true, crowd_by_month: Array(12).fill(3) })]) {
    OLD(() => {
      const f = fit(taste, p.taste, 7);
      assert.deepEqual(fit(taste, p.taste, 7, { place: p }), f);
      assert.equal("order" in f, false);
      assert.equal(forYou(p, taste, 7), qualityOf(p, 7) + MATCH.lambda * (f.F - 0.5));
    });
  }
});

test("E6 new without the place falls back to the old answer, so a caller that was missed does not break", () => {
  const p = place("a", { likes: { beach: 0.9 } });
  assert.deepEqual(NEW(() => fit({ likes: ["beach"] }, p.taste, 7)), OLD(() => fit({ likes: ["beach"] }, p.taste, 7)));
});

test("the percent never rises down the list", () => {
  const list = [];
  for (let i = 0; i < 60; i++) list.push(place(`p${i}`, { score: 4 + (i % 13) / 3, likes: { beach: (i * 7 % 11) / 10, food: (i * 5 % 9) / 9 }, categories: i % 3 ? [] : ["beach"] }));
  const taste = { likes: ["beach", "food"], size: "town" };
  NEW(() => {
    const seen = sortForYou(list, taste, 7).map((p) => fit(taste, p.taste, 7, { place: p }).pct);
    assert.equal(seen.length, 60);
    for (let i = 1; i < seen.length; i++) assert.ok(seen[i] <= seen[i - 1], `${seen[i - 1]} then ${seen[i]}`);
  });
  assert.ok(chanceOf(0) < 0.01 && chanceOf(1) > 0.95);
  assert.ok(orderOf(0.8, 7) > orderOf(0.7, 7) && orderOf(0.8, 8) > orderOf(0.8, 7));
});

test("a like nobody measured counts low: under a measured one, over a measured none", () => {
  const taste = { likes: ["food"] };
  const good = pct(place("g", { likes: { food: 0.9 } }), taste);
  const unknown = pct(place("u"), taste);
  const none = pct(place("n", { likes: { food: 0 } }), taste);
  assert.ok(good > unknown && unknown > none, `${good} ${unknown} ${none}`);
});

test("an Alpine village with measured skiing counts without the skiing tag", () => {
  const likes = { ski: 0.99 };
  assert.ok(evidence(place("zermatt", { likes, categories: ["alps"] }), "ski") > evidence(place("elsewhere", { likes }), "ski"));
});

test("the list and the percent use one order figure, heat included", () => {
  const p = place("p", { likes: { beach: 0.9 }, categories: ["beach"], tmax_by_month: Array(12).fill(34) });
  const taste = { likes: ["beach"], quiet: "quiet" };
  NEW(() => {
    const cool = forYou(p, taste, 7);
    const hot = forYou(p, taste, 7, { avoidHeat: true });
    assert.equal(cool, 10 * fit(taste, p.taste, 7, { place: p }).order);
    assert.equal(hot, 10 * fit(taste, p.taste, 7, { place: p, avoidHeat: true }).order);
    assert.ok(hot < cool);
    assert.equal(forYou({ ...p, taste: null }, taste, 7), null);
  });
});

test("a tie goes to the better known place under E6, and stays in file order without it", () => {
  const list = [place("small", { fame: 10 }), place("big", { fame: 900 })];
  assert.deepEqual(NEW(() => sortForYou(list, { likes: ["beach"] }, 7)).map((p) => p.id), ["big", "small"]);
  assert.deepEqual(OLD(() => sortForYou(list, { likes: ["beach"] }, 7)).map((p) => p.id), ["small", "big"]);
});

test("two wishes about as rare: half met on both beats one met and one missed", () => {
  const taste = { likes: ["beach", "food"] };
  const both = place("both", { likes: { beach: 0.5, food: 0.75 }, categories: ["coast"] });
  const one = place("one", { likes: { beach: 1, food: 0 }, categories: ["beach"] });
  assert.ok(pct(both, taste) > pct(one, taste));
});

test("the rarer wish weighs more: skiing without the culture beats culture without the skiing", () => {
  const taste = { likes: ["ski", "culture"] };
  const ski = place("ski", { likes: { ski: 1, culture: 0 }, categories: ["skiing"] });
  const art = place("art", { likes: { ski: 0, culture: 1 }, categories: ["art"] });
  assert.ok(pct(ski, taste, 2) > pct(art, taste, 2));
});

test("a lake's islet is no island to hop to, a sea island with a lake is", () => {
  const bled = place("bled", { likes: { islands: 0.96 }, categories: ["lake"] });
  const sea = place("sea", { likes: { islands: 0.96 }, categories: ["lake", "beach"] });
  assert.equal(evidence(bled, "islands"), 0);
  assert.equal(evidence(sea, "islands"), 1);
  assert.equal(barValue(bled, "islands"), 0);
});

test("a cycling value of 0 is a missing route, not a place without cycling", () => {
  assert.equal(evidence(place("melk", { likes: { cycling: 0 } }), "cycling"), evidence(place("x"), "cycling"));
  assert.equal(barValue(place("melk", { likes: { cycling: 0 } }), "cycling"), null);
});

test("no bar where the tags and the profile disagree", () => {
  assert.equal(barValue(place("m", { likes: { beach: 0 }, categories: ["beach"] }), "beach"), null);
  assert.equal(barValue(place("m", { likes: { beach: 0 } }), "beach"), 0);
});

test("season: no skiing in July, no beach in January, a bath house in any month", () => {
  const p = place("p");
  assert.equal(inSeason(p, "ski", 7), 0);
  assert.equal(inSeason(p, "ski", 2), 1);
  assert.equal(inSeason(p, "beach", 1), 0);
  assert.equal(inSeason(p, "beach", 7), 1);
  assert.equal(inSeason(p, "wellness", 1), 1);
  assert.equal(inSeason(p, "beach", null), 1);
});

test("the answers after the likes: car, crowds, size, party towns for a family, a tight budget", () => {
  const likes = { beach: 0.9 };
  const base = place("base", { likes, categories: ["beach"] });
  assert.ok(pct(place("car", { likes, categories: ["beach"], car_need: true }), { likes: ["beach"], noCar: true }) < pct(base, { likes: ["beach"], noCar: true }));
  assert.ok(pct(place("full", { likes, categories: ["beach"], crowd_by_month: Array(12).fill(3) }), { likes: ["beach"], quiet: "quiet" }) < pct(base, { likes: ["beach"], quiet: "quiet" }));
  assert.ok(pct(place("metro", { likes, categories: ["beach"], size: "metro" }), { likes: ["beach"], size: "village" }) < pct(base, { likes: ["beach"], size: "village" }));
  const loud = place("loud", { likes, categories: ["beach", "party"] });
  assert.ok(pct(loud, { likes: ["beach"], party: "family" }) < pct(base, { likes: ["beach"], party: "family" }));
  const dear = { ...base, costs: { meal_mid_eur: 60 } };
  const cheap = { ...base, costs: { meal_mid_eur: 15 } };
  assert.ok(pct(dear, { likes: ["beach"], lifestyle: "backpacker" }) < pct(cheap, { likes: ["beach"], lifestyle: "backpacker" }));
});

test("no sum of points for a chance on a curve, and no match for an unrated place", () => {
  const p = place("p", { likes: { beach: 0.9 } });
  NEW(() => {
    assert.equal(matchPoints(fit({ likes: ["beach"] }, p.taste, 7, { place: p })), null);
    assert.equal(fit({ likes: ["beach"] }, p.taste, 7, { place: { ...p, rating: {} } }), null);
    assert.equal(fit({ party: "couple" }, p.taste, 7, { place: p }), null);
  });
});

test("an Explore row gives the percent and the order of its full record, for a taste with every answer set", () => {
  const record = (meal) => ({
    ...place("x", { likes: { beach: 0.9, food: 0.6, cycling: 0, islands: 0.8 }, categories: ["beach", "party"], car_need: true, crowd_by_month: Array(12).fill(2) }),
    tier: "gem", city: "X", country: "X", iso2: "XX", lat: 1, lon: 1, costs: { meal_mid_eur: meal },
  });
  const taste = { likes: ["beach", "food", "cycling", "islands", "hidden"], size: "village", quiet: "quiet", noCar: true, party: "family" };
  const read = (p, lifestyle, avoidHeat) => {
    const f = NEW(() => fit({ ...taste, lifestyle }, p.taste, 8, { place: p, avoidHeat }));
    return [f.pct, f.order];
  };
  for (const meal of [15, 60]) {
    for (const lifestyle of ["backpacker", "budget", "standard"]) for (const avoidHeat of [false, true]) {
      assert.deepEqual(read(exploreRow("x", record(meal)), lifestyle, avoidHeat), read(record(meal), lifestyle, avoidHeat), `${lifestyle}, a meal of ${meal}`);
    }
  }
  // The meal counts here, so a row that loses it cannot pass above.
  assert.notDeepEqual(read(record(15), "backpacker", false), read(record(60), "backpacker", false));
});

// The card as the app draws it (vite, no browser).
const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent", optimizeDeps: { noDiscovery: true } });
test.after(() => vite.close());

test("avoid heat counts the same on the card, in the For you order and in the Strong match filter, once E5 is new", async () => {
  const mod = {};
  for (const p of ["/src/lib/flags.js", "/src/i18n/index.jsx", "/src/lib/firstRunContext.js", "/src/components/SettingsLine.jsx", "/src/browse/WhyItMatches.jsx"]) Object.assign(mod, await vite.ssrLoadModule(p));
  const E = React.createElement;
  const taste = { likes: ["beach"] };
  const settings = { avoid: ["heat"] };
  // Alike but for the heat; the hot one is better known, so it leads until the heat counts.
  const town = (id, tmax, fame) => ({ ...place(id, { likes: { beach: 0.9 }, categories: ["beach"], score: 9, fame, tmax_by_month: Array(12).fill(tmax) }), city: id, country: "X", iso2: "XX", lat: 1, lon: 1 });
  const destinations = { hot: town("hot", 34, 900), mild: town("mild", 28, 100) };
  const { hot } = destinations;
  const card = (flags) => mod.withFlags(flags, () => {
    const html = renderToStaticMarkup(E(mod.I18nProvider, null, E(mod.FirstRunContext.Provider, { value: { choices: { taste } } },
      E(mod.SettingsContext.Provider, { value: settings }, E(mod.MatchLine, { place: exploreRow("hot", hot), month: 7 })))));
    return Number(/data-match="(\d+)"/.exec(html)?.[1]);
  });
  const order = (flags) => withFlags(flags, () => {
    let rows;
    const Probe = () => {
      rows = useExploreCatalog({ data: { destinations }, tripKinds: [], countryFilter: [], sortKey: "foryou", indices: new Map(), taste, month: 7, avoidHeat: shownAvoidHeat(settings) }).rows;
      return null;
    };
    renderToStaticMarkup(E(Probe));
    return rows.map((p) => p.id);
  });
  // What useExploreRows.js hands the Strong match filter.
  const filter = (flags) => withFlags(flags, () => fit(taste, hot.taste, 7, { avoidHeat: shownAvoidHeat(settings), place: exploreRow("hot", hot) }).pct);
  for (const E6 of ["old", "new"]) {
    const [was, is] = [{ E5: "old", E6 }, { E5: "new", E6 }];
    assert.equal(card(is), filter(is), `E6 ${E6}: the card and the filter`);
    assert.ok(card(is) < card(was), `E6 ${E6}: the heat counts`);
    assert.equal(card(was), withFlags(was, () => fit(taste, hot.taste, 7, { place: hot }).pct), `E6 ${E6}: E5 old leaves the card alone`);
    assert.deepEqual(order(was), ["hot", "mild"], `E6 ${E6}`);
    assert.deepEqual(order(is), ["mild", "hot"], `E6 ${E6}`);
  }
});

test("every reader of the percent passes the place and the heat answer", () => {
  for (const f of ["browse/WhyItMatches.jsx", "browse/explore/useExploreRows.js", "lib/recommend/reasons.js", "lib/ask/rank.js"]) {
    const src = readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
    const calls = src.split("\n").filter((l) => /(^|[^\w.])fit\(/.test(l) && !/^\s*(\*|\/\/)/.test(l));
    assert.ok(calls.length, f);
    for (const line of calls) assert.match(line, /avoidHeat.*place/, `${f}: ${line.trim()}`);
  }
});

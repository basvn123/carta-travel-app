// K1 (Explore's final round, lane C): how the guide reads a question and
// words its answer. Every question the app itself suggests must be read right
// in all six languages: a nudge the guide cannot answer is a broken promise.
// Run: npm test (continent-app/).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { buildAskVocab } from "../src/lib/ask/intent.js";
import { goesOn, readQuestion } from "../src/lib/ask/read.js";
import { asksClimb, findNamed, isReadWord, readKind, sizeWord, tailsOf } from "../src/lib/ask/kinds.js";
import { countLine, followUps, joinIntents, refines, shapeOf, tripLine, versusLine, whenLine } from "../src/lib/ask/view.js";

const LANGS = ["nl", "en", "de", "fr", "es", "it"];
const pub = (p) => new URL(`../public/${p}`, import.meta.url);
const HAVE = existsSync(pub("app_data.json")) && existsSync(pub("search/guided.json")) && existsSync(pub("search_index.json"));
const json = (p) => JSON.parse(readFileSync(pub(p), "utf8"));
const AT = Date.parse("2026-12-23T12:00:00Z");

async function words(lang) {
  const cat = (await import(`../src/i18n/${lang}.js`))[lang];
  return (k, v = {}) => String(cat[k] ?? k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? `{${x}}`);
}
const ctxOf = (t, lang) => ({
  t, lang, number: (n) => n.toLocaleString(lang), money: (v) => `EUR ${v}`,
  monthName: (m) => new Intl.DateTimeFormat(lang, { month: "long" }).format(new Date(2026, m - 1, 15)),
  countryName: (c) => c, areaName: (a) => a, placeName: (p) => p,
});

test("every question the guide suggests is read right, in six languages", { skip: !HAVE }, async () => {
  const data = json("app_data.json");
  const rows = Array.isArray(data.destinations) ? data.destinations : Object.values(data.destinations);
  const lexicon = existsSync(pub("search/ask/lexicon.json")) ? json("search/ask/lexicon.json") : null;
  const base = { guided: json("search/guided.json"), rows, index: json("search_index.json"), lexicon,
    countries: [...new Map(rows.map((p) => [p.iso2, p.country])).entries()] };
  for (const lang of LANGS) {
    const t = await words(lang);
    const vocab = buildAskVocab({ t: (k) => k, lang, ...base });
    const read = (q, more = {}) => readQuestion({ q, at: AT, ...more }, { vocab, lang });
    const kind = (key, id, on = []) => {
      const r = read(t(`askv.q.${key}`));
      assert.equal(r.kind?.kind, id, `${lang} ${key}: ${JSON.stringify(r.outside || r.shape)}`);
      for (const o of on) assert.ok(r.kind.state.on.includes(o), `${lang} ${key} sets ${o}`);
      return r.kind.state;
    };
    const sea = kind("sea", "beaches");
    assert.equal(sea.m, 10, lang);
    assert.deepEqual(sea.r.t, [22, null], lang);
    kind("trails", "trails", ["loop", "waterfall"]);
    assert.equal(kind("lakes", "lakes", ["swimming"]).m, 6, lang);
    assert.deepEqual(kind("rides", "cycling", ["calm"]).cc, ["DE"], lang);
    assert.ok(asksClimb(t("askv.q.peak")), `${lang} peak`);
    assert.equal(read(t("askv.q.peak")).outside, null, `${lang}: a peak is no place outside Europe`);

    const villagesQ = t("askv.q.villages", { price: lang === "en" ? "€100" : "€ 100" });
    const villages = read(villagesQ);
    assert.deepEqual([villages.shape, villages.size, villages.intent.facets.vibe, villages.intent.facets.budget], ["find", "village", "lake", 100], lang);
    assert.ok(!villages.intent.unknown.some((w) => w.length > 3), `${lang}: ${villages.intent.unknown}`);
    assert.equal(read(t("askv.q.versus")).shape, "versus", lang);

    const place = lang === "es" ? "Oporto" : "Porto";
    for (const [key, shape] of [["when", "when"], ["cost", "cost"], ["days", "trip"]]) {
      const r = read(t(`askv.f.${key}`, { place }));
      assert.deepEqual([r.shape, r.place], [shape, "OPO"], `${lang} ${key}`);
    }
    // The questions under an answer go on from the one before.
    const more = (key, from) => read(t(`askv.f.${key}`), { base: [from] });
    assert.equal(more("nocar", villagesQ).intent.facets.nocar, true, lang);
    assert.deepEqual([more("quiet", villagesQ).intent.facets.quiet, more("quiet", villagesQ).intent.facets.vibe], [true, "lake"], lang);
    assert.deepEqual(more("italy", t("askv.q.sea")).kind.state.cc, ["IT"], lang);
    assert.equal(more("september", t("askv.q.sea")).kind.state.m, 9, lang);
  }
  const vocab = buildAskVocab({ t: (k) => k, lang: "nl", ...base });
  const nl = (q, more = {}) => readQuestion({ q, at: AT, ...more }, { vocab, lang: "nl" });
  assert.equal(nl("Wat kost een week in New York?").shape, "outside");
  assert.equal(nl("Dorpen onder € 30").intent.facets.budget, 30, "the figure that was typed, not the next step");
  assert.equal(nl("Wat kost het daar?", { ref: { id: "FCO", city: "Rome" } }).place, "FCO", "there is the last answer's place");
  assert.equal(nl("Wat kost het?", { on: { kind: "place", id: "OPO", name: "Porto" } }).place, "OPO", "the page the traveller stands on");
  assert.equal(nl("Rondwandelingen", { on: { kind: "country", id: "at", name: "Oostenrijk" } }).kind.state.cc[0], "AT");
});

test("a word the filters read is never a place outside Europe", () => {
  for (const w of ["Waterfall", "Boucle", "Strand", "villages"]) assert.ok(isReadWord(w), w);
  for (const w of ["Bangkok", "New York", "Tokio"]) assert.ok(!isReadWord(w), w);
});

test("outdoor questions become the pane's own state", () => {
  const today = new Date(AT);
  const a = readKind("makkelijke rondwandelingen aan zee", { lang: "nl", today });
  assert.deepEqual([a.kind, a.state.on.sort()], ["trails", ["coast", "easy", "loop"]]);
  assert.equal(readKind("hotels at the beach", { lang: "en", today }), null, "a hotel question is about towns");
  const b = readKind("alleen in Portugal", { lang: "nl", today, facets: { country: "PT" }, keep: { kind: "beaches", state: { on: ["sand"], r: { t: [22, null] }, m: 10, cc: [] } } });
  assert.deepEqual([b.state.cc, b.state.on, b.state.m], [["PT"], ["sand"], 10]);
  assert.equal(sizeWord("dorpen aan een meer"), "village");
  assert.equal(sizeWord("warm in mei"), null);
});

test("a peak is found by its name, a neighbour's name too", () => {
  const lists = [{ kind: "mountains", rows: [{ name: "Matterhorn" }, { name: "Mont Blanc" }] }];
  for (const q of ["Kan ik zelf de Matterhorn op?", "Puis-je monter seul au Cervin ?", "Posso salire sul Cervino?"]) {
    assert.equal(findNamed(q, lists)?.row.name, "Matterhorn", q);
  }
  assert.equal(findNamed("Posso salire sul Monte Bianco?", lists)?.row.name, "Mont Blanc");
  assert.equal(findNamed("Waar is het warm?", lists), null);
});

test("a question goes on only from an answer it can narrow", () => {
  assert.equal(refines("Ook zonder auto", "nl"), "zonder auto");
  assert.equal(refines("Wanneer naar Rome", "nl"), null);
  assert.equal(goesOn("Ook zonder auto", "nl", { v: "find" }), true);
  assert.equal(goesOn("Ook zonder auto", "nl", { v: "trip" }), false);
  assert.equal(goesOn("Ook zonder auto", "nl", null), false);
  const both = joinIntents({ facets: { vibe: "village", budget: 100 } }, { facets: { vibe: "quiet" } });
  assert.deepEqual(both.facets, { vibe: "village", budget: 100, quiet: true });
});

test("the shape of an answer follows what was asked about one place", () => {
  const one = (more) => ({ type: "about", places: ["FCO"], facets: {}, ...more });
  assert.equal(shapeOf("Wat kost Rome", one()), "cost");
  assert.equal(shapeOf("Drie dagen Rome", one({ budget: { days: 3 } })), "trip");
  assert.equal(shapeOf("Wanneer naar Rome", one({ type: "when" })), "when");
  assert.equal(shapeOf("Rome", one()), "about");
  assert.equal(shapeOf("Andere stijl", { facets: {} }), "style");
  assert.equal(shapeOf("hallo daar", { facets: {} }), null);
});

test("the line above an answer, from the app's figures alone", async () => {
  const t = await words("nl");
  const w = ctxOf(t, "nl");
  const { noun, tails } = tailsOf({ facets: { vibe: "lake", budget: 100, nocar: true } }, { today: new Date(AT), size: "village" });
  assert.equal(countLine({ n: 1512, noun, tails }, w), "1.512 dorpen aan een meer, zonder auto, onder EUR 100 per dag.");
  assert.equal(countLine({ n: 1, noun, tails: [] }, w), "1 dorp.");
  const A = { name: "Lissabon", eur: 114, score: 8.7 };
  const B = { name: "Praag", eur: 94, score: 9 };
  assert.match(versusLine([A, B], { ...w, span: "day" }), /^Praag .*20/);
  assert.equal(versusLine([{ ...A, eur: null }, B], { ...w, span: "day" }), null, "no price, no claim");
  const months = Array.from({ length: 12 }, (_, i) => ({ m: i + 1, high: 10 + i }));
  assert.match(whenLine({ months, best: [4, 5] }, w), /april of mei.*13 tot 14/);
  assert.equal(whenLine({ months, best: [] }, w), null);
  assert.equal(tripLine("Rome", 3, w), "Drie dagen Rome, vanaf de eerste ochtend.");
  for (const shape of ["find", "kind", "versus", "when", "cost", "trip", "about", "none"]) {
    const list = followUps(shape, { place: "Rome", places: ["Rome", "Porto"], facets: {}, state: { cc: [] }, kind: "beaches" }, w);
    assert.ok(list.length <= 3 && list.every((q) => !/[{}]/.test(q)), `${shape}: ${list}`);
  }
});

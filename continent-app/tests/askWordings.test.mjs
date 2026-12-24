// E1 (round 4): 40 questions per thing the reader once got wrong, six
// languages, in places and wordings the dev set does not hold. Each cause keeps
// its own count, so a word list that helps one and breaks another shows here.
// Run: node --test tests/askWordings.test.mjs (continent-app/).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { asksOf, buildAskVocab, parseIntent } from "../src/lib/ask/intent.js";
import { bindFollowUp } from "../src/lib/ask/followup.js";
import { readQuestion } from "../src/lib/ask/read.js";
import { budgetFacts, planFacts } from "../src/lib/ask/rank.js";
import { landOf } from "../src/lib/ask/view.js";

const pub = (p) => new URL(`../public/${p}`, import.meta.url);
const HAVE = existsSync(pub("app_data.json")) && existsSync(pub("search/guided.json")) && existsSync(pub("search_index.json"));
const json = (p) => JSON.parse(readFileSync(pub(p), "utf8"));
const SET = JSON.parse(readFileSync(new URL("./fixtures/ask-wordings.json", import.meta.url), "utf8"));
const AT = Date.parse("2026-11-22T12:00:00Z");

let base = null;
const vocabs = {};
function ctx(lang) {
  if (!base) {
    const data = json("app_data.json");
    const rows = Array.isArray(data.destinations) ? data.destinations : Object.values(data.destinations);
    base = { rows, guided: json("search/guided.json"), index: json("search_index.json"),
      lexicon: existsSync(pub("search/ask/lexicon.json")) ? json("search/ask/lexicon.json") : null,
      countries: [...new Map(rows.map((p) => [p.iso2, p.country])).entries()] };
  }
  vocabs[lang] ||= buildAskVocab({ t: (k) => k, lang, ...base });
  return { vocab: vocabs[lang], lang, rows: base.rows };
}

/** What is wrong with a reading, or "" when it is right. */
function wrong([lang, q, expect, last]) {
  const r = readQuestion({ q, at: AT, ref: last ? { id: last, city: last } : null }, { ...ctx(lang), gaz: null });
  const [shapes, ...rest] = expect.split(" ");
  const want = rest.filter((x) => !x.includes("="));
  const i = r.intent;
  const f = i.facets || {};
  const out = [];
  if (!shapes.split("|").includes(r.shape)) out.push(`shape ${r.shape}`);
  const got = i.compare?.length ? i.compare : i.places?.length ? i.places : r.place ? [r.place] : [];
  if (want.length && [...want].sort().join() !== [...got].sort().join()) out.push(`places ${got}`);
  for (const [k, v] of rest.filter((x) => x.includes("=")).map((x) => x.split("="))) {
    const has = { from: i.budget?.origin, cc: f.country || r.kind?.state.cc[0], area: f.area, near: f.near || r.kind?.near, vibe: f.vibe, days: i.budget?.days,
      month: f.month, land: landOf(r.heard, i)?.ask, total: i.budget?.total ? 1 : 0 }[k];
    if (k === "not" ? [...got, f.near, i.budget?.origin].includes(v) : String(has) !== v) out.push(`${k} ${k === "not" ? v : has}`);
  }
  return out.join(", ");
}

for (const [group, rows] of Object.entries(SET.groups)) {
  test(`${group}: ${rows.length} own questions in new wordings`, { skip: !HAVE && "public/app_data.json not on this machine" }, () => {
    const misses = rows.map((row) => [row, wrong(row)]).filter(([, w]) => w);
    console.log(`ask wordings ${group}: ${rows.length - misses.length}/${rows.length}`);
    const said = misses.map(([row, w]) => `${row[0]} ${row[1]} -> ${w}`).join("\n");
    if (process.env.ASK_EVAL_VERBOSE) console.log(said);
    assert.ok(misses.length <= rows.length * 0.05, said);
  });
}

test("a region named after a country is not read as that country", { skip: !HAVE && "public/app_data.json not on this machine" }, () => {
  const read = (q) => readQuestion({ q, at: AT }, { ...ctx("de"), gaz: null });
  const trip = read("Drei Tage Sächsische Schweiz");
  assert.equal(trip.intent.facets.country, undefined);
  assert.equal(trip.shape, "trip");
  const walks = read("Wanderwege in der Sächsischen Schweiz");
  assert.deepEqual([walks.kind.kind, walks.kind.state.cc], ["trails", ["DE"]]);
  const towns = read("Schöne Dörfer in der Sächsischen Schweiz");
  assert.equal(towns.intent.facets.country, undefined);
  const near = ctx("de").rows.find((p) => p.id === towns.intent.facets.near);
  assert.equal(near?.iso2, "DE", "looked for in Germany");
});

test("the asks of a question, in the order they are said", () => {
  assert.deepEqual(asksOf("When should I go and how much is it?").list, ["when", "cost"]);
  assert.deepEqual(asksOf("Combien de jours faut-il ?").list, ["stay"], "how many days is no price");
  assert.deepEqual(asksOf("How long does it take to get there").list, ["go"], "the way is not the stay");
  assert.equal(asksOf("Do I need a vignette for my car?").car, false, "a rule of the road is no car question");
  assert.equal(asksOf("Heb ik een huurauto nodig").car, true);
});

test("a follow-up keeps what it asks, and a second place stands beside the last one", () => {
  const prev = { id: "OPO", city: "Porto" };
  const find = (more = {}) => ({ type: "find", places: [], compare: [], facets: {}, budget: {}, unknown: [], ...more });
  assert.equal(bindFollowUp("When should I go there?", find(), prev).type, "when");
  assert.equal(bindFollowUp("Wie viele Tage brauche ich dort?", find(), prev).type, "plan");
  assert.deepEqual(bindFollowUp("Or Lisbon?", find({ type: "about", places: ["LIS"] }), prev).compare, ["OPO", "LIS"]);
  const lone = find({ vague: true });
  assert.equal(bindFollowUp("Where should I go?", lone, prev), lone, "a new wish starts again");
  const nl = find();
  assert.equal(bindFollowUp("Ga je er graag heen", nl, prev, { lang: "nl" }).followOf, "OPO");
});

// Four places on a line, the first two an hour apart, for the plan and the money.
const row = (id, lat, day) => ({ id, city: id, iso2: "PT", lat, lon: -8, rating: { score: 8 }, cost: { dayEur: day }, climate: { best: [5], m: Array.from({ length: 12 }, () => [20, 10, 30, 60]) } });
const facts = (rows) => ({ rows, byId: new Map(rows.map((p) => [p.id, p])), guided: null, today: new Date(AT) });

test("a plan holds the places that were named, and stops near a single one", () => {
  const c = facts([row("A", 38, 80), row("B", 39, 80), row("C", 39.5, 80), row("Z", 60, 80)]);
  const two = planFacts({ type: "plan", places: ["A", "Z"], facets: {}, budget: { days: 4 } }, c);
  assert.deepEqual(two.picks.map((p) => p.id).sort(), ["A", "Z"]);
  const one = planFacts({ type: "plan", places: ["A"], facets: {}, budget: { days: 7 } }, c);
  assert.ok(one.picks.some((p) => p.id === "A"));
  assert.ok(!one.picks.some((p) => p.id === "Z"), "the best of Europe is no stop near A");
});

test("nothing fits the money: the nearest come, and none is said to fit", { skip: !HAVE && "public/app_data.json not on this machine" }, () => {
  const { rows } = ctx("en");
  const c = facts(rows);
  const f = budgetFacts({ type: "budget", facets: { country: "CH" }, budget: { total: 300, days: 7 }, places: [] }, c);
  assert.equal(f.count, 0);
  assert.ok(f.picks.length > 0 && f.picks.every((p) => p.dest.iso2 === "CH" && p.price.total > 300));
  const sums = f.picks.map((p) => p.price.total);
  assert.deepEqual(sums, [...sums].sort((a, b) => a - b), "cheapest first");
});

test("a word that is also a town is the word, unless it stands as the town", { skip: !HAVE && "public/app_data.json not on this machine" }, () => {
  const near = (q, lang) => { const i = parseIntent(q, { ...ctx(lang), now: new Date(AT) }); return [...i.places, i.facets.near].filter(Boolean); };
  assert.deepEqual(near("somewhere nice and warm", "en"), []);
  assert.deepEqual(near("Nice in spring", "en"), ["NCE"]);
  assert.deepEqual(near("Ein Hotel für eine Woche", "de"), []);
  assert.deepEqual(near("temporada alta en verano", "es"), []);
});

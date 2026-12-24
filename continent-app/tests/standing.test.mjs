// "Top n%" and "best in the country" never claim more than the data can prove
// (E11, ROADMAP D15 and D23). Run: npm test (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { classRank, classRankLine, countryStanding, countryTag, isTopOfCountry } from "../src/lib/rating.js";

const t = (key, vars) => (vars?.pct ? `${key}:${vars.pct}` : key);
const inClass = (extra) => ({ class_rank: { class: "village", pct: 100, scope: "europe", ...extra } });

test("the class line prints the honest share", () => {
  assert.deepEqual(classRank(inClass({ top: 4 })), { cls: "village", pct: 96, top: 4 });
  assert.equal(classRankLine(inClass({ top: 4 }), t), "rating.classRank:4");
});

test("outside the top tenth there is no Top n%, only the share below", () => {
  assert.deepEqual(classRank(inClass({ top: 11 })), { cls: "village", pct: 89, top: null });
  assert.equal(classRankLine(inClass({ top: 11 }), t), "");
});

test("old data, which hides its ties, gets no standing", () => {
  assert.equal(classRank(inClass()), null);
  assert.equal(classRankLine(inClass(), t), "");
  assert.equal(countryStanding({ country_rank: 1, country_n: 300 }), null);
  assert.equal(isTopOfCountry({ country_rank: 1 }), false);
});

test("a broken share is no share", () => {
  for (const top of [0, 101, 2.5, "4", null]) assert.equal(classRank(inClass({ top })), null, String(top));
});

test("only a place alone at the top is the best of its country", () => {
  const alone = { country_rank: 1, country_tied: 1, country_top_pct: 1 };
  const shared = { country_rank: 1, country_tied: 5, country_top_pct: 2 };
  assert.deepEqual(countryStanding(alone), { kind: "best", pct: null });
  assert.deepEqual(countryStanding(shared), { kind: "top", pct: 2 });
  assert.equal(isTopOfCountry(shared), false);
});

test("the country line below the top tenth, and in last place", () => {
  assert.deepEqual(countryStanding({ country_rank: 40, country_tied: 2, country_top_pct: 42 }), { kind: "above", pct: 58 });
  assert.equal(countryStanding({ country_rank: 9, country_tied: 1, country_top_pct: 100 }), null);
});

test("a shared first place carries no country tag, on the old record nor on the new", () => {
  assert.equal(countryTag({ country_rank: 1, country_tied: 1, country_badge: true }), "top");
  assert.equal(countryTag({ country_rank: 1, country_tied: 5, country_badge: true }), null);
  assert.equal(countryTag({ country_rank: 1, country_badge: true }), null);
  assert.equal(countryTag({ country_rank: 4, country_badge: true }), "rank");
  assert.equal(countryTag({ country_rank: 4 }), null);
  assert.equal(countryTag(null), null);
});

test("the first source with the new fields wins, so an old dossier never overrules the place", () => {
  const fresh = { country_rank: 3, country_tied: 1, country_top_pct: 7 };
  assert.deepEqual(countryStanding(fresh, { country_rank: 1, country_n: 40 }), { kind: "top", pct: 7 });
  assert.deepEqual(countryStanding({ country_rank: 1 }, fresh), { kind: "top", pct: 7 });
  assert.equal(countryStanding(null, undefined), null);
});

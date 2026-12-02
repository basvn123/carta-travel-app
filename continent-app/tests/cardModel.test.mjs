// K1 (reel tabs v2, checkpoint D2+D3): what a trip card in the list shows
// (src/planner/finder/cardModel.js). No figure is invented: a missing total
// is null and says it leaves a line out; a fit reason names the answer
// behind it only when the traveller gave that answer.
import test from "node:test";
import assert from "node:assert/strict";
import { cardView, dateSpan, reasonAnswer, reasonHead, reasonSub } from "../src/planner/finder/cardModel.js";

const t = (k, v = {}) => `${k}${Object.keys(v).length ? JSON.stringify(v) : ""}`;
const slot = (id, eur) => ({ id, labelKey: `tf.slot.${id}`, owner: "carta", eur, eurGroup: eur == null ? null : eur * 2 });
const trip = (over = {}) => ({
  id: "tf_x", country: "Portugal", iso2: "PT", nights: 7, month: 5,
  dates: { out: "2027-05-12", back: "2027-05-19" },
  places: [{ id: "a", nights: 4 }, { id: "b", nights: 3 }],
  party: { adults: 2, children: 0, babies: 0, head: 2 },
  slots: [slot("flight", 155), slot("stay", 259), slot("food", 206), slot("local", 0), { id: "activities", eur: null }],
  total: { perPerson: 620, group: 1240 },
  match: { pct: 92, bars: [{ key: "food", kind: "like", p: 0.9 }, { key: "beach", kind: "like", p: 0.7 }, { key: "hiking", kind: "like", p: 0.3 }, { key: "warm", kind: "weather", p: 0.6 }] },
  reasons: [
    { key: "tf.reason.weather", facts: { c: 24, month: 5 } },
    { key: "tf.reason.direct", facts: { minutes: 160 } },
    { key: "tf.reason.food", facts: { like: "food", place: "Porto" } },
    { key: "tf.reason.quiet", facts: { month: 5 } },
  ],
  ...over,
});
const settings = (over = {}) => ({ answered: ["g:weather", "g:likes"], guide: { weather: "warm", likes: ["food", "beach"], avoid: [], reach: "any" }, ...over });

test("the total is the engine's own group total; a missing one stays null", () => {
  const v = cardView(trip(), {}, settings());
  assert.equal(v.total, 1240);
  assert.equal(v.partial, false);
  assert.equal(v.head, 2);
  assert.deepEqual(v.dates, { out: "2027-05-12", back: "2027-05-19" });
  const none = cardView(trip({ total: { perPerson: null, group: null }, slots: [slot("flight", null), slot("stay", 259)] }), {}, settings());
  assert.equal(none.total, null, "no total is null, never 0");
  assert.equal(none.partial, true, "a line with no figure makes the total partial, so it never reads as clean");
  assert.equal(none.day, null);
});

test("good for: matched likes only, at most three, strongest first", () => {
  assert.deepEqual(cardView(trip(), {}, settings()).goodFor, ["food", "beach"]);
  assert.deepEqual(cardView(trip({ match: null }), {}, settings()).goodFor, [], "no match bars: the row hides");
});

test("fit reasons: at most three, the answer named only when it was given", () => {
  const v = cardView(trip(), {}, settings());
  assert.equal(v.fitReasons.length, 3);
  assert.deepEqual(v.fitReasons.map((r) => r.answer), ["g:weather", null, "g:likes"], "reach was not answered, so the direct flight names no answer");
  const guessed = cardView(trip(), {}, settings({ answered: [] }));
  assert.ok(guessed.fitReasons.every((r) => r.answer === null), "nothing answered: no reason claims an answer");
});

test("reason words: a short head, and a second line only for a given answer", () => {
  const v = cardView(trip(), {}, settings());
  assert.equal(reasonHead(v.fitReasons[0].item, { t, lang: "en" }), 'tf.fit.weather{"c":24,"month":"May"}');
  assert.equal(reasonHead(v.fitReasons[1].item, { t, lang: "en" }), 'tf.fit.direct{"time":"tf.card.hm{\\"h\\":2,\\"m\\":\\"40\\"}"}');
  assert.equal(reasonSub(v.fitReasons[0], settings(), { t, lang: "en" }), 'tf.fit.asked{"what":"pf.o.warm"}');
  assert.equal(reasonSub(v.fitReasons[1], settings(), { t, lang: "en" }), "", "no answer, no second line");
  assert.equal(reasonSub(v.fitReasons[2], settings(), { t, lang: "en" }), "tf.fit.likeMost");
});

test("reasonAnswer ties each reason key to its question", () => {
  assert.equal(reasonAnswer("tf.reason.weather"), "g:weather");
  assert.equal(reasonAnswer("tf.reason.near"), "g:likes");
  assert.equal(reasonAnswer("tf.reason.closeAirport"), "g:reach");
  assert.equal(reasonAnswer("tf.reason.persona"), null);
});

test("dateSpan: one month says it once, two months both, no year", () => {
  assert.equal(dateSpan(t, "2027-05-12", "2027-05-19", "en"), 'plan.dateRange{"a":"12","b":"19 May"}');
  assert.equal(dateSpan(t, "2027-04-30", "2027-05-06", "en"), 'plan.dateRange{"a":"30 Apr","b":"6 May"}');
  assert.equal(dateSpan(t, "", "2027-05-06", "en"), "");
});

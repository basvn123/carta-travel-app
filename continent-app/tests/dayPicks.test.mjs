// E8 (I-1, I-2, I-9, I-10, I-12): the days Viantra drafts itself. Golden days for Rome and
// Ghent on the real sight lists, then the rules one by one.
// Run: node --test tests/dayPicks.test.mjs (continent-app/)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withFlags } from "../src/lib/flags.js";
import { homeTarget, openChance, pickDays, planOf, settleDays } from "../src/planner/dayPicks.js";
import { DAY_STYLES, draftDays, itemDwell, dwellMinutes, poiKind } from "../src/planner/dayDraft.js";
import { buildDaySchedule, DAY_END_MIN, DINNER_EARLIEST_MIN, DAY, timeDay } from "../src/planner/daySchedule.js";
import { dayNew } from "../scripts/eval/lib/day-engine.mjs";

const { towns } = JSON.parse(readFileSync(new URL("./fixtures/day-towns.json", import.meta.url), "utf8"));
const WED = "2027-07-07"; const MON = "2027-06-14";
const e8 = (fn) => withFlags({ E8: "new" }, fn);
const opts = (t, extra = {}) => ({
  items: t.items, numDays: 3, interests: new Set(DAY_STYLES.find((s) => s.key === "classic").interests), stopsMax: 6,
  stay: { lat: t.lat, lon: t.lon }, dates: [WED, WED, WED], party: { groupSize: 2 }, town: t.city, ...extra,
});
const names = (t, day) => day.map((i) => t.items[i].name);

const GOLDEN = {
  Rome: { first: ["Colosseum", "Roman Forum", "Trevi Fountain"], three: ["Saint Peter's Basilica", "Sistine Chapel"], never: ["Goddess of Rome", "Doppio Malto (Fontana di Trevi)", "Stadio Olimpico"] },
  Ghent: { first: ["Saint Bavo Cathedral", "Saint Nicholas' Church"], three: ["Gravensteen", "Graslei"], never: ["UGent campus Boekentoren", "Battle of the Lys", "Hogeschool Gent campus Vesalius"] },
};
for (const [city, want] of Object.entries(GOLDEN)) {
  const t = towns[city];
  test(`${city}: the first day is the town's best, and three days are three good days`, () => e8(() => {
    const days = pickDays(opts(t));
    want.first.forEach((n) => assert.ok(names(t, days[0]).includes(n), `${n} on day 1, got ${names(t, days[0])}`));
    const all = days.flatMap((d) => names(t, d));
    want.three.forEach((n) => assert.ok(all.includes(n), `${n} in three days`));
    want.never.forEach((n) => assert.ok(!all.includes(n), `${n} is no stop`));
    assert.equal(new Set(all).size, all.length, "no sight twice in three days");
    days.forEach((d) => {
      assert.ok(d.length >= 4 && d.length <= 6);
      const x = planOf(d.map((i) => t.items[i]), { stay: opts(t).stay, party: { groupSize: 2 }, date: WED, town: t.city });
      assert.deepEqual(x.check.issues.filter((i) => i.level === "fail"), []);
      assert.ok(x.clock.homeMin <= DAY_END_MIN);
    });
  }));
}

test("I-12: with a small child there are fewer stops, shorter walks and an earlier way home", () => e8(() => {
  const party = { groupSize: 3, smallChild: true };
  const t = towns.Rome;
  for (const d of pickDays(opts(t, { party }))) {
    assert.ok(d.length <= 4);
    const x = planOf(d.map((i) => t.items[i]), { stay: opts(t).stay, party, date: WED, town: t.city });
    assert.ok(x.clock.homeMin <= DAY_END_MIN - 60);
    assert.ok(x.legs.every((l) => !l || l.km <= DAY.maxWalkKm.smallChild));
  }
  assert.equal(homeTarget(party), 17 * 60);
}));

const near = (i, extra) => ({ name: `Sight ${i}`, kind: "Museum", rate: 3, lat: 50.85 + i * 0.004, lon: 4.35, ...extra });
const small = (items, extra = {}) => pickDays({ items, numDays: 1, stay: { lat: 50.85, lon: 4.35 }, dates: [MON], town: "Testtown", ...extra });

test("a museum that is shut on Monday waits for another day, and one we know nothing of ranks lower", () => e8(() => {
  const items = [near(1, { hours: "Tu-Su 10:00-18:00" }), near(2, { hours: "Mo-Su 10:00-18:00" }), near(3, { kind: "Bridge" })];
  assert.ok(!small(items)[0].includes(0));
  assert.ok(small(items, { dates: [WED] })[0].includes(0));
  assert.equal(openChance(items[0], MON), 0);
  assert.equal(openChance(items[1], MON), 1);
  assert.equal(openChance(items[2], MON), 1);
  const unknown = openChance(near(4), MON);
  assert.ok(unknown > 0 && unknown < openChance(near(4), WED), "a guess ranks, it is never open or shut");
}));

test("the visit falls inside the hours, or the place is left out", () => e8(() => {
  const items = [near(1, { hours: "Mo-Su 11:00-18:00" }), near(2, { hours: "Mo-Su 09:00-13:00" }), near(3, { hours: "Mo-Su 03:00-04:00" })];
  const [day] = small(items);
  assert.deepEqual(day, [1, 0]);
}));

test("one sight under two entries comes once; an airport, the town and a summit never", () => e8(() => {
  const items = [
    near(1, { name: "Castle Hill" }), near(1, { name: "Castle Hill Museum", lat: 50.85402 }), near(2, { name: "Testtown" }),
    near(3, { name: "Testtown Airport" }), near(4, { kind: "Peak" }), near(5),
  ];
  const used = small(items, { numDays: 2, dates: [WED, WED] }).flat();
  assert.deepEqual([...used].sort(), [used.includes(0) ? 0 : 1, 5]);
}));

test("two sights and two days: a day each, not an empty second day", () => e8(() => {
  const days = small([near(1), near(2)], { numDays: 2, dates: [WED, WED] });
  assert.deepEqual(days.map((d) => d.length), [1, 1]);
}));

test("on the real footpaths a stop behind a river goes, and a day that lost everything is drafted again", async () => {
  // settleDays waits for the router, and withFlags is over by then: the loaded flag is set and put back by hand.
  const { default: { engines } } = await import("../config/flags.json", { with: { type: "json" } });
  const before = engines.E8;
  engines.E8 = "new";
  try {
    const items = [near(1), near(2, { lat: 50.858 }), near(3, { lat: 50.862 })];
    const o = { items, stay: null, dates: [WED], town: "Testtown" };
    const routeOf = async (pts) => ({ checked: true, lead: 0, legs: pts.slice(1).map((p) => (p.lat === 50.862 ? { status: "unrouted", km: 9, min: 90, straightKm: 0.4 } : { status: "ok", km: 0.5, min: 7 })) });
    const [day] = await settleDays([[0, 1, 2]], { ...o, routeOf });
    assert.equal(day.length, 2);
    assert.deepEqual((await settleDays([[0, 1, 2]], { ...o, routeOf: async () => ({ checked: false }) }))[0], [0, 1, 2], "offline the plan stands");
  } finally { engines.E8 = before; }
});

test("golden day-feasibility: the new clock gives every stated answer, the two targets too", () => {
  const { cases } = JSON.parse(readFileSync(new URL("./fixtures/logic-golden/day-feasibility.json", import.meta.url), "utf8"));
  for (const c of cases) {
    const got = dayNew(c);
    for (const [k, v] of Object.entries(c.want)) assert.equal(got[k], v, `${c.id}: ${k}`);
  }
  assert.ok(DINNER_EARLIEST_MIN === 18 * 60);
});

test("E8 old: visits, draft and clock are what they were", () => withFlags({ E8: "old" }, () => {
  const t = towns.Ghent;
  for (const it of t.items) assert.equal(itemDwell(it, 1), dwellMinutes(poiKind(it), 1));
  const o = { items: t.items, numDays: 2, interests: new Set(["culture"]), paceKey: "balanced", dwellFn: (it) => itemDwell(it, 1), stopsMax: 6, limitMin: 480, legKm: 2.2 };
  const old = draftDays(o);
  e8(() => assert.equal(draftDays(o).length, old.length));
  assert.notDeepEqual(timeDay({ items: [60, 60], dwellMin: (d) => d, legMin: () => 20 }).rows, buildDaySchedule({ items: [60, 60], dwellMin: (d) => d, legMin: () => 20 }).rows);
}));

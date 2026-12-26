// K1 (reel tabs v2, checkpoint D2+D3): the trip page's day strip as data
// (src/planner/trip/dayStrip.js). The town brackets cover every night once,
// the day a trip moves on is a travel day, the last day is the way home.
import test from "node:test";
import assert from "node:assert/strict";
import { dayStrip, labelThatFits, openStrip, STRIP_FADE } from "../src/planner/trip/dayStrip.js";

const stop = (city, nights) => ({ nights, dest: { city } });

test("two towns: brackets cover every night once, a travel day between", () => {
  const s = dayStrip([stop("Porto", 4), stop("Pinhão", 3)], "2027-05-12");
  assert.equal(s.days.length, 8, "7 nights are 8 days");
  assert.deepEqual(s.brackets.map((b) => [b.from, b.to, b.city, b.nights]), [[1, 4, "Porto", 4], [5, 7, "Pinhão", 3]]);
  const covered = s.brackets.flatMap((b) => Array.from({ length: b.to - b.from + 1 }, (_, i) => b.from + i));
  assert.deepEqual(covered, [1, 2, 3, 4, 5, 6, 7], "every night once, none twice");
  assert.equal(s.brackets.reduce((n, b) => n + b.nights, 0), 7);
  assert.deepEqual(s.travel, [{ day: 1, from: -1, to: 0 }, { day: 5, from: 0, to: 1 }, { day: 8, from: 1, to: -1 }]);
  assert.equal(s.days[0].iso, "2027-05-12");
  assert.equal(s.days[7].iso, "2027-05-19");
  assert.equal(s.days[7].stop, null, "the way home belongs to no town");
});

test("one town, no dates", () => {
  const s = dayStrip([stop("Ghent", 3)]);
  assert.equal(s.days.length, 4);
  assert.equal(s.days[0].iso, "");
  assert.deepEqual(s.brackets, [{ from: 1, to: 3, city: "Ghent", nights: 3, stop: 0 }]);
});

test("a stop with no nights takes no bracket; no stops is no days", () => {
  const s = dayStrip([stop("Porto", 2), stop("Braga", 0), stop("Pinhão", 1)], "2027-05-12");
  assert.deepEqual(s.brackets.map((b) => b.city), ["Porto", "Pinhão"]);
  assert.deepEqual(dayStrip([], "2027-05-12"), { days: [], brackets: [], travel: [] });
});

test("a bracket says the longest label that fits whole, and the last when none does", () => {
  const widths = [120, 52, 24]; // the town and its nights, the nights, the number with the moon
  assert.equal(labelThatFits(widths, 200), 0);
  assert.equal(labelThatFits(widths, 120), 0, "an exact fit is a fit");
  assert.equal(labelThatFits(widths, 119), 1);
  assert.equal(labelThatFits(widths, 40), 2);
  assert.equal(labelThatFits(widths, 23), 2, "too small for all: the last, never an empty bracket");
});

test("a strip that scrolls opens with the chosen day and its town's name both clear of the edges", () => {
  const wide = 46; // px a day
  const at = (from, to) => ({ from: (from - 1) * wide, to: to * wide });
  const open = (client, days, day, town, label) => ({ ...openStrip({ client, total: days * wide, step: wide, day: at(day, day), town: at(...town), label }), day: at(day, day), town: at(...town) });
  for (const client of [328, 358, 390, 700, 1100]) for (const [days, town] of [[15, [1, 14]], [15, [1, 7]], [15, [8, 14]], [22, [9, 15]], [30, [3, 29]]]) for (const label of [90, 150, 210]) {
    for (let d = town[0]; d <= town[1]; d += 1) {
      const max = days * wide - client;
      if (max <= 0) continue;
      const s = open(client, days, d, town, label);
      const [l, r] = [s.left + (s.left > 1 ? STRIP_FADE : 0), s.left + client - (s.left < max - 1 ? STRIP_FADE : 0)];
      const said = `${client} px, day ${d} of ${days}, town ${town}, label ${label}`;
      assert.ok(s.left >= 0 && s.left <= max, said);
      assert.ok(s.day.from >= l - 1 && s.day.to <= r + 1, `the day: ${said}`);
      const rests = Array.from({ length: days }, (_, i) => i * wide).filter((x) => x < max).concat(max);
      assert.ok(rests.includes(s.left), `at rest on a whole day: ${said}`);
      const room = Math.max(...rests.map((x) => { const [a, b] = [x + (x > 1 ? STRIP_FADE : 0), x + client - (x < max - 1 ? STRIP_FADE : 0)]; return s.day.from >= a && s.day.to <= b ? Math.min(s.town.to, b) - Math.max(s.town.from, a) : -1; }));
      if (room >= label) assert.ok(s.seen >= label, `${s.seen} of ${room} px of the town: ${said}`);
      if (client >= 390) assert.ok(room >= label, `there is room: ${said}`);
    }
  }
  assert.ok(Math.abs(open(390, 30, 15, [3, 29], 150).left - (14.5 * wide - 195)) <= wide / 2, "in the middle when nothing is in the way");
  assert.ok(open(328, 15, 7, [1, 7], 300).seen < 300, "a name longer than the clear part: the bracket then says less");
});

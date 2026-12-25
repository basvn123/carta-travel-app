// Engine E5 (ROADMAP G4, D20): the one month score and the screens that read it.
// The place data are real rows cut from the wire (scripts/eval/build-month-fixture.mjs);
// the truth labels were drafted by a model from published guides, nobody has checked them.
// Run: node --test tests/monthScore.test.mjs (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { withFlags } from '../src/lib/flags.js';
import {
  SCALE, monthScores, monthWord, monthYear, goodIn, withMonths, monthOk, bestMonthsOf, monthOrder,
} from '../src/lib/monthScore.js';
import { monthOk as guidedMonth, matchAll } from '../src/lib/guidedSearch.js';
import { overviewReason } from '../src/lib/placeOverview.js';
import { bestMonthsFor } from '../src/lib/heatRisk.js';
import { monthsOf, whenVerdict } from '../src/lib/whenGuide.js';
import { crowdFor } from '../src/lib/crowdMonth.js';
import { countryMonths } from '../src/lib/countryMonths.js';
import { budgetSearch } from '../src/lib/budgetSearch.js';
import { BLIND, TRUTH, TRUTH_PLACES, newYear, oldYear, scoreTruth, summary } from '../scripts/eval/month-truth.mjs';

const PLACES = Object.values(TRUTH_PLACES);
const at = (id) => TRUTH_PLACES[id];
const NEW = (fn) => withFlags({ E5: 'new' }, fn);
const OLD = (fn) => withFlags({ E5: 'old' }, fn);
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

test('every place has twelve scores from 0 to 1 and at least one best month', () => {
  for (const p of PLACES) {
    const y = monthYear(p);
    assert.equal(y.scores.length, 12, p.id);
    assert.ok(y.scores.every((s) => s >= 0 && s <= 1), p.id);
    assert.ok(y.best.length >= 1, p.id);
    assert.ok(y.best.every((m) => y.good.includes(m)), p.id);
  }
});

test('a place too cold for any season still has a best month; one without a climate has none', () => {
  const cold = { id: 'x', lat: 64.6, categories: ['mountains'], climate: { m: MONTHS.map((m) => [m === 7 ? 2 : -5, -8, 60, 0]) } };
  assert.deepEqual(monthYear(cold).best, [7]);
  assert.deepEqual(monthYear({ ...cold, climate: { m: MONTHS.map(() => [-5, -8, 60, 0]) } }).best, MONTHS);
  assert.equal(monthScores({ climate: { best: [6] } }), null);
  assert.equal(goodIn({ climate: { best: [6] } }, 6), true);
});

test('winter is good where winter is the reason to go', () => {
  assert.ok(monthYear(at('gem:st-anton')).good.includes(1));
  assert.ok(monthYear(at('gem:st-anton')).good.includes(7), 'and so is its summer');
  assert.ok(monthYear(at('gem:strasbourg')).good.includes(12), 'Christmas market');
  assert.ok(!monthYear(at('gem:strasbourg')).good.includes(1));
  assert.ok(!monthYear(at('SPU')).good.includes(1), 'Split in January');
});

test('wind counts on a beach only: Gran Canaria in July, not an inland town', () => {
  const calm = (p) => ({ ...p, climate: { ...p.climate, wind: null } });
  const lpa = at('LPA');
  assert.ok(lpa.climate.wind[6] > lpa.climate.wind[8], 'the trade wind peaks in July');
  assert.ok(monthScores(lpa)[6] < monthScores(calm(lpa))[6]);
  assert.ok(monthYear(lpa).good.includes(7), 'less good, still good');
  const inland = PLACES.find((p) => !p.categories.includes('beach') && p.climate.wind);
  assert.deepEqual(monthScores(inland), monthScores(calm(inland)));
});

test('children or "avoid heat" move the best months off the hottest ones', () => {
  const larnaca = at('LCA');
  const open = monthScores(larnaca);
  const kept = monthScores(larnaca, { avoid: ['heat'] });
  assert.ok(larnaca.climate.m[6][0] >= SCALE.hot_c);
  assert.ok(kept[6] < open[6]);
  assert.equal(kept[2], open[2]);
  assert.deepEqual(kept, monthScores(larnaca, { children: 2 }));
  assert.ok(monthYear(larnaca, { avoid: ['heat'] }).best.length >= 1);
});

test('the words sit at their cuts', () => {
  assert.deepEqual([1, 0.92, 0.91, 0.7, 0.69, 0.45, 0.44, null].map(monthWord), ['best', 'best', 'good', 'good', 'fine', 'fine', 'poor', null]);
});

// Floors on what was measured, so a later change that loses ground fails here. The blind
// set is under the 95% the owner asked: the number is in the report, not hidden in a test.
test('the truth sets: never under what was measured, and better than the old engine', () => {
  const near = (fn, cases, purpose = true) => summary(scoreTruth(fn, cases, TRUTH_PLACES, { purpose })).near;
  const dev = TRUTH.filter((c) => c.split === 'dev');
  assert.ok(near(newYear, dev) >= 41, 'dev');
  assert.ok(near(newYear, BLIND) >= 29, 'blind');
  assert.ok(near(newYear, BLIND) > near(oldYear, BLIND));
  assert.ok(near(newYear, BLIND, false) >= 28, 'blind, no purpose');
});

test('old: every reader answers from climate.best, exactly as before', () => {
  OLD(() => {
    for (const p of PLACES) {
      const best = p.climate.best || [];
      assert.deepEqual(bestMonthsOf(p), best);
      assert.deepEqual(bestMonthsFor(p.climate, false, p), bestMonthsFor(p.climate, false));
      for (const m of MONTHS) {
        assert.equal(monthOk(p, m, { avoid: ['heat'] }), best.includes(m));
        assert.equal(guidedMonth(m)(p), best.includes(m));
        assert.deepEqual(overviewReason(p, { month: m }), best.includes(m) ? { kind: 'goodIn', month: m } : best.length ? { kind: 'bestIn', months: best } : null);
      }
    }
    assert.equal(monthOrder(7), null);
  });
});

test('new: Explore, the guided search, the place card, the place page and the catalogue name the same months', () => {
  NEW(() => {
    for (const p of PLACES) {
      const y = monthYear(p);
      const wired = withMonths(p);
      // A screen that still reads climate.best agrees once the catalogue goes through withMonths.
      assert.deepEqual(wired.climate.best, y.best, p.id);
      assert.deepEqual(bestMonthsOf(p), y.best);
      assert.deepEqual(bestMonthsFor(p.climate, false, p).best, y.best);
      assert.deepEqual(bestMonthsFor(wired.climate, false).best, y.best);
      assert.deepEqual(whenVerdict(monthsOf(p.climate, p.crowding), wired.climate.best).best, y.best);
      for (const m of MONTHS) {
        const good = y.good.includes(m);
        assert.equal(monthOk(p, m), good, `${p.id} ${m}`);
        assert.equal(guidedMonth(m)(p), good);
        assert.equal(matchAll(p, { month: m }, { guided: null }), good);
        assert.equal(guidedMonth(m)(wired), good, 'the wired catalogue says the same');
        assert.equal(overviewReason(p, { month: m })?.kind === 'goodIn', good);
        // The boot index carries lists only; the answer does not change when the series arrives.
        assert.equal(monthOk({ climate: { best: y.best, good: y.good } }, m), good);
      }
    }
  });
});

test('new: a row that dropped the season, the taste or the crowds still says what the catalogue says', () => {
  const shut = { ...at('gem:st-anton'), season: { open: [6, 7, 8, 9], conf: 'high' } };
  NEW(() => {
    for (const p of [shut, ...PLACES]) {
      const wired = withMonths(p);
      const row = { id: p.id, lat: p.lat, categories: p.categories, climate: wired.climate };
      for (const m of MONTHS) assert.equal(monthOk(row, m), monthOk(p, m), `${p.id} ${m}`);
      assert.deepEqual(bestMonthsOf(row), bestMonthsOf(p));
    }
    assert.equal(monthOk(withMonths(shut), 1), false, 'closed in January');
  });
});

test('new: a month the verdict names as best is never also a month to skip', () => {
  NEW(() => {
    for (const p of PLACES) {
      const v = whenVerdict(monthsOf(p.climate, p.crowding), bestMonthsOf(p));
      assert.ok(v.best.every((m) => !v.cold.includes(m) && !v.hot.includes(m) && !v.hotUnknown.includes(m)), p.id);
    }
  });
});

test('new: under a month the list is ordered by the Score and the month, not cut by it', () => {
  const a = { ...at('SPU'), rating: { score: 8 } };
  const b = { ...at('gem:st-anton'), rating: { score: 8 } };
  NEW(() => {
    assert.deepEqual([a, b].sort(monthOrder(1)).map((p) => p.id), ['gem:st-anton', 'SPU']);
    assert.deepEqual([b, { ...a, rating: { score: 9.9 } }].sort(monthOrder(6)).map((p) => p.id), ['SPU', 'gem:st-anton']);
  });
});

test('budget search: old puts in season first, new weighs the month against the Score', () => {
  const dest = (id, score) => ({ ...at(id), rating: { score } });
  const run = () => budgetSearch([dest('SPU', 9), dest('FNC', 6)], { budget: 100000, days: 5, month: 1 }, {}, new Date(2026, 9, 1));
  const old = OLD(run);
  assert.ok(old.fits.every((r) => !('rank' in r)));
  const rows = NEW(run).fits;
  for (const r of rows) assert.equal(r.inSeason, monthYear(r.dest).good.includes(1));
});

test('F-3: a country is in season when its own places are', () => {
  const alps = ['gem:st-anton', 'gem:mayrhofen', 'gem:kitzbuhel'].map(at);
  assert.ok(countryMonths(alps, { likes: ['ski'] }).best.some((m) => [1, 2].includes(m)));
  assert.ok(!countryMonths(alps, { likes: ['hiking'] }).best.includes(1));
  assert.equal(countryMonths([], {}), null);
});

test('two travellers at one place each keep their own year', () => {
  const p = { ...at('BCN') };
  const kids = { children: 2 };
  const first = monthScores(p, kids);
  assert.notDeepEqual(monthScores(p, { avoid: ['crowds'] }), first);
  assert.deepEqual(monthScores(p, kids), first);
  assert.deepEqual(monthScores(p), monthScores({ ...at('BCN') }));
});

// F-7. The any-time line reads "Quiet {months}, busy {months}".
test('F-7: the any-time crowd line says quiet and busy only where that is true', () => {
  const crowd = (tier, tiers) => ({ tier, monthly: { tier: tiers, share: tiers.map(() => 1 / 12) } });
  const brussels = crowd(3, [2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 2, 2]);
  const real = crowd(1, [0, 0, 1, 1, 2, 2, 3, 3, 2, 1, 0, 0]);
  const mild = crowd(1, [0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0]);
  OLD(() => assert.equal(crowdFor(brussels, null).kind, 'pattern'));
  NEW(() => {
    assert.deepEqual(crowdFor(brussels, null), { kind: 'flat', tier: 3 });
    assert.deepEqual(crowdFor(mild, null), { kind: 'flat', tier: 1 });
    assert.deepEqual(crowdFor(real, null), { kind: 'pattern', quiet: [1, 2, 11, 12], busy: [7, 8] });
    for (const p of PLACES) {
      const c = crowdFor(p.crowding, null);
      if (c?.kind !== 'pattern') continue;
      assert.ok(c.quiet.every((m) => p.crowding.monthly.tier[m - 1] === 0), p.id);
      assert.ok(c.busy.every((m) => p.crowding.monthly.tier[m - 1] >= 2), p.id);
    }
  });
});

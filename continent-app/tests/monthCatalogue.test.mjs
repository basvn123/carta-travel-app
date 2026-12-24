// Engine E5 (ROADMAP G4): the catalogue hands out one set of months, and every screen that
// names a month reads it. The places are real rows cut from the wire.
// Run: node --test tests/monthCatalogue.test.mjs (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { withFlags } from '../src/lib/flags.js';
import { withCatalogueMonths } from '../src/lib/monthCatalogue.js';
import { withMonths, monthYear, monthOk, bestMonthsOf } from '../src/lib/monthScore.js';
import { splitCatalogue, mergeCatalogue, buildRankTier, decodeRankTier } from '../src/lib/bootIndex.js';
import { withOriginRoutes } from '../src/lib/origins.js';
import { bestMonthsFor } from '../src/lib/heatRisk.js';
import { monthOk as guidedMonth } from '../src/lib/guidedSearch.js';
import { monthRow, WARM_C } from '../src/lib/ask/rank.js';
import { WATER_C } from '../src/lib/ask/kinds.js';
import { bestMonthsOf as regionMonths } from '../src/lib/regions.js';
import { goodInMonth } from '../src/together/circle/whereView.js';
import { bestMonth } from '../src/lib/recommend/candidates.js';
import { atDates, DEFAULT_PRICE_REQUEST, requestKey } from '../src/lib/price/index.js';
import { destPage } from '../scripts/prerender/pages.mjs';
import { TRUTH_PLACES } from '../scripts/eval/month-truth.mjs';

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const NEW = (fn) => withFlags({ E5: 'new' }, fn);
const OLD = (fn) => withFlags({ E5: 'old' }, fn);
/** A catalogue as a page load has it: fresh objects, so nothing is remembered from another test. */
const catalogue = () => ({ meta: { x: 1 }, destinations: structuredClone(TRUTH_PLACES) });
const ALL = Object.keys(TRUTH_PLACES);
const plain = (x) => JSON.parse(JSON.stringify(x));

const tierOf = (core) => {
  const { boot } = splitCatalogue(core);
  const rank = plain(buildRankTier(boot, withCatalogueMonths(core).destinations, 'k'));
  boot.rank = { key: 'k' };
  return { boot, rank, lite: mergeCatalogue(boot, {}, decodeRankTier(boot, rank)).core };
};

test('old: the catalogue is handed on as it is, the same object', () => {
  const core = catalogue();
  OLD(() => assert.equal(withCatalogueMonths(core), core));
  NEW(() => {
    assert.equal(withCatalogueMonths(null), null);
    assert.notEqual(withCatalogueMonths(core), core);
  });
  assert.deepEqual(core, catalogue(), 'the records themselves are never written to');
});

test('old: the rank tier is byte for byte what the shard records gave', () => {
  const core = catalogue();
  OLD(() => {
    const { boot, chunks } = splitCatalogue(core);
    const before = JSON.stringify(buildRankTier(boot, Object.assign({}, ...Object.values(chunks)), 'k'));
    assert.equal(JSON.stringify(buildRankTier(boot, withCatalogueMonths(core).destinations, 'k')), before);
    assert.ok(!before.includes('"good"'));
  });
});

test('new: every full record carries the score, scored when a screen first reads it', () => {
  const core = catalogue();
  const wired = NEW(() => withCatalogueMonths(core));
  for (const id of ALL) {
    assert.deepEqual(plain(wired.destinations[id]), plain(withMonths(TRUTH_PLACES[id])), id);
    assert.equal(typeof Object.getOwnPropertyDescriptor(wired.destinations[id].climate, 'best').get, 'function');
  }
  assert.equal(wired.meta, core.meta);
});

test('new: a record keeps its identity between renders and its year between snapshots', () => {
  NEW(() => {
    const core = catalogue();
    const id = ALL[0];
    const first = withCatalogueMonths(core).destinations[id];
    assert.equal(withCatalogueMonths(core).destinations[id], first);
    // The store builds a new record around the shard's own blocks for every snapshot.
    const next = withCatalogueMonths({ ...core, destinations: { [id]: { ...core.destinations[id] } } }).destinations[id];
    assert.equal(next.climate, first.climate);
    // The routes step copies the records after it.
    const routed = withOriginRoutes(withCatalogueMonths(core), 'BRU').destinations[id];
    assert.equal(routed.climate, first.climate);
  });
});

test('new: a lite record names the months its full record will name', () => {
  NEW(() => {
    const core = catalogue();
    const { lite } = tierOf(core);
    const first = withCatalogueMonths(lite);
    const full = withCatalogueMonths(core);
    for (const id of ALL) {
      assert.equal(first.destinations[id], lite.destinations[id], 'nothing to score: the record is handed on');
      assert.deepEqual(bestMonthsOf(first.destinations[id]), bestMonthsOf(full.destinations[id]), id);
      for (const m of MONTHS) assert.equal(monthOk(first.destinations[id], m), monthOk(full.destinations[id], m), `${id} ${m}`);
    }
  });
});

test('new: every reader gives the same months, from a full record and from a list row', () => {
  NEW(() => {
    const { destinations } = withCatalogueMonths(catalogue());
    for (const id of ALL) {
      const d = destinations[id];
      const { best, good } = monthYear(TRUTH_PLACES[id]);
      // What useExploreCatalog and usePlaceRows keep of it.
      const row = { id, lat: d.lat, categories: d.categories, climate: d.climate };
      const dossier = { best: [1] };
      assert.deepEqual(bestMonthsFor({ ...d.climate, ...dossier }, false, d).best, best, `${id}: the place page and its PDF`);
      assert.deepEqual(row.climate.best, best, `${id}: the country vote, the Ask table and lead`);
      assert.deepEqual(regionMonths([row]), best, `${id}: the region page`);
      for (const m of MONTHS) {
        assert.equal(monthRow(row, m).best, best.includes(m));
        assert.equal(guidedMonth(m)(row), good.includes(m), `${id} ${m}: Explore and Ask`);
        const shown = goodInMonth({ [id]: { ...d, city: 'X', image: { url: 'x' } } }, m).length === 1;
        assert.equal(shown, good.includes(m), `${id} ${m}: the circle's "Good in"`);
      }
    }
  });
});

test('the prerendered page names the months the app names', () => {
  const p = TRUTH_PLACES.SPU;
  const none = () => [];
  const { id: _id, lat, lon, iso2, ...shard } = p; // what a country file keeps of a record
  const ctx = {
    lang: 'en', costOf: () => null, destRow: () => shard, isTrail: () => false, isCycle: () => false, isLayer: () => false,
    destById: () => null, receiptsOfDest: none, nearPlaces: none, destByCity: () => null, receiptOfTrip: () => null,
    topTrips: none, journeysOfType: none, hasSection: () => false, generatedAt: () => null, regionName: () => null,
  };
  const dos = { id: 'SPU', slug: 'split', place: { name: 'Split', iso2: 'HR', lat, lon }, when: { best: [4] } };
  const months = (c) => JSON.stringify(destPage(dos, c)).match(/"label":"Best months","value":"([^"]*)"/)?.[1];
  assert.equal(OLD(() => months(ctx)), 'April', 'old: the dossier');
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  assert.equal(NEW(() => months(ctx)), monthYear(p).best.map((m) => names[m - 1]).join(', '));
  assert.equal(NEW(() => months({ ...ctx, destRow: () => null })), 'April', 'a place outside the catalogue keeps its dossier');
});

test('a trip without a weather answer: next month while old, the best month for its places when new', () => {
  const core = catalogue();
  const today = '2026-10-20';
  for (const d of Object.values(core.destinations)) d.rating = { score: 8 };
  const splitAndSki = ['SPU', 'gem:st-anton'];
  OLD(() => { for (const id of splitAndSki) assert.equal(bestMonth([core.destinations[id]], null, today), 11, id); });
  NEW(() => {
    const { destinations } = withCatalogueMonths(core);
    for (const id of splitAndSki) {
      const m = bestMonth([destinations[id]], null, today);
      assert.notEqual(m, 11, id);
      assert.ok(monthOk(destinations[id], m), `${id} ${m}`);
    }
  });
});

test('F-15: a stay over three months keeps its middle month, and its price request stays the same', () => {
  const req = atDates(DEFAULT_PRICE_REQUEST, '2026-08-28', '2026-10-03');
  assert.deepEqual(req.when.months, [8, 9, 10]);
  assert.deepEqual(atDates(DEFAULT_PRICE_REQUEST, '2026-12-28', '2027-01-03').when.months, [12, 1]);
  assert.deepEqual(atDates(DEFAULT_PRICE_REQUEST, '2026-05-01', '2026-05-04').when.months, [5]);
  assert.equal(requestKey(req), requestKey({ ...req, when: { ...req.when, months: [8, 10] } }), 'no price reads the list');
});

test('Ask: warm is still 20 degrees, warm water still 22', () => {
  assert.equal(WARM_C, 20);
  assert.equal(WATER_C, 22);
});

// Engine E5 (ROADMAP G4): the catalogue hands out one set of months, and every screen that
// names a month reads it. The places are real rows cut from the wire.
// Run: node --test tests/monthCatalogue.test.mjs (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { withFlags } from '../src/lib/flags.js';
import { withCatalogueMonths } from '../src/lib/monthCatalogue.js';
import { withMonths, monthYear, monthOk, bestMonthsOf } from '../src/lib/monthScore.js';
import { splitCatalogue, mergeCatalogue, buildRankTier, decodeRankTier } from '../src/lib/bootIndex.js';
import { withOriginRoutes } from '../src/lib/origins.js';
import { bestMonthsFor, shownGuard } from '../src/lib/heatRisk.js';
import { townGuide } from '../src/planner/days/townGuide.js';
import { monthOk as guidedMonth } from '../src/lib/guidedSearch.js';
import { monthRow, predicateOf, reasonsFor, WARM_C } from '../src/lib/ask/rank.js';
import { countryBest, withCountryMonths } from '../src/lib/countryMonths.js';
import { compareCountries } from '../src/lib/countryCompare.js';
import { buildCountryBriefs } from '../src/lib/countryBrief.js';
import { matchCountries } from '../src/lib/countryMatch.js';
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

/** The best months the guide on a planned day names (days/townGuide.js). */
const guideMonths = (destination, guard) => {
  const row = townGuide({ when: { best: [1, 2] } }, { destination, guard }).find((r) => r.key === 'when');
  return row.items.find((x) => x.months)?.months ?? [];
};

test('the guide on a planned day names the months of the place page, and its dossier\'s own when old', () => {
  for (const id of ALL) {
    const d = NEW(() => withCatalogueMonths(catalogue()).destinations[id]);
    for (const guard of [false, true]) {
      NEW(() => assert.deepEqual(guideMonths(d, guard), bestMonthsFor(d.climate, guard, d).best, `${id}, guard ${guard}`));
    }
    OLD(() => assert.deepEqual(guideMonths(TRUTH_PLACES[id], shownGuard({ children: 2 })), [1, 2], id));
  }
  NEW(() => assert.deepEqual(guideMonths({ id: 'found:x' }, false), [1, 2], 'a town without a climate keeps its dossier'));
});

/** The fixture's places as named, rated and photographed towns of a country. */
const inCountries = () => {
  const core = catalogue();
  for (const d of Object.values(core.destinations)) Object.assign(d, { country: d.iso2, categories: [...d.categories, 'romantic'], rating: { score: 8 }, image: { url: `u:${d.id}` } });
  return core;
};
const GUIDE = { best_months: [1, 2], best_time_note: 'January and February are ideal.' };

const codes = [...new Set(ALL.map((id) => TRUTH_PLACES[id].iso2))];
const inCountry = (destinations, cc) => Object.values(destinations).filter((d) => d.iso2 === cc);

test('every reader of a country gives the same months when new, and its own when old', () => {
  const { destinations } = NEW(() => withCatalogueMonths(inCountries()));
  const insights = Object.fromEntries(codes.map((cc) => [cc, GUIDE]));
  NEW(() => {
    const bestOf = Object.fromEntries(codes.map((cc) => [cc, countryBest(inCountry(destinations, cc))]));
    const briefs = buildCountryBriefs(destinations, insights);
    for (const cc of codes) {
      assert.ok(bestOf[cc].length, cc);
      assert.deepEqual(compareCountries({ names: [cc], destinations, insights })[0].best, bestOf[cc], `${cc}: the compare sheet`);
      assert.deepEqual(briefs.get(cc).bestMonths, bestOf[cc], `${cc}: the brief`);
      assert.deepEqual(withCountryMonths(GUIDE, cc, destinations).best_months, bestOf[cc], `${cc}: the trip's tips`);
    }
    // Help me choose shows no list: under one of the best months it says how many there are.
    // It names only countries with enough places for the question.
    const named = new Set();
    for (const month of MONTHS) {
      for (const c of matchCountries({ destinations, answers: { types: ['romantic'] }, month })) {
        named.add(c.country);
        const says = c.reasons.find((r) => r.key === 'match.bestMonth')?.vars.n;
        assert.equal(says, bestOf[c.country].includes(month) ? bestOf[c.country].length : undefined, `${c.country} ${month}: Help me choose`);
      }
    }
    assert.ok(named.has('IT') && named.has('ES') && named.size >= 8, `${named.size} countries named`);
  });
  OLD(() => {
    const old = inCountries().destinations;
    assert.equal(countryBest(inCountry(old, 'IT')), null);
    assert.equal(withCountryMonths(GUIDE, 'IT', old), GUIDE);
    assert.deepEqual(compareCountries({ names: ['IT'], destinations: old, insights })[0].best, [1, 2]);
    assert.deepEqual(buildCountryBriefs(old, insights).get('IT').bestMonths, [1, 2]);
  });
});

test('the country page and the day\'s tips draw those same months (vite, no browser)', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent', optimizeDeps: { noDiscovery: true } });
  // React says on every server render that a layout effect does not run there; the page draws the same without it.
  const say = console.error;
  console.error = (...a) => { if (!String(a[0]).includes('useLayoutEffect does nothing on the server')) say(...a); };
  try {
    const mod = {};
    for (const p of ['/src/lib/flags.js', '/src/i18n/index.jsx', '/src/lib/firstRunContext.js', '/src/browse/CountryPage.jsx', '/src/components/CountryIntel.jsx']) Object.assign(mod, await vite.ssrLoadModule(p));
    const E = React.createElement;
    const draw = (mode, destinations, el) => mod.withFlags({ E5: mode }, () => renderToStaticMarkup(E(mod.I18nProvider, null,
      E(mod.FirstRunContext.Provider, { value: { choices: {}, data: { destinations } } }, el))));
    const page = (mode, destinations, iso2) => [...draw(mode, destinations, E(mod.CountryPage, { iso2, rows: Object.values(destinations) })).matchAll(/class="mstrip-cell is-(\w+)"/g)]
      .slice(0, 12).map(([, state], i) => (state === 'good' ? i + 1 : 0)).filter(Boolean);
    const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const tips = (mode, destinations, country) => /<strong>([^<]*)\.<\/strong>/.exec(draw(mode, destinations, E(mod.CountryIntel, { rec: GUIDE, country, defaultOpen: true })))[1]
      .split(', ').map((name) => NAMES.indexOf(name) + 1);

    const { destinations } = NEW(() => withCatalogueMonths(inCountries()));
    for (const cc of codes) {
      const best = NEW(() => countryBest(inCountry(destinations, cc)));
      assert.deepEqual(page('new', destinations, cc), best, `${cc}: the country page`);
      assert.deepEqual(tips('new', destinations, cc), best, `${cc}: the day's tips`);
    }
    const old = inCountries().destinations;
    const votes = MONTHS.map((m) => inCountry(old, 'IT').filter((d) => d.climate.best.includes(m)).length);
    assert.deepEqual(page('old', old, 'IT'), MONTHS.filter((m) => votes[m - 1] >= Math.max(...votes) * 0.6), 'old: the vote');
    assert.deepEqual(tips('old', old, 'IT'), [1, 2]);
  } finally {
    console.error = say;
    await vite.close();
  }
});

test('a researched sentence stays only while it covers the months named above it', () => {
  NEW(() => {
    const { destinations } = withCatalogueMonths(inCountries());
    const best = countryBest(Object.values(destinations).filter((d) => d.iso2 === 'IT'));
    const said = (best_months) => withCountryMonths({ best_months, best_time_note: 'x' }, 'IT', destinations).best_time_note;
    assert.equal(said(MONTHS), 'x');
    assert.equal(said(best), 'x');
    assert.equal(said(best.slice(1)), null);
    assert.equal(withCountryMonths(null, 'IT', destinations), null);
    assert.equal(withCountryMonths(GUIDE, 'nowhere', destinations), GUIDE, 'no scored places: the researched list');
  });
});

test('while a part of a country is still a light record the screens keep the answer they had', () => {
  NEW(() => {
    const core = inCountries();
    const { lite } = tierOf(core);
    const full = withCatalogueMonths(core).destinations;
    const italy = ALL.filter((id) => TRUTH_PLACES[id].iso2 === 'IT');
    assert.equal(countryBest(italy.map((id) => lite.destinations[id])), null);
    assert.equal(countryBest(italy.map((id, i) => (i ? lite.destinations[id] : full[id]))), null, 'one place in full');
    assert.ok(countryBest(italy.map((id) => full[id])));
  });
});

test('B2: Ask reads the month for who travels, as Explore does, and for anyone while old', () => {
  const { destinations } = NEW(() => withCatalogueMonths(catalogue()));
  const rows = Object.values(destinations);
  const passes = (month, who, budget = {}) => predicateOf({ facets: { month }, budget }, { rows, byId: new Map(), guided: null, who });
  const kids = { avoid: [], children: 2, babies: 0 };
  for (const who of [kids, { avoid: ['heat'], children: 0, babies: 0 }, { avoid: ['crowds'], children: 0, babies: 1 }]) {
    let moved = 0;
    for (const m of MONTHS) {
      const [ask, anyone] = [passes(m, who), passes(m, null)];
      NEW(() => rows.forEach((p) => {
        assert.equal(ask(p), guidedMonth(m, who)(p), `${p.id} ${m}`);
        if (ask(p) !== anyone(p)) moved += 1;
      }));
      OLD(() => rows.forEach((p) => assert.equal(ask(p), anyone(p), `${p.id} ${m}: old`)));
    }
    assert.ok(moved > 0, 'who travels reaches the filter');
  }
  NEW(() => {
    // The children a question names count when the settings have none.
    for (const p of rows) assert.equal(passes(6, null, { children: 2 })(p), guidedMonth(6, kids)(p), p.id);
    // Of a season, the pick speaks about the first month that is good for them.
    const season = { facets: {}, monthRange: [6, 7, 8, 9], budget: {} };
    for (const p of rows) {
      const said = reasonsFor(p, season, { rows, byId: new Map(), guided: null, who: kids }).find((r) => r.k === 'month').m;
      assert.equal(said, season.monthRange.find((m) => guidedMonth(m, kids)(p)) || 6, p.id);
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

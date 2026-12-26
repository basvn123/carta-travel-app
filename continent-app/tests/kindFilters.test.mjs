// K1, Explore's final round: the filter engine for the six kinds
// (filters/kindFilters.js), its lists (kindDefs.js), its words and its address.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nl } from '../src/i18n/nl.js';
import { KIND_DEFS } from '../src/browse/filters/kindDefs.js';
import { tripThemes } from '../src/lib/trailCards.js';
import {
  KINDS, activeCount, applyFilters, counts, definition, drop, dropOne, emptyState, isTouched, kindOf, monthOf,
  rangeWord, readAddress, setMonth, setRange, spanSteps, stateToXf, stepsSpan, tags, toggleCountry, toggleOption,
  warmIndex, writeAddress, xfToState,
} from '../src/browse/filters/kindFilters.js';

const t = (k, v = {}) => Object.entries(v).reduce((s, [a, b]) => s.replaceAll(`{${a}}`, b), nl[k] ?? `MISSING ${k}`);
const words = { t, lang: 'nl', month: 10 };
const on = (kind, ...ids) => ids.reduce((s, id) => toggleOption(kind, s, id), emptyState());

const trail = (id, country, km, g, extra = {}) => ({ id, country, distance_m: km == null ? null : km * 1000, f: { g, hl: extra.hl || [] }, is_loop: !!extra.loop, ascent_m: extra.up, reasons: extra.reasons });
const TRAILS = [
  trail('a', 'IT', 4, 'easy', { loop: true, hl: ['lake'] }),
  trail('b', 'IT', 12, 'hard', { hl: ['lake', 'summit'], up: 900 }),
  trail('c', 'FR', 12, 'easy', { reasons: [{ code: 'waterfall' }], up: 300 }),
  trail('d', 'FR', null, 'moderate', { loop: true }),
  trail('e', 'CH', 60, 'very_hard', { loop: true, hl: ['summit'], up: 4000 }),
  trail('f', null, 8, null),
];
const ids = (rows) => rows.map((r) => r.id).join('');

test('six kinds, routes read as trails, and every id and word is there', () => {
  assert.deepEqual(Object.keys(KIND_DEFS), [...KINDS]);
  assert.equal(kindOf('routes'), 'trails');
  assert.equal(kindOf('trips'), 'places');
  for (const k of KINDS) {
    const def = definition(k);
    const blocks = def.blocks.flatMap((b) => [b, ...(b.more || [])]);
    const all = blocks.flatMap((b) => (b.options || []).map((o) => o.id));
    assert.equal(new Set(all).size, all.length, `${k}: an option id twice`);
    assert.equal(def.options.size, all.length);
    for (const b of blocks) {
      for (const key of [b.label, b.drawn, b.photo, b.facts, b.land, b.range?.labelKey, ...(b.options || []).map((o) => o.labelKey)]) {
        if (key) assert.ok(nl[key], `${k}: no word for ${key}`);
      }
      if (b.range) assert.deepEqual([...b.range.edges].sort((x, y) => x - y), b.range.edges);
    }
    assert.ok(nl[`kf.show.${k}`] && nl[`kf.show.${k}1`]);
  }
});

test('nothing on is the same array; order and objects are kept', () => {
  assert.equal(applyFilters(TRAILS, 'trails', emptyState()), TRAILS);
  assert.deepEqual(applyFilters(null, 'trails', on('trails', 'loop')), []);
  const out = applyFilters(TRAILS, 'trails', on('trails', 'loop'));
  assert.equal(ids(out), 'ade');
  assert.equal(out[0], TRAILS[0]);
});

test('one of a group is enough, facts all have to hold, an unknown value is out only when asked', () => {
  assert.equal(ids(applyFilters(TRAILS, 'trails', on('trails', 'easy', 'hard'))), 'abc');
  assert.equal(ids(applyFilters(TRAILS, 'trails', on('trails', 'water', 'summit'))), 'b');
  assert.equal(ids(applyFilters(TRAILS, 'trails', on('trails', 'waterfall'))), 'c', 'a reason counts as passing it');
  assert.equal(ids(applyFilters(TRAILS, 'trails', setRange(emptyState(), 'km', [null, 12]))), 'abcf');
  assert.equal(ids(applyFilters(TRAILS, 'trails', setRange(emptyState(), 'km', [12, null]))), 'bce');
  // Easy to very hard and alpine stand in two blocks and are one group.
  assert.equal(ids(applyFilters(TRAILS, 'trails', on('trails', 'easy', 'alpine'))), 'ac');
});

// D10: a place without a price is never in a price range, and the pane says how many it leaves out.
test('a range counts the rows it leaves out for having no value, and only those it alone keeps out', () => {
  const rows = [trail('a', 'AL', 4, 'easy'), { ...trail('b', 'AL', 9, 'easy'), distance_m: null }, { ...trail('c', 'IT', 9, 'easy'), distance_m: null }, trail('d', 'AL', 30, 'easy')];
  const short = setRange(emptyState(), 'km', [null, 12]);
  assert.equal(ids(applyFilters(rows, 'trails', short)), 'a');
  assert.equal(counts(rows, 'trails', short).blank.km, 2);
  assert.equal(counts(rows, 'trails', toggleCountry(short, 'AL')).blank.km, 1);
  assert.equal(counts(rows, 'trails', emptyState()).blank.km, 0, 'nothing asked, nothing left out');
});

// 488 of the 17,404 published walks are drawn summit to valley (2026-12-25); their small ascent put them among the flat ones.
test('a walk drawn downhill is filtered on the climb its card prints', () => {
  const korab = { ...trail('k', 'AL', 9, 'hard', { up: 7 }), descent_m: 1423 };
  const loop = { ...trail('l', 'AL', 9, 'hard', { up: 700 }), descent_m: 700 };
  assert.equal(ids(applyFilters([korab, loop], 'trails', setRange(emptyState(), 'up', [1000, null]))), 'k');
  assert.equal(ids(applyFilters([korab, loop], 'trails', setRange(emptyState(), 'up', [null, 100]))), '');
  assert.ok(tripThemes(korab, null).has('mountains'));
});

test('countries: any of them, or all but them; a row without one is not one of them', () => {
  const s = toggleCountry(toggleCountry(emptyState(), 'IT'), 'CH');
  assert.equal(ids(applyFilters(TRAILS, 'trails', s)), 'abe');
  assert.equal(ids(applyFilters(TRAILS, 'trails', { ...s, not: true })), 'cdf');
  assert.equal(toggleCountry(toggleCountry({ ...s, not: true }, 'IT'), 'CH').not, false, 'no country left, nothing to turn round');
});

test('every count is what the list would hold', () => {
  const kind = 'trails';
  const states = [emptyState(), on(kind, 'easy'), setRange(on(kind, 'easy', 'loop'), 'km', [2, 14]),
    toggleCountry(on(kind, 'loop'), 'IT'), setRange(on(kind, 'hard', 'summit'), 'up', [500, null])];
  const def = definition(kind);
  for (const s of states) {
    const c = counts(TRAILS, kind, s);
    assert.equal(c.total, applyFilters(TRAILS, kind, s).length);
    for (const [id, o] of def.options) {
      if (s.on.includes(id)) continue;
      // Inside a group the figure is that option by itself.
      const rest = o.group < 0 ? s : { ...s, on: s.on.filter((x) => def.options.get(x).group !== o.group) };
      assert.equal(c.option[id], applyFilters(TRAILS, kind, toggleOption(kind, rest, id)).length, `${id} on ${JSON.stringify(s)}`);
    }
    for (const [cc, n] of c.country) assert.equal(n, applyFilters(TRAILS, kind, { ...s, cc: [cc], not: false }).length);
    for (const [id, r] of def.ranges) {
      const open = applyFilters(TRAILS, kind, setRange(s, id, null)).filter((x) => Number.isFinite(r.get(x))).length;
      assert.equal(c.bars[id].reduce((x, y) => x + y, 0), open, `${id}: the bars leave out their own limits`);
    }
  }
});

test('nothing fits: the one filter to drop is the one that leaves the most', () => {
  const s = toggleCountry(on('trails', 'easy', 'loop'), 'CH');
  assert.equal(counts(TRAILS, 'trails', s).total, 0);
  assert.deepEqual(dropOne(TRAILS, 'trails', s), { id: 'o:easy', total: 1 });
  assert.equal(ids(applyFilters(TRAILS, 'trails', drop('trails', s, 'o:easy'))), 'e');
  assert.equal(dropOne(TRAILS, 'trails', emptyState()), null);
});

test('handles and ranges say the same', () => {
  const edges = [0, 5, 10, 20, 50];
  assert.equal(stepsSpan(edges, 0, 4), null);
  assert.deepEqual(stepsSpan(edges, 1, 2), [5, 20]);
  assert.deepEqual(stepsSpan(edges, 0, 0), [null, 5]);
  assert.deepEqual(stepsSpan(edges, 4, 4), [50, null]);
  for (let a = 0; a < 5; a += 1) for (let z = a; z < 5; z += 1) assert.deepEqual(spanSteps(edges, stepsSpan(edges, a, z)), [a, z]);
  assert.deepEqual(spanSteps(edges, [7, 30]), [1, 3], 'a figure from an old link lands on its step');
});

test('months: open always stands on one, pick waits for one, mask filters by itself', () => {
  const beach = (id, warm) => ({ id, cc: 'GR', sea_temp: Array.from({ length: 12 }, (_, i) => (i === 7 ? warm : 14)) });
  const beaches = [beach('a', 26), beach('b', 20), { id: 'c', cc: 'GR' }];
  const warm = setRange(emptyState(), 't', [24, null]);
  assert.equal(ids(applyFilters(beaches, 'beaches', setMonth('beaches', warm, 8))), 'a');
  assert.equal(ids(applyFilters(beaches, 'beaches', warm, { month: 1 })), '');
  assert.equal(monthOf('beaches', emptyState(), { month: 5 }), 5);
  assert.equal(monthOf('places', emptyState(), { month: 5 }), null);
  assert.equal(activeCount('beaches', setMonth('beaches', emptyState(), 8)), 0, 'a month alone is no filter');
  assert.ok(isTouched('beaches', setMonth('beaches', emptyState(), 8)));

  const place = { id: 'p', iso2: 'IT', taste: { tmax_by_month: Array(12).fill(22) } };
  assert.equal(ids(applyFilters([place], 'places', setRange(emptyState(), 't', [26, null]))), 'p', 'no month yet, nothing filtered');
  const hot = setMonth('places', setRange(setMonth('places', emptyState(), 7), 't', [26, null]), null);
  assert.deepEqual(hot, emptyState(), 'the temperature leaves with its month');

  const peaks = [{ id: 'x', cc: 'CH', season: { months: [7, 8] } }, { id: 'y', cc: 'CH', season: { months: [7], snowbound: true } }];
  assert.equal(ids(applyFilters(peaks, 'mountains', setMonth('mountains', emptyState(), 7))), 'x');
  assert.equal(activeCount('mountains', setMonth('mountains', emptyState(), 7)), 1);
});

test('saved is its own column: a new bookmark counts at once', () => {
  const rows = [{ id: 'a', iso2: 'IT' }, { id: 'b', iso2: 'IT' }];
  const s = on('places', 'saved');
  assert.equal(ids(applyFilters(rows, 'places', s, { saved: new Set(['a']) })), 'a');
  assert.equal(ids(applyFilters(rows, 'places', s, { saved: new Set(['a', 'b']) })), 'ab');
  assert.equal(counts(rows, 'places', emptyState(), { saved: new Set(['b']) }).option.saved, 1);
});

test('the index can be read in slices, with the same answer', () => {
  const rows = Array.from({ length: 1500 }, (_, i) => trail(`${i}`, i % 2 ? 'IT' : 'FR', i % 30, i % 3 ? 'easy' : 'hard'));
  const jobs = [];
  const stop = warmIndex(rows, 'trails', {}, (fn) => { jobs.push(fn); return () => jobs.splice(0); });
  let n = 0;
  while (jobs.length) { jobs.shift()(); n += 1; }
  assert.equal(n, 3);
  assert.equal(counts(rows, 'trails', on('trails', 'hard')).total, 500);
  stop();
  // Asked before it was ready, it finishes on the spot.
  const again = rows.slice();
  warmIndex(again, 'trails', {}, () => () => {});
  assert.equal(counts(again, 'trails', on('trails', 'hard')).total, 500);
});

test('the words', () => {
  const s = toggleCountry(setRange(setRange(on('trails', 'loop'), 'km', [4, 18]), 's', [8, null]), 'IT');
  assert.deepEqual(tags('trails', s, words).map((x) => x.label), ['Lengte 4 tot 18 km', 'Rondje', 'Score vanaf 8', 'Italië']);
  assert.equal(rangeWord(definition('trails').ranges.get('km'), null, words), 'Alles');
  const sea = setRange(emptyState(), 't', [22, null]);
  assert.deepEqual(tags('beaches', sea, words).map((x) => x.label), ['Zeewater vanaf 22° in okt']);
  assert.ok(tags('places', setRange(emptyState(), 'e', [null, 100]), words)[0].bare, 'a price stands without its name');
  assert.equal(tags('trails', { ...toggleCountry(emptyState(), 'IT'), not: true }, words)[0].label, t('settings.countryNot', { country: 'Italië' }));
});

const round = (kind, s) => { const q = new URLSearchParams(); writeAddress(kind, s, q); return [q.toString(), readAddress(kind, `?${q}`)]; };
test('the address: what is written is read back, and old links keep working', () => {
  const s = setMonth('beaches', toggleCountry(setRange(setRange(on('beaches', 'sand', 'clean'), 'm', [100, 1000]), 't', [22.5, null]), 'GR'), 8);
  const [q, back] = round('beaches', s);
  assert.equal(q, 'fr=m.100-1000_t.22.5-&fo=sand.clean&fm=8&fc=GR');
  assert.deepEqual(back, s);
  assert.deepEqual(round('trails', { ...toggleCountry(emptyState(), 'IT'), not: true })[1], { ...toggleCountry(emptyState(), 'IT'), not: true });
  assert.deepEqual(readAddress('trails', '?cat=trails&dn=it').cc, ['IT'], "a layer's old country link");
  assert.deepEqual(readAddress('trails', '?fr=km.18-4_nope.1-2_h.x&fo=nope&fm=8'), emptyState(), 'what is not ours is not read; hikes have no month');
  const params = new URLSearchParams('cat=trails&fo=loop&xs=rating');
  assert.equal(writeAddress('trails', emptyState(), params).toString(), 'cat=trails&xs=rating');

  const old = readAddress('places', '?xk=sea,town&xb=100&xt=20,25&xq=8&xp=cq&xg=1&xc=IT,FR&xo=1&xv=excellent');
  assert.deepEqual(old.r, { e: [null, 100], t: [20, 30], s: [8, null] });
  assert.deepEqual(new Set(old.on), new Set(['sea', 'town', 'nocar', 'quiet', 'gem', 'top']));
  assert.deepEqual([old.cc, old.not], [['IT', 'FR'], true]);
  assert.deepEqual(round('places', old)[1], old);
  assert.deepEqual(readAddress('places', '?xp=e').r.e, [null, 70], 'under 70 a day');
  const other = new URLSearchParams('xv=very_good');
  assert.equal(writeAddress('places', emptyState(), other).get('xv'), 'very_good', "another band stays the list's own");
});

test("places: ExploreTab's own fields and back", () => {
  const xf = { vibe: 'art', area: null, picks: ['sea'], budget: 120, temps: ['25'], minScore: 8, minMatch: null, nocar: true, quiet: false, verdicts: ['excellent'] };
  const app = { gemOnly: true, unescoOnly: false, showFavOnly: false, countryFilter: ['PT'], countryNot: false, month: 6 };
  const s = xfToState(xf, app);
  assert.deepEqual(s.r, { e: [null, 120], t: [25, 30], s: [8, null] });
  assert.deepEqual(new Set(s.on), new Set(['sea', 'nocar', 'gem', 'top']));
  const back = stateToXf(s, xf);
  assert.equal(back.xf.vibe, 'art', 'what the pane does not draw is left alone');
  assert.deepEqual([back.xf.tempMin, back.xf.tempMax, back.xf.temps], [25, 30, []]);
  assert.deepEqual(xfToState(back.xf, back.app), s);
  assert.deepEqual(back.app, app);
  assert.deepEqual(stateToXf(emptyState(), { ...xf, verdicts: ['very_good'] }).xf.verdicts, ['very_good']);
});

test('the pane leaves no filter without a door to it', () => {
  const src = fs.readFileSync(new URL('../src/browse/filters/KindFilterSheet.jsx', import.meta.url), 'utf8');
  const art = fs.readFileSync(new URL('../src/browse/filters/filterArt.jsx', import.meta.url), 'utf8');
  for (const k of KINDS) {
    for (const b of definition(k).blocks) {
      if (b.drawn) for (const o of b.options) assert.match(art, new RegExp(`\\b${o.id}: <`), `no drawing for ${o.id}`);
      if (b.photo) for (const o of b.options) assert.match(src, new RegExp(`\\b${o.id}: \\w+Photo`), `no photo for ${o.id}`);
      if (b.facts) for (const o of b.options) assert.match(art, new RegExp(`\\b${o.icon}: <`), `no icon for ${o.id}`);
    }
  }
});

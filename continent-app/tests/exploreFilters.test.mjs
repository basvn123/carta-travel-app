// G12, Explore top round 2 (decision.md section 2): the filters' model, the
// shortcuts' one label, the store Lane 2's band reads and the tab's wiring.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PICKS, SHORTCUTS, SORT_OPTIONS, labelForApplied, parsePicks, rankVibe, shortcutOn, shortcutPatch, sortOptionsFor, sortShown,
} from '../src/browse/filters/filterModel.js';
import {
  applyShortcut, closeFilters, filtersState, openFilters, publishFilters, setFilterHandlers,
} from '../src/browse/filters/filtersStore.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const t = (k, v = {}) => `${k}${Object.keys(v).length ? JSON.stringify(v) : ''}`;

test('the picks read the place itself, and the guided search for a feel', () => {
  const guided = { d: { a: { v: { hiking: 70, oldtown: 60 } }, b: { v: { hiking: 70 } } } };
  const coast = { id: 'a', iso2: 'IT', categories: ['coast'], place: { class: 'town' } };
  const balaton = { id: 'c', iso2: 'HU', categories: ['coast'], place: { class: 'village' } };
  assert.ok(PICKS.sea.test(coast, guided) && !PICKS.lake.test(coast, guided));
  assert.ok(!PICKS.sea.test(balaton, guided), 'a landlocked coast is a lake shore');
  assert.ok(PICKS.lake.test(balaton, guided));
  assert.ok(PICKS.hiking.test(coast, guided) && PICKS.oldtown.test(coast, guided));
  assert.ok(!PICKS.oldtown.test({ id: 'b', categories: [] }, guided));
  assert.ok(PICKS.city.test({ id: 'm', place: { class: 'metro' } }, guided), 'a metro is a city');
  assert.ok(!PICKS.hiking.test(coast, null), 'a vibe pick waits for the guided data');
  assert.deepEqual(parsePicks(['beach', 'island', 'city', 'island']), ['city', 'island']);
  assert.equal(rankVibe(['city', 'hiking']), 'hiking');
  assert.equal(rankVibe(['city']), null);
});

test('the sort is the seven of round 2 (G12 map view)', () => {
  assert.deepEqual(SORT_OPTIONS.map((o) => o.key), ['beauty', 'rating', 'cost', 'costDesc', 'distance', 'gemsFirst', 'name']);
  assert.equal(sortShown('country'), 'beauty');
  assert.equal(sortShown('cost'), 'cost');
  // For you (the active style's taste) leads once there is a taste; without
  // one an old For you link reads as Best match.
  // Distance waits for a From place.
  assert.deepEqual(sortOptionsFor(true).map((o) => o.key), ['foryou', 'beauty', 'rating', 'cost', 'costDesc', 'gemsFirst', 'name']);
  assert.deepEqual(sortOptionsFor(false, { name: 'X' }).map((o) => o.key), SORT_OPTIONS.map((o) => o.key));
  assert.equal(sortShown('foryou', true), 'foryou');
  assert.equal(sortShown('foryou'), 'beauty');
});

test('a shortcut sets one filter and its chip wears the shortcut words', () => {
  assert.deepEqual(SHORTCUTS.map((s) => s.id), ['top', 'hiking', 'oldtown', 'sea', 'island', 'lake', 'gems']);
  const xf = { verdicts: [], picks: [] };
  assert.deepEqual(shortcutPatch('top', true, xf), { xf: { verdicts: ['excellent'] } });
  assert.deepEqual(shortcutPatch('gems', true, xf), { gemOnly: true });
  assert.deepEqual(shortcutPatch('hiking', true, { picks: ['sea'] }), { xf: { picks: ['sea', 'hiking'] } });
  assert.deepEqual(shortcutPatch('hiking', false, { picks: ['sea', 'hiking'] }), { xf: { picks: ['sea'] } });
  assert.ok(shortcutOn('top', { xf: { verdicts: ['excellent'] } }));
  assert.ok(!shortcutOn('top', { xf: { verdicts: ['very_good'] } }));
  assert.ok(shortcutOn('hiking', { xf: { picks: ['hiking'] } }));
  // One label before and after applying (proposal B, labelForApplied).
  for (const s of SHORTCUTS) {
    const key = s.id === 'top' ? 'rating' : s.id === 'gems' ? 'gem' : `p:${s.id}`;
    assert.equal(labelForApplied(key, t, { verdicts: ['excellent'] }), s.labelKey, s.id);
  }
  assert.equal(labelForApplied('rating', t, { verdicts: ['very_good'] }), null);
});

test('the store: open, publish and applyShortcut reach the tab', () => {
  const calls = [];
  setFilterHandlers({ applyShortcut: (id, on) => calls.push([id, on]) });
  applyShortcut('sea');
  applyShortcut('sea', false);
  assert.deepEqual(calls, [['sea', true], ['sea', false]]);
  publishFilters({ count: 2, total: 46, shortcuts: [{ id: 'sea', label: 'By the sea', on: true }] });
  const a = filtersState();
  publishFilters({ count: 2, total: 46, shortcuts: [{ id: 'sea', label: 'By the sea', on: true }] });
  assert.equal(filtersState(), a, 'no change, no new state');
  openFilters();
  assert.equal(filtersState().isOpen, true);
  closeFilters();
  assert.equal(filtersState().isOpen, false);
});

test('the tab: one engine for the address, the list, the chips and the pane (K1, the final round)', () => {
  const tab = read('src/browse/ExploreTab.jsx');
  assert.match(tab, /readAddress\('places', q\)/);
  assert.match(tab, /writeAddress\('places', state, q\)/);
  assert.match(tab, /<FilterChips kind="places" state=\{state\}/);
  assert.match(tab, /<FilterSheet kind="places" rows=\{base\} ctx=\{ctx\} state=\{state\}/);
  assert.match(tab, /setFilterHandlers\(\{ applyShortcut/);
  assert.match(read('src/browse/explore/useExploreRows.js'), /applyFilters\(base, 'places', dstate, ctx\)/);
});

test('every filters key exists in all six languages, without dashes', () => {
  const en = read('src/i18n/en.js');
  const keys = [...en.matchAll(/"((?:filters|kf)\.[\w.]+)":/g)].map((m) => m[1]);
  assert.ok(keys.length >= 100);
  for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
    const cat = read(`src/i18n/${lang}.js`);
    for (const k of keys) {
      const line = cat.split(/\r?\n/).find((l) => l.includes(`"${k}"`));
      assert.ok(line, `${lang} ${k}`);
      assert.doesNotMatch(line, /[–—]/, `${lang} ${k}`);
    }
  }
});

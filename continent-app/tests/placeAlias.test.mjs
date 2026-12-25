// D15: one place, one page. An id of a retired page that comes in from
// outside (the address, a share link, a list, the catalogue files, Ask, the
// server) opens the page that stands for it. The trips and what this browser
// kept are in placeSettle.test.mjs.
// Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  isRetiredPlace, resolvePlaceId, resolvePlaceText, resolvePlaceAddress, resolvePlacePath, dropRetiredPlaces,
} from '../src/lib/placeAlias.js';
import { movedPath } from '../src/lib/urlScheme.js';
import { cardKey } from '../src/lib/prerenderShell.js';
import { bootPaths } from '../src/lib/pathBoot.js';
import { readFavList, parseFavKey } from '../src/lib/favorites.js';
import { splitCatalogue, mergeCatalogue } from '../src/lib/bootIndex.js';
import { settleIndex, querySearchIndex } from '../src/lib/searchIndex.js';
import { makeRetriever } from '../src/lib/ask/retrieve.js';
import { settlingFetch } from '../src/lib/placeFetch.js';
import { onRequest } from '../functions/[[path]].js';

const MAP = JSON.parse(readFileSync(new URL('../config/place-aliases.json', import.meta.url), 'utf8')).aliases;
const WIRE = new URL('../public/app_data.json', import.meta.url);

test('the nine retired pages, each with the page that stands for it', () => {
  assert.deepEqual(Object.fromEntries(MAP.map((r) => [r.from, resolvePlaceId(r.from)])), {
    'gem:aubeterre-sur-dronne-fr': 'gem:aubeterre-sur-dronne',
    'gem:montreuil-bellay-fr': 'gem:montreuil-bellay',
    'gem:moncontour-fr': 'gem:moncontour',
    'gem:plombieres-les-bains-fr': 'gem:plombieres-les-bains',
    'gem:brugnato-it': 'gem:brugnato',
    'gem:seborga-it': 'gem:seborga',
    'gem:lampedusa': 'LMP',
    'gem:elafonisos': 'gem:elafonisos-simos',
    'gem:giglio-castello': 'gem:giglio',
  });
  for (const r of MAP) assert.equal(isRetiredPlace(r.to), false, `${r.to} stands for a page and is retired itself`);
});

test('neighbours and the airports of one city keep their own pages', () => {
  for (const id of ['gem:elba-portoferraio', 'gem:portoferraio', 'gem:benbulbin-sligo', 'gem:sligo', 'gem:lednice',
    'gem:lednice-valtice', 'gem:valtice', 'FCO', 'CIA', 'MXP', 'BGY', 'CDG', 'ORY', 'LHR', 'STN', '', null, undefined]) {
    assert.equal(resolvePlaceId(id), id);
  }
});

test('an id inside a text is replaced only where it ends', () => {
  assert.equal(resolvePlaceText('dest:gem:elafonisos'), 'dest:gem:elafonisos-simos');
  assert.equal(resolvePlaceText('gem:elafonisos-simos,gem:brugnato'), 'gem:elafonisos-simos,gem:brugnato');
  assert.equal(resolvePlaceText('gem:brugnato-it,gem:brugnato'), 'gem:brugnato,gem:brugnato');
  assert.equal(resolvePlaceAddress('#dest=gem%3Alampedusa&tab=stay'), '#dest=LMP&tab=stay');
  assert.equal(resolvePlaceAddress('#dest=gem%3aseborga-it'), '#dest=gem%3Aseborga');
});

/* ---- the address ---- */

function open(href) {
  const u = new URL(href, 'https://viantra.test');
  const loc = { pathname: u.pathname, search: u.search, hash: u.hash, replace: () => {} };
  const hist = {
    state: null,
    replaceState: (_s, _t, to) => { const n = new URL(to, u); Object.assign(loc, { pathname: n.pathname, search: n.search, hash: n.hash }); },
  };
  bootPaths(loc, hist, false, null);
  return `${loc.pathname}${loc.search}${loc.hash}`;
}

test('an old address opens the kept page: hash, list link and page path', () => {
  assert.equal(open('/#dest=gem%3Abrugnato-it&tab=stay'), '/#dest=gem%3Abrugnato&tab=stay');
  assert.equal(open('/#dest=gem:lampedusa'), '/#dest=LMP');
  assert.equal(open('/?fav=dest:gem:seborga-it,PSA'), '/?fav=dest:gem:seborga,PSA');
  assert.equal(open('/italy/brugnato-it'), '/#dest=gem%3Abrugnato');
  assert.equal(open('/nl/italy/giglio-castello'), '/nl/#dest=gem%3Agiglio');
  // An address that names no retired page is not touched.
  assert.equal(open('/?fav=dest:PSA#dest=gem:brugnato'), '/?fav=dest:PSA#dest=gem:brugnato');
});

test('a list link that names both pages keeps the place once', () => {
  assert.deepEqual([...readFavList(['dest:gem:seborga-it', 'gem:seborga', 'gem:lampedusa', 'dest:LMP'])].map((k) => parseFavKey(k).id),
    ['gem:seborga', 'LMP']);
});

test('every old page path moves to the kept page, in each language, and no kept path moves', () => {
  for (const { path: [old, kept] } of MAP) {
    assert.equal(movedPath(`/${old}`), `/${kept}`);
    assert.equal(movedPath(`/de/${old}`), `/de/${kept}`);
    assert.equal(movedPath(`/${old}/cost`), `/${kept}/cost`);
    assert.equal(movedPath(`/${kept}`), null);
    assert.equal(cardKey(`/og/p/en/${old}.png`), `og/en/${kept}.png`);
  }
  assert.equal(movedPath('/italy'), null);
  assert.equal(movedPath('/'), null);
  assert.equal(resolvePlacePath('italy/pisa'), null);
});

test('the server answers an old page with the address of the kept one, the query kept', async () => {
  const ask = (path, method = 'GET') => onRequest({
    request: new Request(`https://viantra.test${path}`, { method }),
    env: {}, next: async () => new Response('next', { status: 200 }), waitUntil: () => {},
  });
  const moved = await ask('/italy/lampedusa-2?utm=x');
  assert.equal(moved.status, 301);
  assert.equal(moved.headers.get('location'), '/italy/lampedusa?utm=x');
  assert.equal((await ask('/italy/lampedusa')).status, 200);
});

/* ---- the catalogue files: today's still hold both pages ---- */

test('today\'s files and the next ones give the same catalogue, whatever is stored', () => {
  const now = JSON.parse(readFileSync(WIRE, 'utf8'));
  const keep = new Set(MAP.flatMap((r) => [r.from, r.to]));
  // "Today": both rows, and one in forty of the rest. A retired row is made
  // from the kept one once the shipped file has dropped it.
  const both = Object.fromEntries(Object.entries(now.destinations).filter(([id], i) => keep.has(id) || i % 40 === 0));
  for (const r of MAP) both[r.from] ||= { ...now.destinations[r.to], id: r.from };
  const next = { ...both };
  dropRetiredPlaces(next);
  const load = (all) => {
    const { boot, chunks } = splitCatalogue({ meta: now.meta, destinations: all });
    return mergeCatalogue(boot, chunks).core.destinations;
  };
  const wires = { today: load(both), next: load(next) };
  assert.deepEqual(Object.keys(wires.today).sort(), Object.keys(wires.next).sort());
  for (const [name, rows] of Object.entries(wires)) {
    for (const r of MAP) {
      assert.ok(rows[r.to], `${name}: ${r.to}`);
      assert.equal(rows[r.from], undefined, `${name}: ${r.from} still has a page`);
      for (const stored of [r.from, r.to]) assert.equal(rows[resolvePlaceId(stored)].id, r.to, `${name}, stored ${stored}`);
    }
  }
});

test('a retired row stays while its kept page is not in the file', () => {
  const table = { 'gem:lampedusa': 1, 'gem:brugnato-it': 1, 'gem:brugnato': 1 };
  assert.equal(dropRetiredPlaces(table), 1);
  assert.deepEqual(Object.keys(table), ['gem:lampedusa', 'gem:brugnato']);
  assert.equal(dropRetiredPlaces(null), 0);
});

test('the search box finds a place once under both names', () => {
  const index = settleIndex({ regions: {}, entries: {
    brugnato: [['d', 'gem:brugnato'], ['d', 'gem:brugnato-it']], lampedusa: [['d', 'gem:lampedusa']], pisa: [['d', 'PSA']],
  } });
  assert.deepEqual(index.entries.brugnato, [['d', 'gem:brugnato']]);
  assert.deepEqual([...querySearchIndex(index, 'Lampedusa').ids], ['LMP']);
  assert.equal(settleIndex(null), null);
});

/* ---- Ask ---- */

test('an Ask index built before the merge answers with the kept page, once', async () => {
  const retrieve = makeRetriever({
    bm25: () => null,
    fetchImpl: async () => new Response(JSON.stringify({
      hits: {
        dest: [['p1', 'gem:lampedusa', 0.9, '', ''], ['p2', 'LMP', 0.8, '', ''], ['p3', 'PSA', 0.7, '', '']],
        highlight: [['p4', 'gem:lampedusa', 0.9, 'Rabbit Beach', 'Rabbit Beach']],
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } }),
  });
  const { retrieved } = await retrieve({ facets: {}, words: [] }, 'island beaches');
  const text = JSON.stringify([...retrieved]);
  assert.deepEqual([...retrieved.keys()].sort(), ['LMP', 'PSA']);
  assert.deepEqual(retrieved.get('LMP').pids, ['p4'], 'the passage of the old page belongs to the kept one');
  assert.ok(!text.includes('gem:lampedusa'), text);
});

/* ---- the database ---- */

test('a database answer names kept pages only; the three tables with their own reader pass whole', async () => {
  const answer = (body, type = 'application/json') => async () => new Response(JSON.stringify(body), {
    status: 200, headers: { 'content-type': type, 'content-length': '9', 'x-total': '1' },
  });
  const rows = [{ id: 7, dest_id: 'gem:brugnato-it' }, { id: 8, dest_id: 'PSA' }];
  const res = await settlingFetch(answer(rows))('https://db.test/rest/v1/visited?select=*');
  assert.deepEqual(await res.json(), [{ id: 7, dest_id: 'gem:brugnato' }, { id: 8, dest_id: 'PSA' }]);
  assert.equal(res.headers.get('x-total'), '1');
  assert.equal(res.headers.get('content-length'), null);
  for (const table of ['trip_plan_stops', 'day_plans', 'account_things']) {
    assert.deepEqual(await (await settlingFetch(answer(rows))(`https://db.test/rest/v1/${table}?select=*`)).json(), rows);
  }
  // Sign-in answers are never read here.
  assert.deepEqual(await (await settlingFetch(answer(rows))('https://db.test/auth/v1/user')).json(), rows);
});

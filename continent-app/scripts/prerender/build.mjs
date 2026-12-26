#!/usr/bin/env node
/**
 * build.mjs, the static prerender (T221).
 *
 * Reads the wire (the same files the app reads) and writes one HTML page per
 * indexable content path, keyed as the Pages Function will look it up
 * (src/lib/prerenderShell.js prerenderKey). The output goes to R2, never into
 * dist/: the Pages deploy stays a few dozen files under its 20,000 ceiling.
 *
 *   node scripts/prerender/build.mjs --data <wire dir> [--out dist-prerender]
 *        [--country AT,CH] [--only trail,beach] [--sample 20] [--cards]
 *
 *   --data     the wire: continent-app/public after sync-data, or the R2
 *              staging copy (dist-data/data). Default: public/.
 *   --out      where pages land. Default: dist-prerender/ (delete it after the
 *              upload; it is about 32,000 files).
 *   --country  only these countries (a quick run); trips and journeys follow.
 *   --only     only these page kinds (country, section, dest, cost, days,
 *              trail, cycle, tour, beach, lake, mountain, region, trip, journey, receipt).
 *   --sample   at most N pages of each kind, for a check run.
 *   --cards    also render each page's share card (scripts/og) to og/<key>.png
 *              and point og:image at it; slow, about 0.7 s a card.
 *   --langs    the other languages to build (T1212): nl,de,fr,es,it by
 *              default, `none` for English only. Only destinations, trips
 *              and journeys get language pages (prerenderShell LANG_PAGE_KINDS).
 *   --reviewed a preview of the indexing switch, nl:dest+trip,de:dest; the
 *              committed switch is langs.mjs REVIEWED.
 *
 * Two passes. The first reads every layer file once and keeps the light rows
 * (no geometry), so any page can link any other page and only ever links a
 * page that exists. The second writes the pages. _manifest.json beside them
 * lists every page with its canonical, lastmod and page-floor result, and the
 * last step turns it into sitemaps/ and _sitemap.json (sitemap.mjs, T222).
 *
 * What is prerendered is the rated tier: every row the app rates (t 'r'), the
 * 43 countries, their section lists, the NUTS2 regions, the composed trips
 * and the curated journeys. T224 adds a cost page per priced destination
 * (/spain/malaga/cost) and the country and trip-length pages (/spain/4-days,
 * /spain/4-days/under-60) that floor.mjs daysPlan() lets through. Listed rows, coast and range regions have no page:
 * the page floor (floor.mjs, T205-d) counts them but does not build them, and
 * they are served the app shell with a 404. A rated page that fails the floor
 * is still written, with noindex, and stays out of the sitemap.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COUNTRY_SLUGS, paths, parsePath } from '../../src/lib/urlScheme.js';
import { prerenderKey } from '../../src/lib/prerenderShell.js';
import { isRetiredPlace, resolvePlaceId } from '../../src/lib/placeAlias.js';
import { priceDays, DEFAULT_PRICE_REQUEST } from '../../src/lib/price/index.js';
import { setStayRecords, mergeStayFiles } from '../../src/lib/staysData.js';
import * as C from '../../src/lib/cycleStory.js';
import { renderPage, clean, ORIGIN } from './html.mjs';
import * as P from './pages.mjs';
import { pageFloor, listedFloor, newTally, addToTally, daysPlan } from './floor.mjs';
import { haversineKm } from '../../src/lib/runtime_pricing.js';
import { writeSitemaps } from './sitemap.mjs';
import { pageBar, canonicalTrips } from './quality.mjs';
import { S, num0, eur } from './strings.mjs';
import { LANGS, langVariant, isReviewed, hreflangLinks, parseReviewed } from './langs.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const has = (k) => argv.includes(k);

const DATA = path.resolve(APP, arg('--data', 'public'));
const OUT = path.resolve(APP, arg('--out', 'dist-prerender'));
const ONLY = arg('--only', '') ? new Set(arg('--only').split(',')) : null;
const SAMPLE = Number(arg('--sample', 0)) || 0;
const CARDS = has('--cards');
const LANGS_BUILD = arg('--langs', 'all') === 'none' ? []
  : (arg('--langs', 'all') === 'all' ? [...LANGS] : arg('--langs').split(',').filter((l) => LANGS.includes(l)));
const REVIEWED_RUN = parseReviewed(arg('--reviewed', ''));
const COUNTRIES = (arg('--country', '') ? arg('--country').toUpperCase().split(',') : Object.keys(COUNTRY_SLUGS))
  .filter((cc) => COUNTRY_SLUGS[cc]);

const readJson = (rel) => {
  const f = path.join(DATA, rel);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
};
const list = (rel) => (fs.existsSync(path.join(DATA, rel)) ? fs.readdirSync(path.join(DATA, rel)) : []);
const byScore = (k) => (a, b) => (b[k] ?? -1) - (a[k] ?? -1);

if (!fs.existsSync(path.join(DATA, 'dossier'))) {
  console.error(`[prerender] no wire at ${DATA} (dossier/ missing). Pass --data <continent-app/public after sync-data>.`);
  process.exit(1);
}

const t0 = Date.now();
// ------------------------------------------------------------ pass one
const W = { trails: {}, cycling: {}, beaches: {}, lakes: {}, mountains: {}, trips: {} };
const strip = ({ geometry, ...rest }) => rest; // eslint-disable-line no-unused-vars
// The page floor counted over the rows that have no page (t 'l'), by kind, from the wire.
const LISTED = { trail: newTally(), cycle: newTally(), beach: newTally(), lake: newTally(), mountain: newTally() };
const tally = (kind, rows) => { for (const r of rows || []) if (r.t !== 'r') addToTally(LISTED[kind], listedFloor(kind, r)); };
for (const cc of COUNTRIES) {
  const tr = readJson(`trails/${cc}.json`);
  tally('trail', tr?.listed);
  if (tr) W.trails[cc] = { gen: tr.generated_at, rated: (tr.trips || []).filter((r) => r.t === 'r').map(strip), listed: tr.n_listed ?? (tr.listed || []).length };
  const cy = readJson(`cycling/${cc}.json`);
  tally('cycle', cy?.listed);
  if (cy) W.cycling[cc] = { gen: cy.generated_at, rated: (cy.routes || []).filter((r) => r.t === 'r').map(strip), listed: (cy.listed || []).length, tours: (cy.tours || []).map(strip) };
  for (const layer of ['beaches', 'lakes', 'mountains']) {
    const f = readJson(`${layer}/${cc}.json`);
    tally({ beaches: 'beach', lakes: 'lake', mountains: 'mountain' }[layer], f?.listed);
    if (f) W[layer][cc] = { gen: f.generated_at, rated: (f[layer] || []).filter((r) => r.t !== 'l'), listed: (f.listed || []).length };
  }
  const tp = readJson(`trips/${cc}.json`);
  if (tp) W.trips[cc] = { gen: tp.generated_at, rated: tp.trips || [], listed: 0 };
}

// Indexes the pages link through.
const trailIdx = new Map(); // `${cc}/${id}` -> row
const trailByName = new Map(); // `${cc}|${lower name}` -> row
const families = new Map(); // `${cc}|${fam.k}` -> rows
for (const [cc, w] of Object.entries(W.trails)) {
  for (const r of w.rated) {
    trailIdx.set(`${cc}/${r.id}`, r);
    trailByName.set(`${cc}|${clean(r.name).toLowerCase()}`, r);
    if (r.fam?.k && r.fam.size > 1) {
      const k = `${cc}|${r.fam.k}`;
      if (!families.has(k)) families.set(k, []);
      families.get(k).push(r);
    }
  }
}
const cycleIdx = new Map();
for (const [cc, w] of Object.entries(W.cycling)) for (const r of w.rated) cycleIdx.set(`${cc}/${r.id}`, r);
const layerIdx = { beach: new Set(), lake: new Set(), mountain: new Set() };
for (const [kind, layer] of [['beach', 'beaches'], ['lake', 'lakes'], ['mountain', 'mountains']]) {
  for (const w of Object.values(W[layer])) for (const r of w.rated) layerIdx[kind].add(r.id);
}

// Regions: NUTS2 files only (coast and range regions wait for the floor).
const regions = new Map(); // id -> file
// Coast (COAST_*) and range (GMBA_*) regions have no page builder; counted for the floor line.
const floorRegions = { total: list('region').filter((f) => /^(COAST|GMBA)_.*\.json$/.test(f)).length };
for (const f of list('region')) {
  if (!/^[A-Z]{2}[0-9A-Z]{1,3}\.json$/.test(f)) continue;
  const r = readJson(`region/${f}`);
  if (r?.region?.kind === 'nuts2' && COUNTRY_SLUGS[r.region.country] && COUNTRIES.includes(r.region.country)) regions.set(r.region.id, r);
}

// Destinations: costs over the whole catalogue (the national medians need every row).
const destRows = {};
for (const f of list('dest')) if (f.endsWith('.json')) Object.assign(destRows, readJson(`dest/${f}`));
// E5: the month score reads the day's length, and a shard leaves the position to the boot index.
const destLat = new Map((readJson('boot.json')?.d || []).map(([id, lat]) => [id, lat]));
// T534: the month curves and sources the bed price reads, from the baked copy.
setStayRecords(mergeStayFiles(list('stays/v1').filter((f) => f.endsWith('.json') && f !== 'manifest.json')
  .map((f) => readJson(`stays/v1/${f}`))));
// T665 (F2): the default request (B5) through the engine, the price the app
// shows before the traveller picks anything.
const costs = priceDays(destRows, DEFAULT_PRICE_REQUEST);
const dossierFiles = list('dossier').filter((f) => f.endsWith('.json'));
const trailLinkedFrom = new Set(); // `${cc}/${id}` of every trail a destination page links to (the bar's linked place)
const trailPlaces = new Map(); // `${cc}/${id}` -> [{ name, slug, km }] the destination pages that link to the trail (T1113)
const dests = new Map(); // id -> { id, slug, name, cc, score, dayEur, measured, lat, lon, built, week, perDay }
const destByCity = new Map();
for (const f of dossierFiles) {
  const d = readJson(`dossier/${f}`);
  // D15: a retired page gets no page, card or sitemap line; its address answers with the kept one.
  if (isRetiredPlace(d?.id) && destRows[resolvePlaceId(d.id)]) continue;
  if (!d?.slug || !d.place?.iso2 || !COUNTRY_SLUGS[d.place.iso2]) continue;
  const cost = costs.get(d.id);
  for (const x of d.around?.trails || []) {
    const k = `${x.cc}/${x.id}`;
    trailLinkedFrom.add(k);
    if (!trailPlaces.has(k)) trailPlaces.set(k, []);
    trailPlaces.get(k).push({ name: clean(d.place?.name), slug: d.slug, km: typeof x.km === 'number' ? x.km : null, score: d.verdict?.score ?? 0 });
  }
  // The week receipt (T224) is the figure the cost and trip-length pages use,
  // so a town's week and its four days come from the same printed lines.
  const week = P.weekReceipt(cost, destRows[d.id]);
  const row = {
    id: d.id, slug: d.slug, name: clean(d.place.name), cc: d.place.iso2, score: d.verdict?.score ?? null,
    dayEur: cost?.dayEur ?? null, measured: cost?.stayLevel === 'city', file: f,
    lat: d.place.lat, lon: d.place.lon, built: d.built_at || null,
    week: week ? week.total : null, perDay: week ? week.perDay : null, hasCost: Boolean(week && paths.cost(d.slug)),
  };
  dests.set(d.id, row);
  destByCity.set(`${row.cc}|${row.name.toLowerCase()}`, row);
  const city = destRows[d.id]?.city;
  if (city) destByCity.set(`${row.cc}|${clean(city).toLowerCase()}`, row);
}

// Priced places per country, cheapest day first, and the trip-length pages
// each country gets (T224).
const pricedBy = new Map();
const NEAR_KM = 150;
const NEAR_PLACE_KM = 100;
const destsByCc = new Map();
for (const d of dests.values()) { if (!destsByCc.has(d.cc)) destsByCc.set(d.cc, []); destsByCc.get(d.cc).push(d); }
for (const d of dests.values()) {
  // D10: a country's list, middle and "costs less nearby" hold prices found in the town, never an estimate or another site's.
  if (!d.hasCost || costs.get(d.id)?.stayGuess) continue;
  if (!pricedBy.has(d.cc)) pricedBy.set(d.cc, []);
  pricedBy.get(d.cc).push(d);
}
for (const rows of pricedBy.values()) rows.sort((a, b) => a.perDay - b.perDay || a.name.localeCompare(b.name));
const daysBy = new Map();
for (const [cc, rows] of pricedBy) {
  daysBy.set(cc, daysPlan(rows.map((d) => d.perDay), P.DAY_LENGTHS, P.DAY_BANDS)
    .map((e) => ({ ...e, path: paths.days(cc, e.days, e.band) })));
}

// T431: a sample trip of a new style (`sample: true`) stays out of the
// prerender and so out of the sitemap until the owner has audited it.
const journeys = list('journeys/journey').filter((f) => f.endsWith('.json')).map((f) => readJson(`journeys/journey/${f}`)).filter((j) => j && !j.sample);

const SECTION_SRC = { trails: 'trails', beaches: 'beaches', lakes: 'lakes', mountains: 'mountains', cycling: 'cycling', trips: 'trips' };
const ONE = { trails: 'walk', beaches: 'beach', lakes: 'lake', mountains: 'mountain', cycling: 'cycling route' };
const tripCanon = canonicalTrips(Object.values(W.trips).flatMap((w) => w.rated || [])); // near-duplicate trip -> representative (T1113)
const ctx = {
  tripCanonical: (id) => tripCanon.get(id) || null,
  placesOfTrail: (cc, id, n) => (trailPlaces.get(`${cc}/${id}`) || []).slice().sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9) || b.score - a.score).slice(0, n),
  regionName: (n2) => (n2 && regions.get(n2) ? clean(regions.get(n2).region.name) : null),
  trailByName: (cc, name) => trailByName.get(`${cc}|${clean(name).toLowerCase()}`) || null,
  familyOf: (cc, k) => (k ? families.get(`${cc}|${k}`) || [] : []),
  topTrails: (cc, n2, not, n) => (W.trails[cc]?.rated || []).filter((r) => r.id !== not && (!n2 || r.rg?.n2 === n2)).sort(byScore('rating')).slice(0, n),
  trailById: (cc, id) => trailIdx.get(`${cc}/${id}`) || null,
  isTrail: (cc, id) => trailIdx.has(`${cc}/${id}`),
  topCycles: (cc, not, n) => (W.cycling[cc]?.rated || []).filter((r) => r.id !== not).sort(byScore('score')).slice(0, n),
  cycleById: (cc, id) => cycleIdx.get(`${cc}/${id}`) || null,
  isCycle: (cc, id) => cycleIdx.has(`${cc}/${id}`),
  destById: (id) => dests.get(id) || null,
  destByCity: (cc, city) => destByCity.get(`${cc}|${clean(city).toLowerCase()}`) || null,
  costOf: (id) => costs.get(id) || null,
  destRow: (id) => destRows[id] || null,
  destLat: (id) => destLat.get(id) ?? null,
  pricedOf: (cc) => pricedBy.get(cc) || [],
  daysOf: (cc) => daysBy.get(cc) || [],
  // Up to n places in the country, within NEAR_KM, whose week is cheaper than perDay, nearest first.
  cheaperNear: (id, cc, lat, lon, perDay, n) => (pricedBy.get(cc) || [])
    .filter((d) => d.id !== id && d.perDay < perDay && Number.isFinite(d.lat) && Number.isFinite(lat))
    .map((d) => ({ d, km: haversineKm(lat, lon, d.lat, d.lon) }))
    .filter((x) => x.km <= NEAR_KM)
    .sort((a, b) => a.km - b.km).slice(0, n)
    .map(({ d, km }) => ({ name: `${d.name}, ${Math.round(km)} km away`, path: paths.cost(d.slug), meta: `${d.measured ? '' : '~'}€${Math.round(d.week).toLocaleString('en-GB')}`, metaNum: true })),
  // Composed trips of exactly n days, best first, one per set of stops (the
  // catalogue holds several paces of the same Barcelona week).
  tripsOfLength: (cc, n, k) => {
    const seenStops = new Set();
    return (W.trips[cc]?.rated || []).filter((x) => x.days === n).sort(byScore('score')).filter((x) => {
      const stops = (x.cities || []).map((c) => c.city).join('|');
      if (seenStops.has(stops)) return false;
      seenStops.add(stops);
      return true;
    }).slice(0, k);
  },
  // The nearest places in the same country within NEAR_PLACE_KM, nearest first (T225).
  // lang (T1212): the words of a language page; English when unset.
  nearPlaces: (id, n, lang = 'en') => {
    const me = dests.get(id);
    if (!me || !Number.isFinite(me.lat)) return [];
    return (destsByCc.get(me.cc) || []).filter((d) => d.id !== id && Number.isFinite(d.lat))
      .map((d) => ({ d, km: haversineKm(me.lat, me.lon, d.lat, d.lon) }))
      .filter((x) => x.km <= NEAR_PLACE_KM).sort((a, b) => a.km - b.km).slice(0, n)
      .map(({ d, km }) => (lang === 'en'
        ? { name: `${d.name}, ${Math.round(km)} km away`, path: paths.dest(d.slug), meta: d.dayEur != null ? `€${Math.round(d.dayEur)} a day` : '', metaNum: true }
        : { name: S(lang, 'nameKmAway', { name: d.name, km: num0(lang, km) }), path: paths.dest(d.slug), meta: d.dayEur != null ? S(lang, 'aDay', { eur: eur(lang, d.dayEur) }) : '', metaNum: true }));
  },
  destsOf: (cc) => [...dests.values()].filter((d) => d.cc === cc),
  isLayer: (kind, id) => Boolean(layerIdx[kind]?.has(id)),
  topLayer: (kind, cc, n2, not, n) => (W[{ beach: 'beaches', lake: 'lakes', mountain: 'mountains' }[kind]][cc]?.rated || [])
    .filter((r) => r.id !== not && (!n2 || r.rg?.n2 === n2)).sort(byScore('score')).slice(0, n),
  layerPath: (x) => {
    const cc = x.cc || x.country;
    if (x.layer === 'trail') return trailIdx.has(`${cc}/${x.id}`) ? paths.trail(cc, x.id, x.name) : null;
    if (x.layer === 'cycling') return cycleIdx.has(`${cc}/${x.id}`) ? paths.cycle(cc, x.id, C.routeTitle(x, P.t) || x.name || x.ref) : null;
    return layerIdx[x.layer]?.has(x.id) ? paths[x.layer](cc, x.id) : null;
  },
  coverage: (section, cc) => {
    const w = W[SECTION_SRC[section]]?.[cc];
    if (!w || !ONE[section]) return null;
    const many = { walk: 'walks', beach: 'beaches', lake: 'lakes', mountain: 'mountains', 'cycling route': 'cycling routes' }[ONE[section]];
    const where = P.countryName(cc);
    const r = w.rated.length;
    if (!r && !w.listed) return `Viantra has no ${many} in ${where} in its catalogue yet.`;
    const head = `Viantra publishes ${r.toLocaleString('en-GB')} rated ${r === 1 ? ONE[section] : many} in ${where}`;
    return w.listed ? `${head} and lists ${w.listed.toLocaleString('en-GB')} more that do not have enough measured facts to be rated yet.` : `${head}.`;
  },
  generatedAt: (section, cc) => W[SECTION_SRC[section]]?.[cc]?.gen || null,
  topTrips: (cc, not, n) => (W.trips[cc]?.rated || []).filter((x) => x.id !== not).sort(byScore('score')).slice(0, n),
  journeysOfType: (slug, not, n) => journeys.filter((j) => j.tripTypeSlug === slug && j.id !== not).slice(0, n),
  journeysOf: (cc) => journeys.filter((j) => j.countryCode === cc),
  hasSection: (cc, s) => ctx.sectionsOf(cc).some((x) => x.section === s),
  sectionsOf: (cc) => sectionRows(cc).map(({ section, rows }) => ({ section, n: rows.length })),
  regionsOf: (cc) => [...regions.values()].filter((r) => r.region.country === cc)
    .map((r) => ({ id: r.region.id, name: clean(r.region.name) })).sort((a, b) => a.name.localeCompare(b.name)),
  isRegion: (id) => regions.has(id),
  regionCountry: (id) => regions.get(id)?.region.country,
};

// Week receipts (T225): every seven day composed trip that prices honestly,
// one per trip id, best scored first. receiptsOf(cc) lists a country's, a
// trip filed under two countries is listed under both.
const receiptByTrip = new Map();
const receiptsByCc = new Map();
const receiptsByDest = new Map();
{
  const all = Object.values(W.trips).flatMap((w) => w.rated).filter((x) => x.days === P.RECEIPT_DAYS)
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || String(a.id).localeCompare(String(b.id)));
  for (const trip of all) {
    if (receiptByTrip.has(trip.id)) continue;
    const plan = P.receiptPlan(trip, ctx);
    if (!plan) continue;
    receiptByTrip.set(trip.id, plan);
    for (const cc of new Set([trip.cc, ...plan.stops.map((s) => s.d.cc)])) {
      if (!receiptsByCc.has(cc)) receiptsByCc.set(cc, []);
      receiptsByCc.get(cc).push(plan);
    }
    for (const s of plan.stops) {
      if (!receiptsByDest.has(s.d.id)) receiptsByDest.set(s.d.id, []);
      receiptsByDest.get(s.d.id).push(plan);
    }
  }
}
ctx.receiptOfTrip = (id) => receiptByTrip.get(id) || null;
ctx.receiptsOf = (cc) => receiptsByCc.get(cc) || [];
ctx.receiptsOfDest = (id) => receiptsByDest.get(id) || [];

const sectionCache = new Map();
function sectionRows(cc) {
  if (sectionCache.has(cc)) return sectionCache.get(cc);
  const km = (m) => `${(m / 1000).toFixed(1)} km`;
  const sc = (v) => (typeof v === 'number' ? v.toFixed(1) : '');
  const out = [
    ['trails', [...(W.trails[cc]?.rated || [])].sort(byScore('rating')).map((r) => ({ name: clean(r.name), path: paths.trail(cc, r.id, r.name), meta: km(r.distance_m), metaNum: true }))],
    ['beaches', [...(W.beaches[cc]?.rated || [])].sort(byScore('score')).map((r) => ({ name: clean(r.name), path: paths.beach(cc, r.id), meta: sc(r.score), metaNum: true }))],
    ['lakes', [...(W.lakes[cc]?.rated || [])].sort(byScore('score')).map((r) => ({ name: clean(r.name), path: paths.lake(cc, r.id), meta: sc(r.score), metaNum: true }))],
    ['mountains', [...(W.mountains[cc]?.rated || [])].sort(byScore('score')).map((r) => ({ name: clean(r.name), path: paths.mountain(cc, r.id), meta: typeof r.ele === 'number' ? `${r.ele.toLocaleString('en-GB')} m` : '', metaNum: true }))],
    ['cycling', [
      ...(W.cycling[cc]?.tours || []).map((x) => ({ name: clean(x.title), path: paths.tour(cc, x.slug), meta: `${x.days} days`, metaNum: true })),
      ...[...(W.cycling[cc]?.rated || [])].sort(byScore('score')).map((r) => ({ name: clean(C.routeTitle(r, P.t) || r.name || r.ref), path: paths.cycle(cc, r.id, C.routeTitle(r, P.t) || r.name || r.ref), meta: `${r.km.toFixed(1)} km`, metaNum: true })),
    ]],
    ['regions', ctx.regionsOf(cc).map((r) => ({ name: r.name, path: paths.region(cc, r.id, r.name) }))],
    ['trips', [...(W.trips[cc]?.rated || [])].sort(byScore('score')).map((x) => ({ name: clean((x.cities || []).map((c) => c.city).join(', ')), path: paths.trip(x.id), meta: `${x.days} days`, metaNum: true }))],
  ].filter(([, rows]) => rows.length).map(([section, rows]) => ({ section, rows }));
  sectionCache.set(cc, out);
  return out;
}

console.log(`[prerender] pass one ${((Date.now() - t0) / 1000).toFixed(1)} s: ${trailIdx.size} trails, ${cycleIdx.size} cycling, `
  + `${layerIdx.beach.size} beaches, ${layerIdx.lake.size} lakes, ${layerIdx.mountain.size} mountains, ${dests.size} destinations, `
  + `${regions.size} regions, ${journeys.length} journeys`);

// ------------------------------------------------------------ pass two
fs.mkdirSync(OUT, { recursive: true });
const manifest = [];
const counts = {};
const seen = new Map();
const problems = [];
const langCounts = {};
const unreadable = [];
let cardJobs = [];

function emit(page, card) {
  if (!page || !page.path) return;
  if (ONLY && !ONLY.has(page.kind)) return;
  counts[page.kind] = (counts[page.kind] || 0) + 1;
  if (SAMPLE && counts[page.kind] > SAMPLE) { counts[page.kind] -= 1; return; }
  const key = prerenderKey(page.path);
  if (!key) { problems.push(`no key for ${page.path}`); return; }
  // A cross-border trip is filed under each of its countries: one page.
  if (seen.get(key) === page.path) { counts[page.kind] -= 1; return; }
  if (seen.has(key)) { problems.push(`duplicate key ${key}: ${seen.get(key)} and ${page.path}`); return; }
  // The path must read back as what it is. A trail whose title folds to an
  // empty slug and whose id has four digits or fewer reads as a list page
  // (/greece/trails/1234); it is held back and counted, not served wrong.
  const back = parsePath(page.path);
  if (!back || back.kind !== page.kind) { counts[page.kind] -= 1; unreadable.push(page.path); return; }
  seen.set(key, page.path);
  if (CARDS && card) {
    const png = `og/${key.replace(/\.html$/, '.png')}`;
    page.card = { src: `${ORIGIN}/og/p/${key.replace(/\.html$/, '.png')}`, w: 1200, h: 630, alt: null, file: png };
    cardJobs.push({ page, card, file: png });
    return; // written after its card exists, so og:image never names a missing file
  }
  write(page, key);
}

const barHeadroom = {};
const dosByPath = new Map(); // dest page path -> dossier, for the quality bar
const wireRow = (page) => {
  const p = parsePath(page.path);
  if (page.kind === 'trail') return trailIdx.get(`${p.cc}/${p.id}`);
  if (page.kind === 'cycle') return cycleIdx.get(`${p.cc}/${p.id}`);
  return null;
};

function write(page, key) {
  // The page floor (T205-d): a catalogue page that cannot carry a title,
  // coordinates, a licensed image and three facts is written with noindex and
  // stays out of the sitemap.
  const floor = pageFloor(page, wireRow(page));
  if (floor && !floor.ok) page.noindex = true;
  // The quality bar (T1076, K2): a page that exists but is thin ships
  // noindex,follow and stays out of the sitemap until its data clears it.
  const bar = pageBar(page, { dos: dosByPath.get(page.path), row: wireRow(page), cc: parsePath(page.path)?.cc, linkedFrom: trailLinkedFrom });
  // A page whose canonical is another page (a near-duplicate trip) is not also noindex: the canonical already says which page counts.
  const canonElsewhere = page.canonical && page.canonical !== page.path;
  if (bar && !bar.ok && !canonElsewhere) page.noindex = true;
  if ((page.kind === 'trail' || page.kind === 'cycle') && bar) {
    const h = (barHeadroom[page.kind] ||= { total: 0, ok: 0, okIfPhotoLicensed: 0 });
    h.total += 1;
    if (bar.ok) h.ok += 1;
    // The headroom the pipeline's photo licence work would unlock: every other test passes.
    if (Object.entries(bar).every(([k, v]) => k === 'photo' || k === 'ok' || v)) h.okIfPhotoLicensed += 1;
  }
  // T1212: the hreflang set lists English and the reviewed languages, and
  // only when the English page itself is indexed and its own canonical.
  const selfCanon = !canonElsewhere;
  const variants = (page.variants || []).filter(Boolean);
  const onLangs = !page.noindex && selfCanon ? variants.filter((v) => isReviewed(v.lang, page.kind, REVIEWED_RUN)).map((v) => v.lang) : [];
  if (onLangs.length) page.alternates = hreflangLinks(page.path, onLangs);
  const file = path.join(OUT, key);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, renderPage(page));
  manifest.push({
    path: page.path, canonical: page.canonical || page.path, key, kind: page.kind, lang: 'en',
    lastmod: page.lastmod || null, indexable: !page.noindex,
    ...(floor ? { floor } : {}),
    ...(bar ? { bar } : {}),
  });
  // The language pages ride on their English page's floor and bar (same record).
  for (const v of variants) {
    const vkey = prerenderKey(v.path);
    if (!vkey) { problems.push(`no key for ${v.path}`); continue; }
    v.noindex = Boolean(page.noindex) || !isReviewed(v.lang, page.kind, REVIEWED_RUN);
    if (!v.noindex && onLangs.length) v.alternates = page.alternates;
    langCounts[v.lang] = (langCounts[v.lang] || 0) + 1;
    const vfile = path.join(OUT, vkey);
    fs.mkdirSync(path.dirname(vfile), { recursive: true });
    fs.writeFileSync(vfile, renderPage(v));
    manifest.push({
      path: v.path, canonical: v.canonical || v.path, key: vkey, kind: v.kind, lang: v.lang, en: page.path,
      lastmod: v.lastmod || null, indexable: !v.noindex,
      ...(floor ? { floor } : {}),
      ...(bar ? { bar } : {}),
    });
  }
}

/** The language pages of one record (T1212): the builder again with ctx.lang. */
const langPages = (build) => LANGS_BUILD.map((l) => langVariant(build({ ...ctx, lang: l }), l));
const withLangs = (page, build) => {
  if (page && (!ONLY || ONLY.has(page.kind))) page.variants = langPages(build);
  return page;
};

for (const cc of COUNTRIES) {
  emit(P.countryPage(cc, ctx));
  for (const e of ctx.daysOf(cc)) emit(P.daysPage(cc, e.days, e.band, ctx));
  for (const { section, rows } of sectionRows(cc)) {
    const pages = Math.ceil(rows.length / P.PAGE_SIZE);
    for (let p = 1; p <= pages; p += 1) emit(P.sectionPage(cc, section, rows, p, ctx));
  }
  for (const r of W.trails[cc]?.rated || []) emit(P.trailPage(r, ctx), { type: 'trail', row: r });
  for (const r of W.cycling[cc]?.rated || []) emit(P.cyclePage(r, ctx));
  for (const x of W.cycling[cc]?.tours || []) emit(P.tourPage(x, ctx));
  for (const [kind, layer] of [['beach', 'beaches'], ['lake', 'lakes'], ['mountain', 'mountains']]) {
    for (const r of W[layer][cc]?.rated || []) emit(P.layerPage(kind, r, ctx), { type: kind, row: r });
  }
  for (const x of W.trips[cc]?.rated || []) {
    emit(withLangs(P.tripPage(x, ctx), (c) => P.tripPage(x, c)));
    if (receiptByTrip.has(x.id)) emit(P.receiptPage(receiptByTrip.get(x.id), ctx));
  }
}
for (const r of regions.values()) emit(P.regionPage(r, ctx));
for (const d of dests.values()) {
  if (!COUNTRIES.includes(d.cc)) continue;
  if (ONLY && !ONLY.has('dest') && !ONLY.has('cost')) break;
  if (SAMPLE && (counts.dest || 0) >= SAMPLE && (counts.cost || 0) >= SAMPLE) break;
  const dos = readJson(`dossier/${d.file}`);
  const dpage = withLangs(P.destPage(dos, ctx), (c) => P.destPage(dos, c));
  if (dpage) dosByPath.set(dpage.path, dos);
  emit(dpage, { type: 'destination', key: d.id });
  emit(P.costPage(dos, ctx));
}
for (const j of journeys) if (!arg('--country', '') || COUNTRIES.includes(j.countryCode)) emit(withLangs(P.journeyPage(j, ctx), (c) => P.journeyPage(j, c)));

if (cardJobs.length) {
  const { renderCards } = await import('./cards.mjs');
  const done = await renderCards(cardJobs, { out: OUT, data: DATA, destRows, onFallback: (job) => { job.page.card = null; } });
  for (const job of done) write(job.page, prerenderKey(job.page.path));
  cardJobs = [];
}

manifest.sort((a, b) => a.key.localeCompare(b.key));
const coverageDate = readJson('coverage.json')?.generated_at || null;
const manifestDoc = {
  generated_at: new Date().toISOString(), data: DATA, coverage_date: coverageDate, counts, unreadable,
  floor_listed: { rows: LISTED, regions: floorRegions }, bar_headroom: barHeadroom, pages: manifest,
};
fs.writeFileSync(path.join(OUT, '_manifest.json'), JSON.stringify(manifestDoc, null, 0));
const smap = writeSitemaps(manifestDoc, OUT, { coverageDate });
console.log(`[sitemap] ${smap.files.length} files, ${smap.urls} URLs: ${smap.files.map((f) => `${f.name} ${f.urls}`).join(', ')}`);
console.log(`[sitemap] ${smap.floor_line}`);
const total = manifest.length;
console.log(`[prerender] ${total} pages in ${((Date.now() - t0) / 1000).toFixed(1)} s to ${OUT}`);
if (unreadable.length) console.log(`[prerender] ${unreadable.length} paths held back because they do not read back as their kind, first: ${unreadable.slice(0, 5).join(' ')}`);
console.log(`[prerender] by kind: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}`);
if (LANGS_BUILD.length) console.log(`[prerender] language pages (T1212): ${Object.entries(langCounts).map(([k, v]) => `${k} ${v}`).join(', ')}; indexed: ${Object.entries(REVIEWED_RUN).filter(([, ks]) => ks.length).map(([l, ks]) => `${l} ${ks.join('+')}`).join(', ') || 'none until the native review (langs.mjs REVIEWED)'}`);
if (problems.length) {
  console.error(`[prerender] ${problems.length} problems, first ten:\n  ${problems.slice(0, 10).join('\n  ')}`);
  process.exit(1);
}

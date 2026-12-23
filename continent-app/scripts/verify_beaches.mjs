// The data of the beach layer, read as the app reads it: every photograph
// carries its evidence, the model ships with its weights, no cap decides a
// country's list, and a listed beach carries no score.
//
//   node scripts/verify_beaches.mjs [url]      (default http://localhost:$CARTA_PORT or 4173)
//
// K1 (Explore's final round): the screen half, the list and the page, moved to
// verify_explore_kinds.mjs, which checks the five outdoor kinds one way. This
// script keeps the data checks.

import { chromium } from 'playwright';

const URL = process.argv[2] || `http://localhost:${process.env.CARTA_PORT || 4173}/`;

const browser = await chromium.launch();
const checks = [];
const check = (label, ok, note = '') => { checks.push({ label, ok, note }); };

const errors = [];
const NOISE = /ERR_FAILED|ERR_TUNNEL_CONNECTION_FAILED|config is not valid|blocked by CORS/;

const seed = (page) => page.addInitScript(() => {
  try {
    localStorage.setItem('continent.lang.v1', 'en');
    localStorage.setItem('continent.guestMode.v1', '1');
    localStorage.setItem('continent.homeSeen.v1', '1');
    localStorage.setItem('continent.mapGuideDismissed.v1', '1');
  } catch { /* storage unavailable */ }
});

try {
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.split('\n')[0]));
page.on('console', (m) => {
  if (m.type() === 'error' && !NOISE.test(m.text())) errors.push('console: ' + m.text().slice(0, 120));
});
await seed(page);
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(3000);

// ── Every published photograph must evidence being of its beach ──
// The wire itself, not the rendered page: this is a data claim, and the
// cheapest place to catch "a playground stood in for a beach" is here.
const wire = await page.evaluate(async () => {
  const r = await fetch('/beaches/top.json');
  return r.ok ? r.json() : null;
});
if (wire) {
  const shots = wire.beaches.flatMap((b) => (b.images || []).map((i) => ({ b, i })));
  const unevidenced = shots.filter(({ i }) => !['p18', 'cat', 'name', 'geo'].includes(i.ev));
  check('every published photograph carries its evidence', unevidenced.length === 0,
    unevidenced.length ? `${unevidenced.length} of ${shots.length} without` : `${shots.length} photographs`);
  const byKind = shots.reduce((acc, { i }) => { acc[i.ev] = (acc[i.ev] || 0) + 1; return acc; }, {});
  check('most photographs are name or category matched',
    ((byKind.name || 0) + (byKind.cat || 0) + (byKind.p18 || 0)) >= shots.length * 0.7,
    JSON.stringify(byKind));

  // ── beach_beauty_v2, checked against the wire ──
  // The photo floor. The rated tier's whole claim is about how a beach LOOKS,
  // so four pictures is the bar and the LEAD one has to prove it is this
  // beach: a geotagged frame may fill a later slot, never the hero slot.
  const thin = wire.beaches.filter((b) => (b.images || []).length < 4);
  check('every rated row carries four photographs', thin.length === 0,
    thin.length ? `${thin.length} of ${wire.beaches.length} short: ${thin.slice(0, 3).map((b) => `${b.name} ${(b.images || []).length}`).join(', ')}` : `${wire.beaches.length} rows`);
  const weakHero = wire.beaches.filter((b) => b.images?.[0]
    && !['p18', 'cat', 'name'].includes(b.images[0].ev));
  check('no rated row is led by a merely geotagged photograph', weakHero.length === 0,
    weakHero.length ? `${weakHero.length} rows` : 'all leads strongly evidenced');

  // top.json is rated only, ever (master spec section 3).
  const notRated = wire.beaches.filter((b) => b.t !== 'r');
  check("top.json holds rated rows only", notRated.length === 0,
    notRated.length ? `${notRated.length} rows are not t='r'` : `${wire.beaches.length} rated`);

  // Region completeness: a published row that does not know where it is
  // cannot be quota'd, floored or put on a region page.
  const noRegion = wire.beaches.filter((b) => !b.rg);
  check('every rated row carries its region block', noRegion.length === 0,
    noRegion.length ? `${noRegion.length} without rg` : 'all assigned');
}
if (!wire) check('the beach wire is readable', false);

// ── The index: the model, the tiers and the facets ──
const index = await page.evaluate(async () => {
  const r = await fetch('/beaches/index.json');
  return r.ok ? r.json() : null;
});
if (index) {
  const model = index.model || {};
  check('the model block is beach_beauty_v2', model.version === 'beach_beauty_v2', model.version);
  const w = model.weights || {};
  const sum = Object.values(w).reduce((a, b) => a + b, 0);
  check('the published weights sum to 1', Math.abs(sum - 1) < 1e-3, `sum ${sum.toFixed(4)}`);
  check('the model ships space and photo beauty',
    w.space != null && w.photo != null, Object.keys(w).join(','));
  // The brief's own table sums to 1.08; both it and the normalised one ship,
  // so the deviation is auditable from the wire rather than only from a
  // comment in the pipeline.
  check('the brief\'s own weight table ships beside the normalised one',
    !!model.weights_as_briefed, model.weights_as_briefed ? 'present' : 'missing');
  check('the region quota model rides with the data', !!model.region_quota);

  // No country's published count may equal a round constant: that is the
  // signature of a cap deciding a catalogue rather than a coast (master spec
  // section 9). PUBLISH_MAX is now a ceiling far above any quota sum.
  const capped = (index.countries || []).filter((c) => c.n === model.publish_max);
  check('no country is pinned to the publication ceiling', capped.length === 0,
    capped.length ? capped.map((c) => c.cc).join(',') : `ceiling ${model.publish_max}`);
  const atOldCap = (index.countries || []).filter((c) => c.n === 120);
  check('no country still publishes exactly 120', atOldCap.length === 0,
    atOldCap.length ? atOldCap.map((c) => c.cc).join(',') : 'the old cap is gone');

  // Facet counts: computed server side, and never zero. A facet group that
  // ships a zero is a chip the app would have to hide, so the wire should not
  // carry one in the first place.
  const facets = index.facets || {};
  const zeros = Object.entries(facets)
    .flatMap(([g, opts]) => Object.entries(opts).filter(([, n]) => !n).map(([k]) => `${g}:${k}`));
  check('no facet count in the wire is zero', zeros.length === 0, zeros.join(',') || `${Object.keys(facets).length} groups`);
  check('the wire carries facet counts at all', Object.keys(facets).length >= 5,
    Object.keys(facets).join(','));
  console.log('   facet groups: ' + Object.entries(facets)
    .map(([g, o]) => `${g}(${Object.keys(o).length})`).join(' '));
} else {
  check('the beach index is readable', false);
}

// ── The listed tier: no score, of any spelling ──
const listedProbe = await page.evaluate(async () => {
  const idx = await fetch('/beaches/index.json').then((r) => (r.ok ? r.json() : null));
  if (!idx) return null;
  const withListed = (idx.countries || []).filter((c) => c.listed > 0).slice(0, 6);
  const out = { countries: withListed.length, rows: 0, scored: 0, overPhotoBar: 0,
                mapCards: 0, weakEvidence: 0, ranked: 0 };
  for (const c of withListed) {
    const file = await fetch(`/beaches/${c.cc}.json`).then((r) => (r.ok ? r.json() : null));
    if (!file) continue;
    // The listed rows live in their OWN array. A screen has to opt in to
    // showing them, and they can never interleave into a ranked list.
    if (Array.isArray(file.beaches) && file.beaches.some((b) => b.t === 'l')) out.ranked += 1;
    for (const row of file.listed || []) {
      out.rows += 1;
      if ('score' in row || 'tier' in row || 'comp' in row) out.scored += 1;
      const imgs = row.images || [];
      if (imgs.length > 1) out.overPhotoBar += 1;
      if (!imgs.length) out.mapCards += 1;
      if (imgs.some((i) => !['p18', 'cat', 'name'].includes(i.ev))) out.weakEvidence += 1;
    }
  }
  return out;
});
if (listedProbe && listedProbe.rows) {
  check('listed rows carry no score of any spelling', listedProbe.scored === 0,
    `${listedProbe.rows} listed rows checked`);
  check('listed rows never interleave into the ranked array', listedProbe.ranked === 0);
  check('listed rows stay at one photograph or none',
    listedProbe.overPhotoBar === 0, `${listedProbe.mapCards} map cards`);
  check('a listed photograph is always strongly evidenced',
    listedProbe.weakEvidence === 0);
} else {
  check('the listed tier is populated', false, 'no listed rows found in the wire');
}

} catch (e) {
  // A thrown locator timeout must not swallow the checks that already ran:
  // "which of these passed" is the whole output of this script.
  errors.push('script: ' + String(e && e.message ? e.message : e).split('\n').slice(0, 9).join(' // ') + ' @' + String(e.stack).split('\n').find((l) => l.includes('verify_beaches')));
  check('the run finished without throwing', false);
}

await browser.close();

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.label}${c.note ? `  [${c.note}]` : ''}`);
}
if (errors.length) {
  console.log('\npage errors:');
  for (const e of errors) console.log('  ' + e);
}
console.log(failed === 0 && errors.length === 0
  ? '\nAll checks passed.'
  : `\n${failed} checks failed, ${errors.length} page errors.`);
process.exit(failed === 0 ? 0 : 1);

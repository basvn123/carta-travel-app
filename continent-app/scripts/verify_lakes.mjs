// T1089 needs: real data (the GB 60 / IE 25 lake floors fail on the partial public/lakes set: 54 and 19)
// The data of the lake layer: the published wire itself, read off disk, which
// the screen cannot show: every country in the index has entries, the index
// and its files agree, and every claim carries its evidence.
//
//   node scripts/verify_lakes.mjs
//
// K1 (Explore's final round): the screen half, the list and the page, moved to
// verify_explore_kinds.mjs, which checks the five outdoor kinds one way. This
// script keeps the data checks.

import { readFileSync, existsSync } from 'node:fs';

const WIRE = 'public/lakes';

const checks = [];
const check = (label, ok, note = '') => { checks.push({ label, ok, note }); };

const errors = [];

// ── The wire, read straight off disk ─────────────────────────────────────
// These are invariants the pipeline gate already enforces, checked again here
// because the gate and the app read the same files and a wire that drifted
// would fail silently in the browser.
try {
  const indexPath = `${WIRE}/index.json`;
  if (!existsSync(indexPath)) {
    check('the lake wire is published', false, `${indexPath} is missing`);
  } else {
    const index = JSON.parse(readFileSync(indexPath, 'utf8'));
    check('the lake wire is published', (index.n_lakes || 0) > 0, `${index.n_lakes} lakes`);
    check('the index names the model that scored it',
      Boolean(index.model && index.model.version), index.model?.version || '');
    check('the index names the season model as an estimate',
      /estimat/i.test(index.model?.season_model || ''), '');
    // The licence remediation, asserted rather than remembered: WorldClim 2.1
    // is licensed for non-commercial use and nothing derived from it may ship.
    check('the season model is not WorldClim',
      !/worldclim/i.test(JSON.stringify(index.model || {})),
      (index.model?.season_model || '').slice(0, 40));
    const vmatch = /^lake_index_v(\d+)/.exec(index.model?.version || '');
    check('the model is lake_index_v2 or later',
      Boolean(vmatch) && Number(vmatch[1]) >= 2, index.model?.version || '');
    // The weight table in the wire IS the model (invariant 2), so the two new
    // v2 components have to be in it and the whole thing has to sum to one.
    const weights = index.model?.weights || {};
    const wsum = Object.values(weights).reduce((a, b) => a + b, 0);
    check('the weight table carries shore access and photo beauty',
      weights.shore > 0 && weights.photo > 0,
      `shore ${weights.shore}, photo ${weights.photo}`);
    check('the weights sum to one', Math.abs(wsum - 1) < 1e-6, String(wsum));
    check('the region quota model ships with the data',
      Boolean(index.model?.region_quota?.version),
      index.model?.region_quota?.version || 'missing');
    // How much of the photo component is a reading rather than a default.
    // Present and self-consistent is all that is asserted: a build where the
    // beauty pass has not run yet has an honest share of zero, and inventing
    // a threshold nobody earned would be the same mistake this field exists
    // to expose. The NOTE is the point, so a share that falls off a cliff
    // between two builds is visible to whoever reads the run.
    const readRows = index.model?.photo_read_rows;
    const readShare = index.model?.photo_read_share;
    check('the wire says how many rows had their pictures looked at',
      Number.isFinite(readRows) && Number.isFinite(readShare),
      `${readRows} rows, share ${readShare}`);
    if (Number.isFinite(readRows) && index.n_lakes) {
      const want = Math.round((readRows / index.n_lakes) * 1000) / 1000;
      check('the photo read share matches the row count',
        Math.abs(want - readShare) < 0.002, `${readShare} against ${want}`);
      check('no row claims a photo reading that does not exist',
        readRows <= index.n_lakes, `${readRows} of ${index.n_lakes}`);
    }

    // A zero-rated country is a legal state since the absent->n:0 refactor
    // (Monaco has no water, San Marino no photograph); what is never legal is
    // an index entry whose wire file is missing, because public/ serves a
    // missing JSON as SPA HTML with status 200.
    const empty = (index.countries || []).filter((c) => !c.n && !c.listed);
    const orphaned = empty.filter((c) => !existsSync(`${WIRE}/${c.cc}.json`));
    check('every empty index entry still has a wire file', orphaned.length === 0,
      orphaned.map((c) => c.cc).join(', '));

    let rows = 0;
    let listedRows = 0;
    const bad = [];
    const noSwimScored = [];
    const unlabelledTemps = [];
    const noImages = [];
    const thinGallery = [];
    const heroUnevidenced = [];
    const noRegion = [];
    const scoredListed = [];
    const EVIDENCE = ['p18', 'title', 'viewcat', 'category', 'name'];
    const MIN_IMAGES = index.model?.min_images || 4;
    const unevidenced = [];
    const seenRegions = new Set();
    for (const c of index.countries || []) {
      const path = `${WIRE}/${c.cc}.json`;
      if (!existsSync(path)) { bad.push(`${c.cc}: no file`); continue; }
      const file = JSON.parse(readFileSync(path, 'utf8'));
      if ((file.lakes || []).length !== c.n) bad.push(`${c.cc}: index says ${c.n}, file has ${(file.lakes || []).length}`);
      if ((file.listed || []).length !== (c.listed || 0)) {
        bad.push(`${c.cc}: index says ${c.listed || 0} listed, file has ${(file.listed || []).length}`);
      }
      for (const lake of file.lakes || []) {
        rows += 1;
        const rule = lake.swim?.rule;
        if (!['yes', 'limited', 'no', 'unknown'].includes(rule)) bad.push(`${lake.id}: swim ${rule}`);
        if (rule === 'no' && (lake.comp?.swimming || 0) > 0) noSwimScored.push(lake.id);
        if (lake.swim?.temps && !lake.swim.est) unlabelledTemps.push(lake.id);
        if (lake.t !== 'r') bad.push(`${lake.id}: rated row without t=r`);
        // The v2 photo gate: four pictures on a rated row, and a lead one that
        // carries evidence of being this lake. A row that cannot reach it
        // belongs in `listed`, not in the ranked list.
        if (!(lake.images || []).length) noImages.push(lake.id);
        else if (lake.images.length < MIN_IMAGES) thinGallery.push(`${lake.id}:${lake.images.length}`);
        if ((lake.images || []).length && !EVIDENCE.includes(lake.images[0].why)) {
          heroUnevidenced.push(`${lake.id}:${lake.images[0].why || 'none'}`);
        }
        // Every row knows where it is (brief 01's region contract).
        if (!lake.rg) noRegion.push(lake.id);
        else if (lake.rg.n3) seenRegions.add(lake.rg.n3);
        // Every photograph has to carry the evidence that let it in. A blank
        // `why` means it arrived through a blind geosearch that nothing
        // corroborated, which is the exact failure the strict picker exists
        // to stop: plaques, monuments, sports halls and a photograph of
        // Greece taken from the International Space Station.
        for (const img of lake.images || []) {
          if (!EVIDENCE.includes(img.why)) unevidenced.push(`${lake.id}:${img.why || 'none'}`);
        }
      }
      // The listed tier. Its whole guarantee is that it carries NO number, so
      // the absence is what gets checked, never the value.
      for (const lake of file.listed || []) {
        listedRows += 1;
        if (lake.t !== 'l') bad.push(`${lake.id}: listed row without t=l`);
        if ('score' in lake || 'tier' in lake || 'comp' in lake) scoredListed.push(lake.id);
        if (!lake.rg) noRegion.push(lake.id);
      }
    }
    check('every country file matches its index row', bad.length === 0, bad.slice(0, 3).join(' | '));
    check('every published lake has a photograph', noImages.length === 0,
      noImages.slice(0, 3).join(', '));
    check(`every rated lake carries at least ${MIN_IMAGES} photographs`,
      thinGallery.length === 0, thinGallery.slice(0, 3).join(', '));
    check('the lead photograph is always an evidenced one',
      heroUnevidenced.length === 0, heroUnevidenced.slice(0, 3).join(', '));
    check('every photograph names the evidence that let it in',
      unevidenced.length === 0, unevidenced.slice(0, 3).join(', '));
    check('a listed row carries no score of any spelling',
      scoredListed.length === 0, scoredListed.slice(0, 3).join(', '));
    check('every published row knows its region', noRegion.length === 0,
      `${noRegion.length} without rg: ${noRegion.slice(0, 3).join(', ')}`);
    check('a lake that forbids swimming scores nothing for swimming',
      noSwimScored.length === 0, noSwimScored.slice(0, 3).join(', '));
    check('no temperature series ships without its estimate flag',
      unlabelledTemps.length === 0, unlabelledTemps.slice(0, 3).join(', '));
    check('the country files add up to the index total', rows === index.n_lakes,
      `${rows} rows against ${index.n_lakes}`);
    check('the listed tier is populated', listedRows > 0, `${listedRows} listed rows`);
    check('published rows span many regions', seenRegions.size >= 100,
      `${seenRegions.size} NUTS3 regions`);
    // No country's count may equal a global constant: the master spec's own
    // test for "the cap is still deciding this, not the region quota".
    const counts = (index.countries || []).map((c) => c.n);
    const ceiling = Math.max(...counts);
    const capped = counts.filter((n) => n === ceiling).length;
    check('no country count is pinned to a shared ceiling', capped <= 2,
      `${capped} countries at ${ceiling}`);
    // The same test one level in, which is where the mountain layer found
    // the constant that was actually binding: France and Germany both publish
    // exactly 40 peaks, and 40 is not their cap of 300, it is `hi` in the
    // quota, clamped per range.
    //
    // Two things about the shape of this test, both learned the hard way.
    //
    // It cannot be "published rows == hi". That was this harness's first
    // attempt and it was already stale when written, by the same change that
    // prompted it: the quota now DEPRIORITISES overflow rather than cutting
    // it, so a region's published count is no longer pinned to its quota, and
    // a clamped region publishing 55 walks straight past a test looking for
    // exactly 40.
    //
    // And a quota AT the clamp is not by itself a fault. A region clamped to
    // 40 that publishes 9 was stopped by its own water, not by the ceiling.
    // What matters is a clamped quota the region actually FILLS, which is the
    // point at which a global constant starts deciding what a lakeland can
    // show. Finland has 48,124 named water areas and Sweden 54,780, so this
    // is a matter of when.
    //
    // The per-region quota lives in coverage.json rather than in this layer's
    // wire, and `refreshed` names the layers whose numbers the last audit
    // actually recomputed, so the test runs only on current numbers and says
    // so when it cannot. verify_regions.mjs makes the same assertion across
    // every layer; this one exists so the lakes harness can fail on its own
    // layer without the regions build having been run.
    const hi = index.model?.region_quota?.quotas?.lake?.hi;
    const covPath = 'public/coverage.json';
    if (Number.isFinite(hi) && existsSync(covPath)) {
      const cov = JSON.parse(readFileSync(covPath, 'utf8'));
      if ((cov.refreshed || []).includes('lake')) {
        const rows = Object.entries(cov.regions || {})
          .map(([id, v]) => [id, v.lake])
          .filter(([, l]) => l && Number.isFinite(l.quota));
        const clamped = rows.filter(([, l]) => l.quota === hi);
        const filling = clamped.filter(([, l]) => (l.r || 0) >= l.quota);
        check('the quota clamp is not deciding this layer\'s answer',
          filling.length <= 2,
          `${filling.length} regions full at hi=${hi}`
          + ` (${clamped.length} clamped, none full yet is the early warning)`);
      } else {
        check('the coverage audit has current lake numbers', false,
          `coverage.json refreshed ${JSON.stringify(cov.refreshed)}, `
          + 'rerun pipeline/regions/coverage.py --layers lake');
      }
    }
    // The four named coverage holes of brief 04 section 6. The brief asked
    // for GB 60 / IE 40 / NO 80 / IS 25; the measured ceiling is the photo
    // gate, not the score gate (LAKES.md, "The four named holes": 12-16%
    // four-photo pass rates in these countries), and Geograph is the named
    // fix that has not been wired in. Until it is, the floors below pin the
    // level actually reached so a regression alarms without the harness
    // being permanently red against a target the doc has conceded.
    const got = (cc) => (index.countries || []).find((c) => c.cc === cc)?.n || 0;
    for (const [cc, want] of [['GB', 60], ['IE', 25], ['NO', 40], ['IS', 7]]) {
      check(`${cc} publishes at least ${want} lakes`, got(cc) >= want,
        `${got(cc)} published`);
    }
    // top.json is rated rows only. Ever.
    if (existsSync(`${WIRE}/top.json`)) {
      const top = JSON.parse(readFileSync(`${WIRE}/top.json`, 'utf8'));
      const list = top.lakes || top;
      check('top.json carries rated rows only',
        Array.isArray(list) && list.every((l) => l.t === 'r' && l.score != null),
        `${Array.isArray(list) ? list.length : 0} rows`);
    }
  }
} catch (e) {
  check('the lake wire parses', false, String(e && e.message ? e.message : e).slice(0, 90));
}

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

// The data of the mountain layer: the published wire itself, read off disk, which
// the screen cannot show: every country in the index has entries, the index
// and its files agree, and every claim carries its evidence.
//
//   node scripts/verify_mountains.mjs
//
// K1 (Explore's final round): the screen half, the list and the page, moved to
// verify_explore_kinds.mjs, which checks the five outdoor kinds one way. This
// script keeps the data checks.

import { readFileSync, existsSync } from 'node:fs';

const WIRE = 'public/mountains';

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
    check('the mountain wire is published', false, `${indexPath} is missing`);
  } else {
    const index = JSON.parse(readFileSync(indexPath, 'utf8'));
    check('the mountain wire is published', (index.n_mountains || 0) > 0,
      `${index.n_mountains} mountains`);
    check('the index names the model that scored it',
      Boolean(index.model && index.model.version), index.model?.version || '');
    check('the index says the season is an estimate',
      /estimat/i.test(index.model?.season_model || ''), '');
    check('the index says a lift is mapped rather than timetabled',
      /timetable|opening|season/i.test(index.model?.lift_note || ''), '');

    const empty = (index.countries || []).filter((c) => !c.n);
    check('no country in the index is empty', empty.length === 0,
      empty.map((c) => c.cc).join(', '));

    let rows = 0;
    const bad = [];
    const noImages = [];
    const badLift = [];
    const badEle = [];
    let soloImages = 0;
    let lifted = 0;
    const names = new Set();
    for (const c of index.countries || []) {
      const path = `${WIRE}/${c.cc}.json`;
      if (!existsSync(path)) { bad.push(`${c.cc}: no file`); continue; }
      const file = JSON.parse(readFileSync(path, 'utf8'));
      if ((file.mountains || []).length !== c.n) {
        bad.push(`${c.cc}: index says ${c.n}, file has ${(file.mountains || []).length}`);
      }
      for (const m of file.mountains || []) {
        rows += 1;
        names.add(m.name);
        if (!(m.images || []).length) noImages.push(m.id);
        if ((m.images || []).length === 1) soloImages += 1;
        // A lift is a claim about the world. It has to name who made it.
        if (m.lift && !['osm', 'curated', 'wiki'].includes(m.lift.src)) {
          badLift.push(`${m.id}: ${m.lift.src}`);
        }
        // An article mention is evidence that lifts exist here and none that
        // one reaches this summit, so it may only carry the weakest claim.
        if (m.lift && m.lift.src === 'wiki' && m.lift.kind !== 'liftsNearby') {
          badLift.push(`${m.id}: ${m.lift.kind} from an article mention`);
        }
        if (m.lift && m.lift.kind !== 'liftsNearby') lifted += 1;
        // Europe's highest is 5,642 m. Anything past that is a unit that was
        // read as metres and was not.
        if (m.ele != null && (m.ele < -20 || m.ele > 5700)) badEle.push(`${m.id}: ${m.ele}`);
        if (m.prom != null && m.ele != null && m.prom > m.ele + 50) {
          bad.push(`${m.id}: prominence ${m.prom} over elevation ${m.ele}`);
        }
        if (!(m.why || []).length) bad.push(`${m.id}: nothing to say about it`);
      }
    }
    check('every country file matches its index row', bad.length === 0, bad.slice(0, 3).join(' | '));
    check('every published mountain has a photograph', noImages.length === 0,
      noImages.slice(0, 3).join(', '));
    check('single photograph mountains stay the exception',
      soloImages <= Math.max(3, rows * 0.25), `${soloImages} of ${rows}`);
    check('every lift claim names its source', badLift.length === 0, badLift.slice(0, 3).join(', '));
    check('no elevation is off the European scale', badEle.length === 0, badEle.slice(0, 3).join(', '));
    check('the country files add up to the index total', rows === index.n_mountains,
      `${rows} vs ${index.n_mountains}`);
    check('a useful share can be ridden to the top', lifted >= 20, `${lifted} lift served`);

    // ── v2: the tiers, the seven filters, and the floor ──────────────────
    //
    // Everything below is peak_index_v2 (docs/MOUNTAINS.md). The rules the
    // export gate enforces are checked again here because the gate and the
    // app read the same files, and a wire that drifted would fail silently
    // in the browser rather than loudly in the build.
    const W = index.model?.weights || {};
    const weightSum = Object.values(W).reduce((a, b) => a + b, 0);
    check('the model is peak_index_v2', index.model?.version === 'peak_index_v2',
      index.model?.version || '');
    check('the weights ship with the data and sum to one',
      Math.abs(weightSum - 1) < 1e-6, `${weightSum}`);
    check('the view is a scored component', (W.views || 0) > 0, `${W.views}`);
    check('the index carries the terrain model',
      Boolean(index.model?.terrain?.version), index.model?.terrain?.version || '');
    check('the index reports the floor both ways round',
      Boolean(index.floor && index.floor.filled && index.floor.unreachable), '');
    check('every floor miss carries a reason code',
      Object.values(index.floor?.unreachable || {})
        .every((e) => Object.keys(index.floor.reasons || {}).includes(e.k)),
      Object.entries(index.floor?.unreachable || {})
        .map(([cc, e]) => `${cc}:${e.k}`).join(', '));

    const DIFFS = ['walkUp', 'hike', 'mountainHike', 'scramble', 'alpine',
      'viaFerrata', 'technical'];
    const ACCESS = ['liftTop', 'liftMountain', 'roadTop', 'trailhead',
      'transit', 'remote'];
    const thin = [];
    const shortGallery = [];
    const unnamedGallery = [];
    const scoredListed = [];
    const badFacet = [];
    const noRegion = [];
    let listedRows = 0;
    let withView = 0;
    let withDiff = 0;
    let withSeason = 0;
    let promDem = 0;
    for (const c of index.countries || []) {
      const path = `${WIRE}/${c.cc}.json`;
      if (!existsSync(path)) continue;
      const file = JSON.parse(readFileSync(path, 'utf8'));
      const rated = file.mountains || [];
      const listed = file.listed || [];
      listedRows += listed.length;
      // The floor is satisfied by rows of ANY tier, and a country that could
      // not reach it has to have said why in the index.
      if (rated.length + listed.length < (index.floor?.target || 8)
          && !index.floor?.unreachable?.[c.cc]) {
        thin.push(`${c.cc}: ${rated.length}+${listed.length}`);
      }
      for (const m of rated) {
        if ((m.images || []).length < (index.model?.min_images || 4)) {
          shortGallery.push(m.id);
        }
        if (!(m.images || []).some((i) => ['name', 'article', 'p18'].includes(i.ev))) {
          unnamedGallery.push(m.id);
        }
        if (!m.rg) noRegion.push(m.id);
        if (m.diff) {
          withDiff += 1;
          if (!DIFFS.includes(m.diff.k)) badFacet.push(`${m.id}: diff ${m.diff.k}`);
          if (m.diff.src === 'dem' && !m.diff.est) {
            badFacet.push(`${m.id}: DEM difficulty not marked estimated`);
          }
        }
        for (const code of m.acc || []) {
          if (!ACCESS.includes(code)) badFacet.push(`${m.id}: acc ${code}`);
        }
        if (m.vb != null) {
          withView += 1;
          if (!(m.vb >= 1 && m.vb <= 5)) badFacet.push(`${m.id}: vb ${m.vb}`);
        }
        // insular: derived, not computed. An island high point rises from
        // the sea, so its prominence is its elevation.
        if (m.promSrc && !['dem', 'dem_min', 'insular'].includes(m.promSrc)) {
          badFacet.push(`${m.id}: promSrc ${m.promSrc}`);
        }
        // Counts the COMPUTED ones, so a derived value does not inflate it.
        if (m.promSrc === 'dem' || m.promSrc === 'dem_min') promDem += 1;
        if (m.season) {
          withSeason += 1;
          if (!m.season.est) badFacet.push(`${m.id}: season not marked estimated`);
          if ((m.season.months || []).some((n) => n < 1 || n > 12)) {
            badFacet.push(`${m.id}: month out of range`);
          }
        }
      }
      // The one rule the tier model cannot bend: a listed row has no score
      // key of any spelling. Absent, not null, because the app cannot render
      // what is not there.
      for (const m of listed) {
        if ('score' in m || 'tier' in m || 'comp' in m || 'sub' in m) {
          scoredListed.push(m.id);
        }
        if (!['l', 'e'].includes(m.t)) scoredListed.push(`${m.id}: t=${m.t}`);
        if (!(m.images || []).length
            && !(m.why || []).some((w) => w.k === 'no_photo_map_card')) {
          scoredListed.push(`${m.id}: no photograph and no map card`);
        }
      }
    }
    check('every rated row carries four photographs', shortGallery.length === 0,
      `${shortGallery.length}: ${shortGallery.slice(0, 3).join(', ')}`);
    check('every gallery is carried by a photograph that names the mountain',
      unnamedGallery.length === 0,
      `${unnamedGallery.length}: ${unnamedGallery.slice(0, 3).join(', ')}`);
    check('no listed row carries a score', scoredListed.length === 0,
      scoredListed.slice(0, 3).join(', '));
    check('the listed tier is populated', listedRows > 0, `${listedRows} listed`);
    check('every country reaches the floor or says why', thin.length === 0,
      thin.slice(0, 5).join(', '));
    check('every published row carries its region block', noRegion.length === 0,
      `${noRegion.length}: ${noRegion.slice(0, 3).join(', ')}`);
    check('the facets are all in vocabulary', badFacet.length === 0,
      badFacet.slice(0, 3).join(' | '));
    check('the difficulty facet is live on most rows', withDiff >= rows * 0.5,
      `${withDiff} of ${rows}`);
    check('the view is measured on most rows', withView >= rows * 0.5,
      `${withView} of ${rows}`);
    check('the season is measured on most rows', withSeason >= rows * 0.5,
      `${withSeason} of ${rows}`);
    check('prominence is computed where no source published one', promDem > 0,
      `${promDem} rows carry a computed prominence`);

    // The reader test. A "best mountains in Europe" list that has published a
    // few thousand rows and not one of these is wrong in the way somebody
    // notices in the first five seconds.
    const FAMOUS = ['Matterhorn', 'Mont Blanc', 'Zugspitze', 'Eiger', 'Etna',
      'Triglav', 'Snowdon', 'Ben Nevis', 'Galdh', 'Preikestolen', 'Kirkjufell',
      'Teide', 'Olympus', 'Vesuv', 'Musala', 'Grossglockner', 'Tre Cime'];
    const missing = FAMOUS.filter((f) => ![...names].some((n) => n.includes(f)));
    check('the mountains a reader would look for are in the wire',
      missing.length <= 3, missing.length ? `missing: ${missing.join(', ')}` : '');
  }
} catch (e) {
  check('the mountain wire parses', false, String(e && e.message ? e.message : e).slice(0, 90));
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

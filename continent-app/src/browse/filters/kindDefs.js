/*
 * What each of Explore's six kinds can be filtered on (K1, the final round).
 * kindFilters.js is the engine, FilterSheet.jsx draws it; this file is only
 * the list, in the pane's own order.
 *
 * A block is one subject of the pane:
 *   { range }                         a histogram with two handles (one with `one`)
 *   { drawn, options }                tiles with a drawing (filterArt.jsx)
 *   { photo, options }                tiles with a photo
 *   { months, range }                 twelve months; the temperature under them
 *   { facts, options }                tiles with an icon
 *   { land }                          the countries
 *   { more }                          what the pane keeps folded: more blocks
 *
 * `any` names a group in which one option is enough (an option may name its
 * own); without it every chosen option has to hold. An option's test reads fields the
 * served rows carry, each checked over all of them on 2026-12-22. `wait` marks
 * the few no row can answer yet: they stay away until one does.
 */
import { bandAtLeast } from '../../lib/rating.js';
import { noCarOk, quietOk } from '../../lib/guidedSearch.js';
import { sacBand, transitModes } from '../../lib/routeEffort.js';
import { tripSuitability } from '../../lib/trailCards.js';
import { trailClimbUp } from '../../lib/trailStory.js';
import { cycleClimbBand, cycleSurfaceBand } from '../../lib/cycleStory.js';
import { lakeDoings } from '../../lib/lakeStory.js';
import { PICKS } from './filterModel.js';

const steps = (from, n, by) => Array.from({ length: n }, (_, i) => from + i * by);
const o = (id, labelKey, test, extra) => ({ id, labelKey, test, ...extra });

const SCORE_EDGES = steps(2.5, 15, 0.5);
const score = (get) => ({ range: { id: 's', labelKey: 'kf.score', edges: SCORE_EDGES, one: true, get } });
const natureScore = score((r) => r.v5?.score);
const WATER_EDGES = steps(8, 24, 1);
const land = { land: 'kf.land' };

const pick = (id, extra) => o(id, `kf.o.${id}`, (p, ctx) => PICKS[id].test(p, ctx.guided), extra);

const places = {
  ccOf: (p) => p.iso2,
  blocks: [
    { range: { id: 'e', labelKey: 'kf.perDay', unit: 'money', edges: steps(40, 20, 10), get: (p) => p.cost?.dayEur } },
    { drawn: 'kf.size', any: 'size', options: [pick('village'), pick('town'), pick('city')] },
    { photo: 'kf.around', any: 'water', options: [pick('sea'), pick('lake'), pick('mountains', { any: 'feel' }), pick('island', { any: 'feel' })] },
    { months: 'pick', label: 'kf.when', range: { id: 't', labelKey: 'kf.dayTemp', unit: 'deg', monthly: true, edges: steps(8, 16, 2), get: (p) => p.taste?.tmax_by_month } },
    score((p) => p.rating?.score),
    { facts: 'kf.good', options: [
      o('nocar', 'kf.o.nocar', (p) => noCarOk(p), { icon: 'train' }),
      o('quiet', 'kf.o.quiet', (p, ctx) => quietOk(p, ctx.when), { icon: 'quiet' }),
      pick('hiking', { icon: 'boot' }),
      pick('oldtown', { icon: 'old' }),
      o('gem', 'kf.o.gem', (p) => !!p.rating?.hidden_gem, { icon: 'gem' }),
      o('unesco', 'kf.o.unesco', (p) => !!p.beauty?.unesco, { icon: 'un' }),
      o('saved', 'kf.o.saved', (p, ctx) => !!ctx.saved?.has?.(p.id), { icon: 'mark', live: 'saved' }),
    ] },
    land,
    { more: [
      { facts: 'filters.yourStyle', options: [o('match', 'kf.o.match', (p, ctx) => (ctx.fitOf?.(p)?.F ?? 0) >= 0.7, { live: 'fitOf' })] },
      { facts: 'kf.score', options: [o('top', 'filters.topRated', (p) => bandAtLeast(p.rating, 'excellent'))] },
    ] },
  ],
};

const trailFact = (id, codes, extra) => o(id, `kf.o.${id}`, (tr, x) => codes.some((c) => x.codes.includes(c)), extra);
// tripSuitability reads a file's old `winter` code as allYear (REQ-data-6: walkable all year is what it always meant).
const suits = (id, labelKey) => o(id, labelKey, (tr) => tripSuitability(tr).includes(id));
const grade = (id, labelKey) => o(id, labelKey || `kf.o.${id}`, (tr) => tr.f?.g === id);

const trails = {
  ccOf: (tr) => tr.country,
  // What the line passes: found on the ground (hl) or told as a reason.
  facts: (tr) => ({ codes: [...(tr.f?.hl || []), ...(tr.reasons || []).map((x) => x.code)] }),
  blocks: [
    { range: { id: 'km', labelKey: 'kf.length', unit: 'km', edges: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 25, 30, 40, 50, 75, 100, 150, 200], get: (tr) => (tr.distance_m == null ? null : tr.distance_m / 1000) } },
    { drawn: 'kf.grade', any: 'grade', options: [grade('easy', 'kf.o.light'), grade('moderate'), grade('hard'), grade('very_hard')] },
    { range: { id: 'h', labelKey: 'kf.walking', unit: 'hour', edges: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 10, 15, 20, 30, 50], get: (tr) => (tr.duration_min ? tr.duration_min / 60 : null) } },
    { range: { id: 'up', labelKey: 'kf.climbing', unit: 'm', edges: [0, 50, 100, 150, 200, 300, 400, 500, 600, 700, 800, 1000, 1200, 1500, 2000, 3000, 4000], get: trailClimbUp } }, // the climb the card prints
    { facts: 'kf.onTheWay', options: [
      o('loop', 'kf.o.loop', (tr) => !!tr.is_loop, { icon: 'loop', any: 'shape' }),
      trailFact('huts', ['hut', 'huts'], { icon: 'hut' }),
      trailFact('summit', ['summit'], { icon: 'top' }),
      trailFact('water', ['lake'], { icon: 'swim' }),
      trailFact('waterfall', ['waterfall'], { icon: 'fall' }),
      trailFact('viewpoint', ['viewpoint'], { icon: 'view' }),
      trailFact('coast', ['coast'], { icon: 'coast' }),
    ] },
    natureScore,
    land,
    { more: [
      { facts: 'trails.hlLabel', options: [
        o('forest', 'trails.hlForest', (tr, x) => x.codes.includes('forest')),
        o('castle', 'trails.hlCastle', (tr, x) => x.codes.includes('castle')),
        o('gorge', 'trails.hlGorge', (tr, x) => x.codes.includes('gorge')),
      ] },
      { facts: 'trails.suitLabel', any: 'suits', options: [
        suits('family', 'trails.suitFamily'), suits('beginner', 'trails.suitBeginner'), suits('dog', 'trails.suitDog'),
        suits('stroller', 'trails.suitStroller'), suits('wheelchair', 'trails.suitWheelchair'), suits('allYear', 'trails.suitAllYear'),
      ] },
      { facts: 'trails.shapeLabel', any: 'shape', options: [
        o('point', 'trails.shapePoint', (tr) => tr.f?.rt === 'point'),
        o('out_back', 'trails.shapeOutBack', (tr) => tr.f?.rt === 'out_back'),
        o('figure8', 'trails.shapeFigure8', (tr) => tr.f?.rt === 'figure8'),
      ] },
      { facts: 'kf.grade', any: 'grade', options: [grade('alpine', 'trails.gradeAlpine')] },
      { facts: 'route.facetSac', any: 'sac', wait: true, options: [
        o('sac1', 'route.sacT1', (tr) => sacBand(tr.sac_scale) === 'T1'),
        o('sac2', 'route.sacT2', (tr) => sacBand(tr.sac_scale) === 'T2'),
        o('sac3', 'route.sacT3plus', (tr) => sacBand(tr.sac_scale) === 'T3'),
      ] },
      { facts: 'route.facetTransit', wait: true, options: [o('reach', 'route.facetTransitOn', (tr) => transitModes(tr.transit).length > 0)] },
    ] },
  ],
};

const why = (r) => (r.why || []).map((w) => w.k);
const natureFacts = (r) => ({ why: why(r), tags: r.tags || [], best: r.bestFor || [], sv: r.services || [] });
const told = (code) => (r, x) => x.why.includes(code) || x.tags.includes(code);

const beaches = {
  ccOf: (b) => b.cc,
  facts: natureFacts,
  blocks: [
    { months: 'open', label: 'kf.when', range: { id: 't', labelKey: 'kf.seaTemp', unit: 'deg', monthly: true, edges: WATER_EDGES, get: (b) => b.sea_temp } },
    { drawn: 'kf.ground', any: 'ground', options: [
      o('sand', 'kf.o.sand', (b) => b.surface === 'sand'),
      o('pebble', 'kf.o.pebble', (b) => ['pebble', 'gravel', 'fineGravel', 'shingle'].includes(b.surface)),
    ] },
    { range: { id: 'm', labelKey: 'kf.length', unit: 'm', edges: [0, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000], get: (b) => b.lengthM } },
    { facts: 'kf.onTheBeach', options: [
      o('clean', 'kf.o.clean', (b) => b.water?.class === 'Excellent', { icon: 'wave', any: 'water' }),
      o('sunset', 'kf.o.sunset', (b, x) => !!b.sunset || x.best.includes('sunset'), { icon: 'set' }),
      o('walk', 'kf.o.walk', (b) => !!b.walkFrom, { icon: 'boot' }),
      o('food', 'kf.o.food', (b, x) => x.sv.includes('food'), { icon: 'food' }),
      o('parking', 'kf.o.parking', (b, x) => x.sv.includes('parking'), { icon: 'park' }),
      o('guard', 'kf.o.guard', (b) => !!b.lifeguard, { icon: 'guard' }),
      o('cliffs', 'kf.o.cliffs', told('cliffs'), { icon: 'peak' }),
      o('pines', 'kf.o.pines', told('pines'), { icon: 'pine' }),
    ] },
    natureScore,
    land,
    { more: [
      { facts: 'beach.facetSetting', any: 'setting', options: [
        o('dunes', 'beach.fSettingDunes', told('dunes')),
        o('lagoon', 'beach.fSettingLagoon', told('lagoon')),
        o('park', 'beach.fSettingPark', (b, x) => x.why.includes('nationalPark') || x.why.includes('reserve')),
        o('rock', 'beach.fSubstrateRock', (b) => b.surface === 'rock', { any: 'ground' }),
      ] },
      { facts: 'beach.facetWildness', any: 'wild', options: [
        o('wild', 'beach.fWildnessWild', told('undeveloped')),
        o('quiet', 'beach.fWildnessQuiet', (b, x) => x.why.includes('quiet')),
        o('developed', 'beach.fWildnessDeveloped', (b, x) => x.why.includes('resortStrip')),
      ] },
      { facts: 'beach.facetSize', any: 'size', options: [
        o('cove', 'beach.fSizeCove', (b) => b.size === 'cove'),
        o('beach', 'beach.fSizeBeach', (b) => b.size === 'beach'),
        o('strand', 'beach.fSizeStrand', (b) => b.size === 'strand'),
      ] },
      { facts: 'beach.facetWater', any: 'water', options: [
        o('water2', 'beach.fWaterGood', (b) => b.water?.class === 'Good'),
        o('water3', 'beach.fWaterSufficient', (b) => b.water?.class === 'Sufficient'),
        o('water0', 'beach.fWaterUnrated', (b) => !b.water?.class),
      ] },
      { facts: 'beach.facetFacilities', options: [
        o('toilets', 'beach.fFacilitiesToilets', (b, x) => x.sv.includes('toilets')),
        o('stepfree', 'beach.fFacilitiesStepfree', (b) => !!b.wheelchair),
        o('naturist', 'beach.fNaturistYes', (b) => !!b.nudism),
      ] },
      { facts: 'beach.facetProtected', any: 'protected', options: [
        o('natura', 'beach.fProtectedNatura2000', (b) => b.prot?.net === 'natura2000'),
        o('emerald', 'beach.fProtectedEmerald', (b) => b.prot?.net === 'emerald'),
        o('national', 'beach.fProtectedNational', (b) => !!b.protected?.np),
      ] },
      { facts: 'beach.facetBestfor', any: 'best', options: [
        o('swimming', 'beach.fBestforSwimming', (b, x) => x.best.includes('swimming')),
        o('walkers', 'beach.fBestforWalking', (b, x) => x.best.includes('walkers')),
        o('surf', 'beach.fBestforSurf', (b, x) => x.best.includes('surfing')),
      ] },
    ] },
  ],
};

const doing = (id, labelKey) => o(id, labelKey, (l, x) => x.doings.has(id));
const wild = (l) => l.comp?.wildness;

const lakes = {
  ccOf: (l) => l.cc,
  facts: (l) => ({ ...natureFacts(l), doings: lakeDoings(l) }),
  blocks: [
    // Below zero is ice, not water.
    { months: 'open', label: 'kf.when', range: { id: 't', labelKey: 'kf.lakeTemp', unit: 'deg', monthly: true, edges: WATER_EDGES, get: (l) => l.swim?.temps?.map((v) => (v == null || v < 0 ? null : v)) } },
    { range: { id: 'km2', labelKey: 'kf.size', unit: 'km2', edges: [0, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 25, 50, 100, 200], get: (l) => l.size?.areaKm2 } },
    { range: { id: 'alt', labelKey: 'kf.height', unit: 'm', edges: [0, 100, 200, 300, 400, 500, 600, 800, 1000, 1250, 1500, 1750, 2000, 2500], get: (l) => l.size?.elevM ?? l.alt_m } },
    { facts: 'kf.atTheLake', options: [
      o('swimming', 'kf.o.swimming', (l, x) => x.best.includes('swimming'), { icon: 'swim' }),
      o('clean', 'kf.o.clean', (l) => l.water?.class === 'Excellent', { icon: 'wave', any: 'water' }),
      o('walks', 'kf.o.walks', (l) => !!l.walks, { icon: 'boot' }),
      o('kayaking', 'kf.o.kayaking', (l, x) => x.best.includes('kayaking') || x.doings.has('kayak'), { icon: 'kayak' }),
      o('food', 'kf.o.food', (l, x) => x.sv.includes('food'), { icon: 'food' }),
      o('parking', 'kf.o.parking', (l, x) => x.sv.includes('parking'), { icon: 'park' }),
      o('mountains', 'kf.o.mountains', (l, x) => x.tags.includes('mountains') || x.why.includes('mountains') || (l.size?.elevM ?? 0) >= 800, { icon: 'peak' }),
      o('ferry', 'kf.o.ferry', (l) => !!l.ferry, { icon: 'coast' }),
    ] },
    natureScore,
    land,
    { more: [
      { facts: 'lake.filterSwim', any: 'swim', options: ['yes', 'limited', 'no', 'unknown'].map((k) => (
        o(`swim_${k}`, `lake.swim${k[0].toUpperCase()}${k.slice(1)}`, (l) => l.swim?.rule === k))) },
      { facts: 'lake.filterSetting', any: 'setting', options: [
        o('forest', 'lake.setForest', (l, x) => x.why.includes('forest')),
        o('islands', 'lake.setIsland', (l, x) => x.why.includes('islands')),
        o('urban', 'lake.setUrban', (l, x) => x.why.includes('resortShore')),
        o('lowland', 'lake.setLowland', (l, x) => (l.size?.elevM ?? 999) < 200 && !x.why.includes('mountains')),
      ] },
      { facts: 'lake.filterActivity', any: 'doing', options: [
        doing('sail', 'lake.doSail'), doing('dive', 'lake.doDive'), doing('boat', 'lake.doBoat'), doing('fish', 'lake.doFish'),
        o('shorewalk', 'lake.doShorePath', (l, x) => x.why.includes('shoreWalk') || x.why.includes('shorePath')),
      ] },
      { facts: 'lake.filterShore', any: 'shore', options: [
        o('shorepath', 'lake.shorePublicPath', (l, x) => x.why.includes('shorePath')),
        o('shorebeach', 'lake.shoreBeach', told('shoreBeach')),
        o('shorelimited', 'lake.shoreLimited', (l, x) => x.why.includes('privateShore')),
      ] },
      { facts: 'lake.filterWildness', any: 'wild', options: [
        o('wild', 'lake.wildWild', (l) => (wild(l) ?? 0) >= 0.85),
        o('quiet', 'lake.wildQuiet', (l) => (wild(l) ?? 0) >= 0.55 && wild(l) < 0.85),
        o('developed', 'lake.wildDeveloped', (l) => (wild(l) ?? 1) < 0.55),
      ] },
      { facts: 'lake.filterWater', any: 'water', options: [
        o('water2', 'lake.waterGood', (l) => l.water?.class === 'Good'),
        o('water3', 'lake.waterSufficient', (l) => l.water?.class === 'Sufficient'),
        o('water0', 'lake.waterUnrated', (l) => !l.water?.class),
      ] },
      { facts: 'lake.filterProtected', any: 'protected', options: [
        o('national', 'lake.protNationalPark', (l) => !!l.protected?.np),
        o('reserve', 'lake.protReserve', (l) => !!l.protected?.name && !l.protected?.np),
        o('unesco', 'lake.protUnesco', told('unesco')),
      ] },
    ] },
  ],
};

const access = (id, labelKey) => o(id, labelKey, (m) => !!m.acc?.includes(id));
const WALKED = ['walkUp', 'hike', 'mountainHike'];
const CLIMBED = ['scramble', 'alpine', 'viaFerrata', 'technical'];

const mountains = {
  ccOf: (m) => m.cc,
  facts: natureFacts,
  // A summit under snow all year has warmest months, not months to walk it.
  monthsOf: (m) => (m.season?.snowbound ? [] : m.season?.months || []),
  blocks: [
    { range: { id: 'ele', labelKey: 'kf.height', unit: 'm', edges: [0, 250, 500, 750, 1000, 1250, 1500, 1750, 2000, 2250, 2500, 2750, 3000, 3250, 3500, 3750, 4000, 4500], get: (m) => m.ele } },
    { drawn: 'kf.wayUp', any: 'way', options: [
      o('walk', 'kf.o.walkUp', (m) => WALKED.includes(m.diff?.k)),
      o('up', 'kf.o.liftUp', (m) => !!(m.acc?.includes('liftTop') || m.acc?.includes('roadTop'))),
      o('climb', 'kf.o.climbUp', (m) => CLIMBED.includes(m.diff?.k)),
    ] },
    { months: 'mask', label: 'kf.when' },
    { facts: 'kf.atTheTop', options: [
      o('viewpoint', 'kf.o.lookout', (m, x) => x.tags.includes('viewpoint') || x.best.includes('viewpoint'), { icon: 'view' }),
      o('hut', 'kf.o.huts', (m) => !!m.huts, { icon: 'hut' }),
      o('summitFood', 'kf.o.summitFood', (m, x) => x.tags.includes('summitFood'), { icon: 'food' }),
      o('highpoint', 'kf.o.highpoint', (m, x) => !!m.highpointOf || x.tags.includes('highpoint'), { icon: 'top' }),
      o('families', 'kf.o.families', (m, x) => x.best.includes('families'), { icon: 'fam' }),
      o('glacier', 'kf.o.glacier', (m, x) => x.tags.includes('glacier'), { icon: 'drop' }),
    ] },
    natureScore,
    land,
    { more: [
      { facts: 'mtn.filterAccess', any: 'access', options: [
        access('liftTop', 'mtn.accLiftTop'), access('roadTop', 'mtn.accRoadTop'), access('liftMountain', 'mtn.accLiftMountain'),
        access('trailhead', 'mtn.accTrailhead'), access('transit', 'mtn.accTransit'), access('remote', 'mtn.accRemote'),
      ] },
      { facts: 'mtn.filterDifficulty', any: 'diff', options: [...WALKED, ...CLIMBED].map((k) => (
        o(`d_${k}`, `mtn.diff${k[0].toUpperCase()}${k.slice(1)}`, (m) => m.diff?.k === k, k === 'viaFerrata' ? { wait: true } : undefined))) },
      { facts: 'mtn.filterLabel', any: 'sort', options: [
        o('volcano', 'mtn.chipVolcano', (m, x) => m.kind === 'volcano' || x.why.includes('volcanic') || x.why.includes('activeVolcano')),
        o('waterview', 'mtn.chipWaterView', (m) => !!m.view?.water),
      ] },
      { facts: 'mtn.filterViews', any: 'view', options: [5, 4, 3, 2, 1].map((v) => o(`v${v}`, `mtn.view${v}`, (m) => m.vb === v)) },
      { range: { id: 'prom', labelKey: 'mtn.filterProminence', unit: 'm', edges: [0, 50, 100, 150, 200, 300, 400, 500, 600, 800, 1000, 1500, 2000, 3000], get: (m) => m.prom } },
    ] },
  ],
};

const ride = (id, icon, code = id) => o(id, `kf.o.${id}`, (r, x) => x.codes.includes(code), { icon });
const bike = (id) => o(id, `kf.o.${id}`, (r) => r.bike === id);

const cycling = {
  ccOf: (r) => r.cc,
  facts: (r) => ({ codes: (r.why || []).map((w) => w.code) }),
  blocks: [
    { range: { id: 'km', labelKey: 'kf.length', unit: 'km', edges: [0, 5, 10, 15, 20, 25, 30, 35, 40, 50, 60, 70, 80, 100, 125, 150, 200, 300, 500], get: (r) => r.km } },
    { drawn: 'kf.bike', any: 'bike', options: [bike('touring'), bike('gravel'), bike('mtb')] },
    { range: { id: 'free', labelKey: 'kf.carFree', unit: 'pct', one: true, edges: steps(0, 20, 5), get: (r) => (r.free == null ? null : r.free * 100) } },
    { range: { id: 'up', labelKey: 'kf.climbing', unit: 'm', edges: [0, 50, 100, 150, 200, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000], get: (r) => r.asc } },
    { facts: 'kf.onTheWay', options: [
      o('loop', 'kf.o.loop', (r, x) => !!r.loop || r.rt === 'loop' || x.codes.includes('loop'), { icon: 'loop' }),
      ride('railAccess', 'train'),
      ride('calm', 'quiet', 'quiet'),
      ride('coast', 'coast'),
      ride('views', 'view'),
      o('flat', 'kf.o.flat', (r, x) => x.codes.includes('flat') || cycleClimbBand(r) === 'flat', { icon: 'flat', any: 'climb' }),
      o('euro', 'kf.o.euro', (r) => !!r.sec || /EuroVelo/.test(String(r.fam)), { icon: 'euro' }),
    ] },
    land,
    { more: [
      { range: { id: 'h', labelKey: 'kf.riding', unit: 'hour', edges: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 10, 15, 20, 30, 50], get: (r) => (r.dur?.min ? r.dur.min / 60 : null) } },
      { facts: 'cycle.facSurface', any: 'surface', options: [
        o('paved', 'cycle.facPaved', (r) => cycleSurfaceBand(r) === 'paved'),
        o('mixed', 'cycle.facMixed', (r) => cycleSurfaceBand(r) === 'mixed'),
        o('rough', 'cycle.facRough', (r) => cycleSurfaceBand(r) === 'rough'),
      ] },
      { facts: 'cycle.facClimb', any: 'climb', options: [
        o('rolling', 'cycle.facRolling', (r) => cycleClimbBand(r) === 'rolling'),
        o('hilly', 'cycle.facHilly', (r) => cycleClimbBand(r) === 'hilly'),
      ] },
      { facts: 'cycle.facNetwork', any: 'net', options: ['Icn', 'Ncn', 'Rcn', 'Lcn'].map((k) => (
        o(k.toLowerCase(), `cycle.facNet${k}`, (r) => r.net === k.toLowerCase()))) },
      natureScore,
    ] },
  ],
};

export const KIND_DEFS = { places, trails, beaches, lakes, mountains, cycling };

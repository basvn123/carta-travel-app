// K1, account round, lane B: Account's choices write the store Explore and
// Plan read, cover every option the app prices, and never say a price.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { STAY_TIERS as STAY_TIER_LIST } from '../src/lib/stayPrice.js';
import { makeSettingsSetters } from '../src/lib/settings/setters.js';
import { PROFILES } from '../src/lib/lifestyleProfiles.js';
import { nodeFacet, nodeLabel } from '../src/lib/taste/profile.js';

// The pictures are assets only Vite can load; here their address is enough.
registerHooks({
  load: (url, ctx, next) => (url.endsWith('.webp')
    ? { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(url)};` }
    : next(url, ctx)),
});
const { SLEEP_PICKS, offeredSleepPicks, sleepLabel, sleepPick, starsOf, tierForPick } = await import('../src/auth/account/choices/sleepPicks.js');

const dir = new URL('../src/auth/account/choices/', import.meta.url);
const files = readdirSync(dir).map((f) => [f, readFileSync(new URL(f, dir), 'utf8')]);

test('Slapen covers every bed the app prices, each under one picture', () => {
  const covered = SLEEP_PICKS.flatMap((p) => p.tiers);
  assert.deepEqual([...covered].sort(), [...STAY_TIER_LIST].sort());
  assert.equal(new Set(covered).size, covered.length);
});

test('a tap keeps the finer choice already made, else lands on the usual one', () => {
  const picks = offeredSleepPicks(STAY_TIER_LIST);
  const hotel = picks.find((p) => p.key === 'hotel');
  assert.equal(tierForPick(hotel, 'home'), 'hotel3');
  assert.equal(tierForPick(hotel, 'hotel5'), 'hotel5');
  assert.equal(tierForPick(picks.find((p) => p.key === 'hostel'), 'home'), 'dorm');
  // A dataset without dorms or three stars offers what it has.
  const few = offeredSleepPicks(['home', 'private', 'hotel4']);
  assert.deepEqual(few.map((p) => p.key), ['hostel', 'hotel', 'home']);
  assert.equal(tierForPick(few[0], 'home'), 'private');
  assert.equal(tierForPick(few[1], 'home'), 'hotel4');
});

test('old and unknown tiers still land on a picture and a word', () => {
  assert.equal(sleepPick('hotel').key, 'hotel');
  assert.equal(starsOf('hotel'), 3);
  for (const v of [undefined, null, 'castle']) assert.equal(sleepPick(v).key, 'home');
  const t = (k, v) => (v ? `${k}:${v.n}` : k);
  assert.equal(sleepLabel(t, 'hotel4'), 'sleep.hotelStars:4');
  assert.equal(sleepLabel(t, 'castle'), 'sleep.home');
});

test('the setters write the same two fields the studio writes', () => {
  let c = { stay_tier: 'home', lifestyle: { cadence: 'week' }, group_size: 3 };
  const set = makeSettingsSetters({ setChoices: (fn) => { c = fn(c); }, getChoices: () => c });
  set.setStay('dorm');
  assert.deepEqual([c.stay_tier, c.group_size], ['dorm', 3]);
  const before = c;
  set.setStay('dorm');
  assert.equal(c, before, 'the same bed is no change, so no price runs again');
  set.setLifestyle(PROFILES.Foodie);
  assert.deepEqual(c.lifestyle, { ...PROFILES.Foodie });
  assert.notEqual(c.lifestyle, PROFILES.Foodie, 'the preset table itself is never handed out');
});

test('no price, no trip and no style wizard in any choice', () => {
  for (const [f, s] of files) {
    assert.doesNotMatch(s, /formatMoney|useDayView|dayEur|openStyleSpend|openStudio|travelStyles/, f);
  }
});

test('every interest on offer is a node of the taxonomy, named in the app locale', () => {
  const s = files.find(([f]) => f === 'InterestsChoice.jsx')[1];
  const nodes = [...s.match(/const STARTERS = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.equal(nodes.length, 8);
  for (const n of nodes) assert.ok(nodeFacet(n), n);
  // The app's locale is "nl-NL"; the taxonomy's keys are "nl".
  assert.equal(nodeLabel('set.beach', 'nl-NL'), 'Strand');
  assert.equal(nodeLabel('set.beach', 'en-GB'), 'Beach');
});

test('each choice has its one name and its question in six languages', () => {
  for (const lang of ['nl', 'en', 'de', 'fr', 'es', 'it']) {
    const text = readFileSync(new URL(`../src/i18n/${lang}.js`, import.meta.url), 'utf8');
    for (const id of ['home', 'party', 'sleep', 'eat', 'interests', 'passport']) {
      assert.ok(text.includes(`"choice.${id}"`) && text.includes(`"choice.${id}Ask"`), `${lang} ${id}`);
    }
  }
});

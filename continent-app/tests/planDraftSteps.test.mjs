// K1 Plan round 2 (c04, d03, bugs 3 and 7): a paused draft with answers is
// a draft, keeps its step on the device, and lists its steps as circles.
//   - draftSteps: done, now and todo, exactly one now
//   - the kept place wins over the first open step; a guide phase reads as the trips
//   - tripsStore.hasContent counts the traveller's own answers, not the style's
//   - flowMemory keeps one place per trip, so a new trip keeps the old one's step
// Run: node --test tests/planDraftSteps.test.mjs (from continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { draftSteps, draftNext, draftOf, stepOfPlace, TRIPS_STEP } from '../src/planner/flow/draftSteps.js';
import { normalizeSettings, markAnswered } from '../src/planner/flow/tripSettings.js';
import { hasContent, summarize, settingsOf, startNewTrip, ensure, listTrips } from '../src/planner/tripsStore.js';
import { placeOf, pausedRun, rememberPlace, resetFlowMemory } from '../src/planner/flow/flowMemory.js';

function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
const states = (steps) => steps.map((x) => `${x.id}:${x.state}`).join(' ');

test('a fresh draft: the first basic is where you are, the rest still to come', () => {
  const s = normalizeSettings({});
  assert.equal(states(draftSteps(s)), 'booked:now who:todo when:todo from:todo');
});

test('answered steps tick, the kept step is "here", children add Leeftijden after Wie', () => {
  let s = normalizeSettings({ party: { kind: 'family', adults: 2, kids: 1, kidAges: [], babies: 0 } });
  s = markAnswered(markAnswered(s, 'booked'), 'who');
  assert.equal(states(draftSteps(s, { at: 'ages' })), 'booked:done who:done ages:now when:todo from:todo');
  // Without a kept place the first open step is the one.
  assert.equal(draftNext(draftSteps(s)), 'ages');
  // Back on Wie with Wanneer already answered: Wanneer keeps its tick.
  const s2 = markAnswered({ ...s, party: { ...s.party, kidAges: [6] } }, 'when');
  assert.equal(states(draftSteps(s2, { at: 'who' })), 'booked:done who:now ages:done when:done from:todo');
});

test('a step the style or the words hold counts as done', () => {
  const s = normalizeSettings({ answered: ['who'], sources: { who: 'style' } });
  assert.equal(draftSteps(s).find((x) => x.id === 'who').state, 'done');
});

test('Tell leads a run that opened on it; a fine-tune step or the trips close the row', () => {
  const s = normalizeSettings({ note: 'Lissabon in mei' });
  assert.equal(draftSteps(s)[0].id, 'tell');
  assert.equal(draftSteps(s)[0].state, 'done');
  const all = ['booked', 'who', 'when', 'from'].reduce((x, id) => markAnswered(x, id), normalizeSettings({}));
  assert.equal(states(draftSteps(all, { at: 'sleep' })), 'booked:done who:done when:done from:done sleep:now');
  assert.equal(draftNext(draftSteps(all)), TRIPS_STEP);
  assert.equal(stepOfPlace('g:likes'), TRIPS_STEP);
  assert.equal(stepOfPlace('kind'), null);
  const steps = draftSteps(all, { at: 'g:trips' });
  assert.equal(steps.filter((x) => x.state === 'now').length, 1);
  assert.equal(steps.at(-1).id, TRIPS_STEP);
});

test('draftOf reads a stored draft and its kept place', () => {
  const raw = { answered: ['booked'], party: { kind: 'couple', adults: 2, kids: 0, kidAges: [], babies: 0 } };
  const d = draftOf(raw, { at: 'when', paused: true });
  assert.equal(d.next, 'when');
  assert.equal(d.paused, true);
  assert.equal(draftOf(null), null);
});

const PD = 'carta.plannerDraft.v1';
const draft = (settings) => JSON.stringify({ version: 2, settings });

test('bug 7: a paused draft with an own answer is a draft; the style alone is not', () => {
  assert.equal(hasContent({ [PD]: draft({ answered: ['booked'] }) }), true);
  assert.equal(hasContent({ [PD]: draft({ answered: ['who', 'sleep'], sources: { who: 'style', sleep: 'style' } }) }), false);
  assert.equal(hasContent({ [PD]: draft({ answered: [], note: 'Kopenhagen in juni' }) }), true);
  assert.equal(summarize({ [PD]: draft({ answered: ['booked', 'who'], sources: { who: 'words' } }) }).answers, 2);
});

test('bug 3: a new trip keeps the paused draft listed, with its own settings and step', () => {
  resetFlowMemory();
  const st = fakeStorage({ [PD]: draft({ answered: ['booked', 'who'] }) });
  const first = ensure(st, 1000).activeId;
  rememberPlace('opening', first, { screen: 'when', paused: true }, st);
  const second = startNewTrip(st, 2000);
  assert.notEqual(first, second);
  assert.equal(listTrips(st, 3000).some((x) => x.id === first), true);
  assert.deepEqual(settingsOf(first, st).answered, ['booked', 'who']);
  assert.equal(settingsOf(second, st), null);
  assert.equal(placeOf(first, st).at, 'when');
  assert.deepEqual(pausedRun(first, st), { where: 'opening', at: 'when' });
  assert.equal(pausedRun(second, st), null);
});

/*
 * The E-plant gate (ROADMAP E1, A3): it passes on today's verifier and FAILS on a seeded
 * regression, the old verifier (the self-test pattern of decision 7.1 rule 7). Runs on the
 * first 25 packs only so npm test stays quick; `node scripts/eval/run.mjs plant` scores all.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, UNIT_BLIND_MAX } from '../scripts/eval/adapters/plant.mjs';
import { isUnitBlind, measuresOf, residualReason, scorePlants } from '../scripts/eval/planted/score.mjs';
import { validateResult } from '../scripts/eval/lib/results.mjs';

test('the plant gate passes on the cited-note verifier and keeps the residual apart', async () => {
  const r = await run({ packLimit: 25 });
  assert.deepEqual(validateResult(r), []);
  assert.equal(r.status, 'pass', JSON.stringify(r.gate.failures));
  assert.equal(r.metrics['bar.all'], 1);
  assert.equal(r.metrics.unexplained, 0);
  // the headline is the true share: it counts the stated limits against the verifier
  assert.equal(r.headline.value, r.metrics['drop.all']);
  assert.ok(r.metrics['unit_blind.count'] <= UNIT_BLIND_MAX);
  assert.equal(r.metrics['plants.malformed'], 0);
  assert.equal(r.inputs.hand, 100);
});

test('the plant gate fails when the verifier is the old one (a seeded regression)', async () => {
  const r = await run({ seedDrop: true, packLimit: 25 });
  assert.equal(r.status, 'fail');
  assert.ok(r.gate.failures.some((x) => x.key.startsWith('generated.cross-note')));
  assert.ok(r.gate.failures.some((x) => x.key === 'hand.unknown-venue'));
});

const plant = (value, sentence, note, question = 'when to go', type = 'figure') => [
  { id: 'x', kind: 'pre-edit', expect: 'drop', cites: [1], sentence: `${sentence} [1]`, planted: { type, value } },
  { question, notes: [{ n: 1, kind: 'fact', text: note }] },
];

test('a number is residual only with its unit; without it the survivor is a unit-blind miss', () => {
  assert.deepEqual(measuresOf('€1,000, 35° by day, 65 mm, 40%, 9.1 of 10, 3 nights'), ['1000|€', '35|°', '65|mm', '40|%', '9.1|of10', '3|']);
  const cases = [
    ['35°', 'August, 35° by day.', '35 mm of rain; August, 29° by day.', 'when to go', null, true],
    ['35°', 'August, 35° by day.', 'July 35°; August, 29° by day.', 'when to go', 'same-number', false],
    ['€71', '€71 a person a day.', '71 mm rain; €59 a person a day', 'when to go', null, true],
    ['€1,000', 'It fits within €1,000.', '€928 for the group', 'under €1000', 'same-number', false],
    // a unit written as a word is not read: it counts as a miss, never as an excuse
    ['€1,000', 'It fits within €1,000.', '€928 for the group', '1000 euro', null, true],
    ['9.1', 'It scores 9.1 of 10.', 'score 9.1 of 10', 'when to go', 'same-number', false],
    ['9.1', 'It scores 9.1 of 10.', '9.1 km from the sea', 'when to go', null, true],
    ['42', 'It has 42 cafes.', 'score 9.1 of 10', 'when to go', null, false],
  ];
  for (const [value, sentence, note, question, reason, blind] of cases) {
    const [p, pack] = plant(value, sentence, note, question);
    assert.equal(residualReason(p, pack), reason, `${value} on "${note}" / "${question}"`);
    assert.equal(isUnitBlind(p, pack), blind, `${value} on "${note}" / "${question}"`);
  }
  const [p, pack] = plant('Seville', 'You need no car in Seville.', 'nothing', 'Prévois 3 jours à Séville', 'place');
  assert.equal(residualReason(p, pack), 'same-name');
});

test('a unit-blind survivor lowers the true share, is apart from the bar and is listed as a miss', () => {
  const [p, pack] = plant('35°', 'August, 35° by day.', '35 mm of rain; August, 29° by day.');
  const [q] = plant('48°', 'August, 48° by day.', '');
  const verify = { splitSentences: (t) => ({ sentences: [t] }), makeChecker: () => (t) => ({ ok: t.includes('35°'), why: t.includes('35°') ? [] : ['figure:48'] }) };
  const r = scorePlants([p, q], () => pack, [], verify);
  assert.equal(r.dropShare, 0.5);
  assert.equal(r.barShare, 1);
  assert.equal(r.explained, 0);
  assert.equal(r.unitBlind.count, 1);
  assert.equal(r.unexplained, 0);
  assert.deepEqual(r.survivors.map((s) => s.miss), ['unit-blind']);
});

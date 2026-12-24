// The claim verdict merge (golden-labels wave 2): a verdict counts only with a source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeCorrect } from '../scripts/eval/golden/ask/claims-correct.mjs';
import { draftFaithful } from '../scripts/eval/golden/ask/claims-lib.mjs';

const row = (id, extra = {}) => ({ id, label: 'draft', expect: { correct: null, draft_correct: null }, source_url: [], evidence: '', ...extra });

test('a sourced verdict becomes draft_correct, a sourceless or unverifiable one stays null', () => {
  const claims = { rows: [row('a'), row('b'), row('c'), row('d', { label: 'verified', expect: { correct: true } })] };
  const counts = mergeCorrect(claims, [
    { id: 'a', correct: 'wrong', source_url: 'https://en.wikipedia.org/wiki/Prague', evidence: 'Dec precipitation 22.6 mm', confidence: 'normal' },
    { id: 'b', correct: 'right', source_url: '', evidence: 'from memory', confidence: 'low' },
    { id: 'c', correct: 'unverifiable', source_url: '', evidence: '' },
    { id: 'd', correct: 'wrong', source_url: 'https://example.org', evidence: 'x' },
  ]);
  assert.equal(claims.rows[0].expect.draft_correct, false);
  assert.deepEqual(claims.rows[0].source_url, ['https://en.wikipedia.org/wiki/Prague']);
  assert.equal(claims.rows[1].expect.draft_correct, null);
  assert.equal(claims.rows[1].confidence, 'low');
  assert.equal(claims.rows[2].expect.draft_correct, null);
  assert.equal(claims.rows[3].expect.correct, true, 'an owner label is never overwritten');
  assert.deepEqual(counts, { right: 0, wrong: 1, unverifiable: 1, no_source: 1, skipped_labelled: 1, missing: 0 });
});

test('a verdict with a URL but unread evidence (memory or a search snippet) does not count', () => {
  const claims = { rows: [row('m'), row('s')] };
  const counts = mergeCorrect(claims, [
    { id: 'm', correct: 'right', source_url: 'https://en.wikivoyage.org/wiki/Lisbon', evidence: 'Not fetched; from general knowledge', confidence: 'low' },
    { id: 's', correct: 'wrong', source_url: 'https://www.budgetyourtrip.com/portugal/lisbon', evidence: 'search snippet: 85 EUR a day', confidence: 'low' },
  ]);
  for (const r of claims.rows) {
    assert.equal(r.expect.draft_correct, null);
    assert.deepEqual(r.source_url, [], 'an unread URL is not copied onto the row');
  }
  assert.equal(counts.no_source, 2);
});

test('a verdict stays with the sentence it was given for, not with its number', () => {
  const claims = { rows: [row('a', { input: { claim: 'Vienna: €124 a day' } }), row('b', { input: { claim: 'Athens, Greece.' } })] };
  const src = { correct: 'right', source_url: 'https://en.wikipedia.org/wiki/Athens', evidence: 'read', confidence: 'normal' };
  const counts = mergeCorrect(claims, [{ id: 'a', claim: 'Budapest: €92 a day', ...src }, { id: 'b', claim: 'Athens, Greece.', ...src }]);
  assert.equal(claims.rows[0].expect.draft_correct, null);
  assert.equal(claims.rows[1].expect.draft_correct, true);
  assert.equal(counts.missing, 1);
});

test('citation marks are not figures: a copied note with [1] is faithful, a wrong figure with [1] is not', () => {
  const notes = ['A day in Lisbon costs about 98 euro.'];
  assert.equal(draftFaithful('A day in Lisbon costs about 98 euro [1].', notes, 'text').value, true);
  assert.equal(draftFaithful('A day in Lisbon costs about 120 euro [1].', notes, 'text').value, false);
});

// The claim verdict merge (golden-labels wave 2): a verdict counts only with a source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeCorrect } from '../scripts/eval/golden/ask/claims-correct.mjs';
import { draftFaithful } from '../scripts/eval/golden/ask/claims-lib.mjs';
import { applyClaims, claimsSheet, main as claimsMain, ownerShares, shareOf } from '../scripts/eval/golden/ask/claims.mjs';
import { parseCsv, toCsv } from '../scripts/eval/golden/lib/sheet.mjs';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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

test('a live sheet is read back into the file it was made from, and the shares come with their interval', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'claims-'));
  const log = console.log;
  try {
    const rows = Array.from({ length: 40 }, (_, i) => row(`r${i}`, { input: { case_id: 'c', question: 'q', answer_text: 't', claim: `claim ${i}` }, expect: { draft_faithful: true, draft_correct: null }, label: 'draft', source_url: [], evidence: '' }));
    const file = join(dir, 'claims-live-2.json');
    writeFileSync(file, JSON.stringify({ rows }));
    const { csv, key } = claimsSheet(rows, [{ case_id: 'c', notes: ['n'] }], '2026-12-24', file);
    const t = parseCsv(csv);
    const at = (n) => t[0].indexOf(n);
    t.slice(2).forEach((r, i) => { r[at('faithful')] = i ? 'yes' : 'no'; r[at('correct')] = i % 2 ? 'right' : 'irrelevant'; });
    writeFileSync(join(dir, 's.csv'), toCsv(t));
    writeFileSync(join(dir, 's.key.json'), JSON.stringify(key));
    const said = [];
    console.log = (x) => said.push(x);
    await claimsMain(['--apply', join(dir, 's.csv')]);
    const back = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(back.rows.filter((r) => r.label === 'verified').length, 40);
    assert.match(said[0], /faithful to the notes: 39 of 40, 97\.50% \(95%: 87\.\d+ to 99\.\d+%\)/);
    assert.match(said[0], /right in the world: 20 of 20/);
  } finally { console.log = log; rmSync(dir, { recursive: true, force: true }); }
  assert.ok(shareOf(1997, 2000).low < 0.9985 && shareOf(2000, 2000).low < 0.9985, 'even 2,000 clean claims only just reach 0.998');
  assert.equal(ownerShares({ rows: [] })[0], 'faithful to the notes: nothing labelled yet');
  assert.equal(applyClaims({ rows: [] }, 'code,faithful,correct\nC1,yes,right', { codes: {} }).skipped, 1);
});

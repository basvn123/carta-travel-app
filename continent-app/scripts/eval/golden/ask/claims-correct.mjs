#!/usr/bin/env node
/*
 * Merge drafted "correct in the world" verdicts into evals/golden/ask/claims.json
 * (golden-labels program, wave 2, item a2).
 *
 *   node scripts/eval/golden/ask/claims-correct.mjs [--from evals/golden/ask/source/claims-correct.json]
 *
 * The verdicts were drafted in a Claude Code session from outside pages (climate
 * normals, daily-budget pages, Wikipedia), never from the app. A verdict counts as a
 * draft label only when it names a source: without one, draft_correct stays null, since
 * a verdict from memory or a search snippet is not evidence (UNREAD). `unverifiable` (the app's own score or framing)
 * also stays null and is kept in notes. Rows the owner already labelled are left alone.
 */
import { join } from 'node:path';
import { goldenDir, readJson, writeJson } from '../lib/rows.mjs';

const argv = process.argv.slice(2);
const i = argv.indexOf('--from');
const dir = join(goldenDir(), 'ask');
const from = i >= 0 ? argv[i + 1] : join(dir, 'source', 'claims-correct.json');

export const UNREAD = /not fetched|general knowledge|from knowledge|from memory|snippet|search summary|search result|page blocked|not opened/i;

export function mergeCorrect(claims, drafts) {
  const byId = new Map(drafts.map((d) => [d.id, d]));
  const counts = { right: 0, wrong: 0, unverifiable: 0, no_source: 0, skipped_labelled: 0, missing: 0 };
  for (const row of claims.rows) {
    const d = byId.get(row.id);
    // An id is a place in an answer: when the answer changed, the verdict was about another sentence.
    if (!d || (d.claim != null && row.input?.claim != null && d.claim !== row.input.claim)) { counts.missing += 1; continue; }
    if (row.label !== 'draft' || row.expect.correct != null) { counts.skipped_labelled += 1; continue; }
    // A verdict whose evidence was never read on the page (memory, a search snippet) is not evidence.
    const unread = UNREAD.test(`${d.evidence || ''} ${d.tolerance_note || ''}`);
    const hasSource = !unread && typeof d.source_url === 'string' && /^https?:\/\//.test(d.source_url);
    const note = `correct draft: ${d.correct}${d.tolerance_note ? ` (${d.tolerance_note})` : ''}`;
    if (d.correct === 'unverifiable') {
      counts.unverifiable += 1;
      row.expect.draft_correct = null;
      row.notes = [row.notes, note].filter(Boolean).join('; ');
      continue;
    }
    if (!hasSource) {
      counts.no_source += 1;
      row.expect.draft_correct = null;
      row.confidence = 'low';
      row.notes = [row.notes, `${note}, no source read, not counted`].filter(Boolean).join('; ');
      continue;
    }
    counts[d.correct] += 1;
    row.expect.draft_correct = d.correct === 'right';
    row.source_url = [d.source_url];
    row.evidence = String(d.evidence || '');
    row.confidence = d.confidence === 'normal' ? 'normal' : 'low';
    row.notes = [row.notes, note].filter(Boolean).join('; ');
  }
  return counts;
}

if (process.argv[1] && process.argv[1].endsWith('claims-correct.mjs')) {
  const path = join(dir, 'claims.json');
  const claims = readJson(path);
  const counts = mergeCorrect(claims, readJson(from));
  writeJson(path, claims);
  console.log(JSON.stringify(counts));
}

/*
 * The 40 hand-written booking documents (ids hw01 to hw40): free text written one by one, not from
 * a template, each with a `why` that names the trap it holds. The text and gold live in
 * evals/golden/booking/source/handwritten.json so the generator re-runs from a clean checkout; this
 * file loads them and turns each into a golden row source. Drafted 2026-12-06, reviewed against the
 * shipped prompt rules in wave 5 (see the Findings of evals/golden/booking/README.md).
 */
import { join } from 'node:path';
import { goldenDir, readJson } from '../lib/rows.mjs';

/** The hand-written documents as the generator's document shape: { id, about, why, relevance, slice, lang, format, context, text, gold }. */
export function handwritten(dir = goldenDir()) {
  const docs = readJson(join(dir, 'booking', 'source', 'handwritten.json'));
  return docs.map((d) => ({
    id: d.id,
    about: d.about,
    why: d.why,
    relevance: d.relevance,
    lang: d.lang,
    format: d.slice.format,
    context: d.context,
    text: d.text,
    gold: d.gold,
    // An empty currency slice is a document with no price: "none".
    slice: { kind: d.slice.kind, language: d.lang, format: d.slice.format, currency: d.slice.currency || 'none' },
  }));
}

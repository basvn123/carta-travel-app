/**
 * saidMarks.js (K1 Plan round 2, comp v4 final-00): where in the sentence
 * Viantra understood something, so Tell can draw a terracotta underline under
 * those words. Reads parseTrip's fields (each { said } is the words it read,
 * phrases joined by ", "). Pure, so node tests hold it (tests/planR2Flow.test.mjs).
 *
 *   saidRanges(text, fields) -> [[start, end]] in the text, sorted; the words
 *                               of one phrase join into one underline
 *   saidPieces(text, ranges) -> [{ text, said }] to draw
 */
const WORD = /[\p{L}\p{N}]/u;

export function saidRanges(text, fields) {
  const src = String(text || '');
  const low = src.toLocaleLowerCase();
  const words = [];
  let phraseId = 0;
  for (const f of Object.values(fields || {})) {
    for (const phrase of String(f?.said || '').split(', ')) {
      phraseId += 1;
      for (const w of phrase.split(' ')) if (w.trim()) words.push([w.trim().toLocaleLowerCase(), phraseId]);
    }
  }
  const out = [];
  for (const [w, ph] of words) {
    let from = 0;
    for (;;) {
      const i = low.indexOf(w, from);
      if (i < 0) break;
      const j = i + w.length;
      const edge = (i === 0 || !WORD.test(src[i - 1])) && (j >= src.length || !WORD.test(src[j]));
      if (edge && !out.some(([a, b]) => i < b && j > a)) { out.push([i, j, ph]); break; }
      from = i + 1;
    }
  }
  out.sort((a, b) => a[0] - b[0]);
  const joined = [];
  for (const r of out) {
    const last = joined[joined.length - 1];
    if (last && last[2] === r[2] && /^ +$/.test(src.slice(last[1], r[0]))) last[1] = r[1];
    else joined.push([...r]);
  }
  return joined.map(([a, b]) => [a, b]);
}

export function saidPieces(text, ranges) {
  const src = String(text || '');
  const out = [];
  let at = 0;
  for (const [a, b] of ranges || []) {
    if (a > at) out.push({ text: src.slice(at, a), said: false });
    out.push({ text: src.slice(a, b), said: true });
    at = b;
  }
  if (at < src.length) out.push({ text: src.slice(at), said: false });
  return out;
}

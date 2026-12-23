/*
 * A receipt's lines in whole euros that add up to its printed total exactly.
 * Each line rounds on its own; what is then left over goes to the largest
 * line, where it shows least (owner, 2026-12-02: no "Rounding" line). The
 * total itself is the engine's and never changes.
 *
 *   printedLines([{ eur }], total) -> [whole euros, one a line]
 */
export function printedLines(lines, total) {
  const out = (lines || []).map((l) => Math.round(l.eur));
  const left = Math.round(total) - out.reduce((sum, v) => sum + v, 0);
  if (!left || !out.length) return out;
  out[out.reduce((top, v, i) => (v > out[top] ? i : top), 0)] += left;
  return out;
}

/*
 * The figure and the honey of the score's arch (components/ui/ScoreArch.jsx),
 * as plain functions so the tests hold them: "9,0" in Dutch, "9.0" in
 * English, "10" bare (a fourth sign would not fit the arch).
 */
export function archFigure(score, lang = 'en') {
  const n = Math.round(Number(score) * 10) / 10;
  if (!Number.isFinite(n)) return '';
  if (n >= 10) return '10';
  return n.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Three honeys: from 9, from 8, below. Judged on the figure as printed. */
export function archTone(score) {
  const n = Math.round(Number(score) * 10) / 10;
  return n >= 9 ? 'is-1' : n >= 8 ? 'is-2' : 'is-3';
}

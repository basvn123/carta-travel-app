/**
 * Where a place stands in its country, for the rating sheet:
 *   { key: 'rs.cBest' } | { key: 'rs.cTop' | 'rs.cAbove', pct } | null
 * The lowest places get no line: "above 0% of places" says nothing (l15).
 */
export function countryStanding(rating) {
  const rank = Number(rating?.country_rank);
  const n = Number(rating?.country_n);
  if (!(rank > 0 && n > 0)) return null;
  if (rank === 1) return { key: 'rs.cBest' };
  const share = rank / n;
  if (share <= 0.1) return { key: 'rs.cTop', pct: Math.max(1, Math.round(share * 100)) };
  const pct = Math.round((1 - share) * 100);
  return pct >= 1 ? { key: 'rs.cAbove', pct } : null;
}

/** A part's bar in percent: a sliver stays visible, a zero is drawn as zero. */
export const partWidth = (v) => (v > 0 ? Math.min(100, Math.max(2, v * 100)) : 0);

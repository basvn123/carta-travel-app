/** A part's bar in the rating sheet, in percent: a sliver stays visible, a zero is drawn as zero (l15). */
export const partWidth = (v) => (v > 0 ? Math.min(100, Math.max(2, v * 100)) : 0);

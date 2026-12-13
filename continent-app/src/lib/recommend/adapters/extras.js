/**
 * The extras slot (K1 round 4 follow-up): the travel style's own extras
 * (lib/price/extras.js), the souvenirs and the margin, as quoteTrip adds
 * them to the trip's parts (parts.souvenirs, parts.margin). The finder's
 * total is the sum of its slots, so without this slot a finder trip read
 * lower than the same trip once planned.
 *
 * It reads the quote only, never prices anything itself: the figures are
 * the traveller's own (quality 'measured', as a typed fare is). A trip with
 * no extras has no such parts, and the slot is skipped (slots.js), so no 0
 * line and no "Not yet" line appear.
 */
import { normalizeExtras } from '../../price/extras.js';

/** The extras' parts of one quote for the party: { souvenirs, margin } in euros. */
export const extrasOf = (quote) => ({
  souvenirs: quote?.parts?.souvenirs || 0,
  margin: quote?.parts?.margin || 0,
});

const pickKey = ({ souvenirs, margin }) => {
  if (souvenirs > 0 && margin > 0) return 'tf.slot.extrasSub';
  return souvenirs > 0 ? 'price.item.souvenirs' : 'price.item.margin';
};

export const extras = {
  price({ quote, state }) {
    const x = extrasOf(quote);
    const eurGroup = x.souvenirs + x.margin;
    if (!(eurGroup > 0)) return { skip: true };
    const facts = { souvenirs: x.souvenirs, margin: x.margin, bufferPct: normalizeExtras(state?.extras).buffer_pct };
    return {
      eurGroup,
      pick: { id: 'extras', labelKey: pickKey(x), facts, eurGroup },
      options: null,
      because: 'style:extras',
      quality: 'measured',
    };
  },
};

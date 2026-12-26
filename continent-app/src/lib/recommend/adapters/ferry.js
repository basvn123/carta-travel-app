/**
 * The ferry slot (E4, ROADMAP D10): a ferry a found trip takes and nothing prices (price/ferry.js), as a line with no
 * figure. Every reader of a trip's slots already treats such a line as a total that leaves something out: it is "so far",
 * it never counts as within a trip budget and it sorts after the whole ones. A trip without one has no such line, so
 * nothing changes with E4 at old.
 */
import { leftOutOf } from '../../price/gaps.js';

export const ferry = {
  price({ quote }) {
    if (!leftOutOf(quote?.missing, 'ferry').length) return { skip: true };
    return { eurGroup: null, pick: null, options: null, because: null, quality: 'missing' };
  },
};

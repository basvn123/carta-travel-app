/**
 * price/stayMethod.js: which way of pricing a bed a saved price was made with
 * (D10, 2026-12-25). My trips and the price drop mail compare a price from the
 * day of saving with today's. When Viantra corrects how it prices a bed, the
 * two differ though no market moved, so a saved price keeps this version and
 * is compared only with a price made the same way. A save from before the
 * version has none, so it is not compared; the next save writes it (a trip by
 * itself, a saved place once it is taken off and saved again).
 */
import { rule } from './config.js';
import { staysComplete, staysDataVersion } from '../staysData.js';

/** The way the beds are priced now, or null before every bed file is in: a
 *  figure from those seconds stands on the older block and compares with nothing.
 *  `version` is the stays version the figure was priced at. */
export const stayMethod = (version = staysDataVersion()) => (staysComplete(version) ? rule('stay.method') : null);

/** Whether a saved price ({ method }) was made the way of `method`. */
export const sameMethod = (saved, method = stayMethod()) => method != null && saved?.method === method;

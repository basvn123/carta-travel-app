/**
 * price/stayMethod.js: which way of pricing a bed a saved price was made with
 * (D10, 2026-12-25). My trips and the price drop mail compare a price from the
 * day of saving with today's. When Viantra corrects how it prices a bed, the
 * two differ though no market moved, so a saved price keeps this version and
 * is compared only with a price made the same way. A save from before the
 * version has none, so it is not compared; the next save writes it.
 */
import { rule } from './config.js';
import { staysDataVersion, staysModel } from '../staysData.js';

/** The way the beds are priced now, or null before every bed file is in: a
 *  figure from those seconds stands on the older block and compares with nothing.
 *  Two things make the way: the app's own rule (stay.method, for example the fee
 *  on a home) and the model the bed files were built with. The site and the data
 *  go live on different days, so each counts by itself.
 *  `version` is the stays version the figure was priced at. */
export function stayMethod(version = staysDataVersion()) {
  const model = staysModel(version);
  return model == null ? null : rule('stay.method') + 100 * (model - 1);
}

/** Whether a saved price ({ method }) was made the way of `method`. */
export const sameMethod = (saved, method = stayMethod()) => method != null && saved?.method === method;

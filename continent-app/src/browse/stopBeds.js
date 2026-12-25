import { bedBlock } from '../lib/stayPrice.js';

/** The beds a trip's stop is priced from: the place's own (bedBlock), the ones every other price
 *  reads. The dossier's copy is the catalogue's older block, so it stands in only for a stop that
 *  is not in the catalogue. */
export function stopBeds(dest, dossier) {
  return (dest ? bedBlock(dest)?.beds : dossier?.sleep?.beds) || null;
}

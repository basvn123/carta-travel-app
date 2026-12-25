import { bedBlock } from '../lib/stayPrice.js';
import { quoteStay, seatsOf } from '../lib/price/index.js';

/** The beds a trip's stop is priced from: the place's own (bedBlock), the ones every other price
 *  reads. The dossier's copy is the catalogue's older block, so it stands in only for a stop that
 *  is not in the catalogue. */
export function stopBeds(dest, dossier) {
  return (dest ? bedBlock(dest)?.beds : dossier?.sleep?.beds) || null;
}

/** A ready-made trip's beds and days from the engine: { beds, days, nights, noBed, seats, est }. `noBed`
 *  names the stops without a bed price; `nights` are the ones `beds` pays for. Null when a stop is not in
 *  the catalogue: only then does the trip file's own figure stand in (it was made from country-wide prices). */
export function tripStays(detail, destinations, req) {
  const stops = (detail?.stops || []).filter((s) => s.nights > 0);
  if (!stops.length || !destinations || stops.some((s) => !destinations[s.dest])) return null;
  const sum = { beds: 0, days: 0, nights: 0, est: false };
  const noBed = [];
  let noFood = false;
  for (const s of stops) {
    const q = quoteStay(destinations[s.dest], s.nights, null, req, destinations);
    if (!q?.day || q.accomMissing) noBed.push(s.city || destinations[s.dest].city);
    else { sum.beds += q.accomTotal; sum.nights += s.nights; }
    if (!q?.day || q.groundMissing) noFood = true;
    else sum.days += q.groundTotal;
    sum.est = sum.est || Boolean(q?.day?.lines.some((l) => l.status === 'included' && l.quality !== 'measured' && l.quality !== 'live'));
  }
  const r2 = (v) => Math.round(v * 100) / 100;
  return { beds: r2(sum.beds), days: noFood ? 0 : r2(sum.days), nights: sum.nights, noBed, seats: seatsOf(req), est: sum.est };
}

/**
 * The catalogue with its months from the one month score (engine E5, ROADMAP G4),
 * for the two places that hand records out: hooks/useAppData.js in the app and
 * scripts/sync-data.mjs for the rank tier. A screen then reads climate.best and
 * climate.good as it always did, and a trimmed row still carries the answer.
 *
 *   withCatalogueMonths(core)   the catalogue with every full record's lists
 *                               from the score; the same object while E5 is old
 *
 * A year is scored when a screen first reads that place's months, not at load:
 * all 3,868 at once take 70 to 130 ms on a desktop, and most screens read a few
 * dozen. The answer is kept per climate object, which a shard hands to every
 * later snapshot, so a place is scored once a visit.
 */
import { isOn } from './flags.js';
import { monthYear } from './monthScore.js';

const RECORDS = new WeakMap();
const CLIMATES = new WeakMap();

function scoredClimate(rec) {
  const c = rec.climate;
  let out = CLIMATES.get(c);
  if (!out) {
    let year;
    const read = () => {
      if (year === undefined) year = monthYear(rec);
      return year;
    };
    out = {
      ...c,
      get best() { return read()?.best ?? c.best; },
      get good() { return read()?.good; },
      get month_score() { return read()?.scores; },
    };
    CLIMATES.set(c, out);
  }
  return out;
}

/** One record. A lite one has no monthly climate; the rank tier's lists stand. */
function placeWithMonths(rec) {
  if (!Array.isArray(rec?.climate?.m)) return rec;
  let out = RECORDS.get(rec);
  if (!out) {
    out = { ...rec, climate: scoredClimate(rec) };
    RECORDS.set(rec, out);
  }
  return out;
}

export function withCatalogueMonths(core) {
  if (!core?.destinations || !isOn('E5')) return core;
  const destinations = {};
  for (const [id, rec] of Object.entries(core.destinations)) destinations[id] = placeWithMonths(rec);
  return { ...core, destinations };
}

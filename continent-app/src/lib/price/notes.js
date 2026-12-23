// The price notes (T1114, ROADMAP D10; owner decision 2, 2026-11-05): the one
// rule for when a price says "few listings measured" under its bed figure and
// "not yet measured" for a part with no figure. Every screen that prices a
// place (Explore card, destination price card, Ask card, trip page, Plan
// receipt) asks this function and draws the answer with components/
// PriceNotes.jsx; none keeps a rule of its own. The notes never move a number.
import { bedIsThin, bedIsModelled, bedFallback, unmeasuredParts } from './display.js';
import { isOn } from '../flags.js';

/**
 * @param {object|object[]|null} source one engine row (priceDay output, with
 *   `lines`) or a list of them (a trip's stops); null and rows without lines
 *   say nothing, so a card with no engine row stays quiet rather than guessing.
 * @returns {{thinBed:boolean, unmeasured:string[], modelledBed?:true, fallback?:{asked:string,tier:string}}} thinBed when any row's bed
 *   rests on few listings; unmeasured the part keys with no figure, once each.
 */
export function priceNotes(source) {
  const rows = (Array.isArray(source) ? source : [source]).filter((r) => r && Array.isArray(r.lines));
  const unmeasured = [];
  for (const r of rows) for (const k of unmeasuredParts(r)) if (!unmeasured.includes(k)) unmeasured.push(k);
  // modelledBed (REQ-data-2) and fallback are keys only with E3 on and something to say: the owner wants no such line
  // on a card (note 97), so before E3 flips they move into the price receipt.
  const e3 = isOn('E3');
  const fallback = e3 ? rows.map(bedFallback).find(Boolean) : null;
  return { thinBed: rows.some(bedIsThin), unmeasured, ...(e3 && rows.some(bedIsModelled) ? { modelledBed: true } : {}), ...(fallback ? { fallback } : {}) };
}

/** True when there is anything to say. */
export const hasPriceNotes = (n) => !!(n && (n.thinBed || n.modelledBed || n.fallback || n.unmeasured?.length));

import React from 'react';
import tent from '../../assets/clay/tent.webp';
import campfire from '../../assets/clay/campfire.webp';
import coffee from '../../assets/clay/coffee.webp';
import picnic from '../../assets/clay/picnic.webp';

/**
 * A group's cover when it has no photo (K1, all-tabs polish, owner notes 86
 * (14) and 87, comp 09): one of four clay scenes of our own, each on its own
 * ground. It replaces the drawn hills of round 4. A group keeps its cover
 * (clayOf its id) in Groepen, on its page and on its invitation.
 *
 * Decoration only (aria-hidden): never a real place.
 *
 *   variant     0 tent, 1 campfire, 2 coffee, 3 picnic
 *   className   the box it fills (position it absolute, inset 0)
 */
const COVERS = [
  { key: 'tent', src: tent },
  { key: 'fire', src: campfire },
  { key: 'pot', src: coffee },
  { key: 'bask', src: picnic },
];
const at = (variant) => COVERS[(Number(variant) || 0) % COVERS.length];

/* eslint-disable react-refresh/only-export-components -- three helpers beside their part */
/** The class that sets a cover's ground and its words' colour on the box around it. */
export const clayClass = (variant) => `fv-is-${at(variant).key}`;

/** The token of its top tone, light enough for the dark clock (the status bar strip). */
export const clayTone = (variant) => `--fv-${at(variant).key}-strip`;

/** A group's own variant, steady across visits: an FNV-1a hash of its id
 *  (it mixes short ids well, so neighbours in the grid tend to differ). */
export function clayOf(id) {
  let h = 2166136261;
  for (const ch of String(id || '')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % COVERS.length;
}
/* eslint-enable react-refresh/only-export-components */

export function ClayCover({ variant = 0, className = '' }) {
  return (
    <span className={`fv-clay ${clayClass(variant)}${className ? ` ${className}` : ''}`} aria-hidden="true">
      <img src={at(variant).src} alt="" width="640" height="640" decoding="async" />
    </span>
  );
}

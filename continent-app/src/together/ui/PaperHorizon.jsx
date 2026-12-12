import React from 'react';

/**
 * The paper horizon (K1, Friends round 4, comp v7 boards V7Leeg and
 * V7Groepen; owner note 62 b: a group without a photo gets a real designed
 * picture, "niet gewoon de bruine kleur"). A warm sky, a sun disc with its
 * halo, and three cut-paper hills, the last one walnut so a name in white
 * stands on it. Three warm variants, so groups side by side differ; a group
 * keeps its own (horizonOf its id).
 *
 * Decoration only (aria-hidden). Colours are the tokens of
 * 92-friends-r4-hub.css (.f4-hz, .is-v0 to .is-v2).
 *
 *   variant     0 peach, sun right; 1 rose, sun left; 2 wheat, sun centre
 *   className   the box it fills (position it absolute, inset 0)
 */
export function PaperHorizon({ variant = 0, className = '' }) {
  return (
    <span className={`f4-hz is-v${variant % 3}${className ? ` ${className}` : ''}`} aria-hidden="true">
      <span className="f4-hz-sun" />
      <svg className="f4-hz-hills" viewBox="0 0 390 340" preserveAspectRatio="xMidYMax slice" focusable="false">
        <path className="f4-hz-h1" d="M0 196 C 50 160, 104 184, 160 168 S 280 132, 390 170 V340 H0z" />
        <path className="f4-hz-h2" d="M0 238 C 70 206, 130 232, 206 212 S 330 196, 390 222 V340 H0z" />
        <path className="f4-hz-h3" d="M0 262 C 80 238, 170 262, 250 248 S 350 238, 390 252 V340 H0z" />
      </svg>
    </span>
  );
}

/** A group's own variant, steady across visits: an FNV-1a hash of its id
 *  (it mixes short ids well, so neighbours in the grid tend to differ). */
// eslint-disable-next-line react-refresh/only-export-components -- one helper beside its part
export function horizonOf(id) {
  let h = 2166136261;
  for (const ch of String(id || '')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % 3;
}

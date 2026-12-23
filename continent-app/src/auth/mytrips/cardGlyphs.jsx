/*
 * Line glyphs the live trip card and the Notities tab draw beside the
 * spend glyphs (K1 trip overview phase 5c): the receipt on the Kosten tile,
 * the pin on the whole-trip note. Same 2 stroke on currentColor as
 * spend/icons.jsx, so they sit in one row with Morgen, Foto's and Groep.
 */
import React from 'react';

function Glyph({ size = 20, children, className = '', fill = 'none' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {children}
    </svg>
  );
}

export const ReceiptGlyph = (p) => (
  <Glyph {...p}><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></Glyph>
);

/** Two arrows chasing each other: a setting you switch (comp phone 05). */
export const LoopGlyph = (p) => (
  <Glyph {...p}><path d="M7 4L4 7l3 3" /><path d="M4 7h12a4 4 0 0 1 4 4" /><path d="M17 20l3-3-3-3" /><path d="M20 17H8a4 4 0 0 1-4-4" /></Glyph>
);

export const PinGlyph = (p) => (
  <Glyph {...p} fill="currentColor"><path d="M14 3l7 7-3 1-4 4 1 5-2 1-4-5-5 5-1-1 5-5-5-4 1-2 5 1 4-4z" /></Glyph>
);

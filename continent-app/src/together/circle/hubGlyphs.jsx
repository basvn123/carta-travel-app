import React from 'react';

/**
 * Two line glyphs the group's page needs that the house set has no word for
 * (K1, Friends round 5, comp v13 B1, B2 and H): the group chat (two speech
 * bubbles, not Ask Viantra's single one) and Kosten's receipt. Drawn on the
 * house glyph grid: 24 px box, a 2 px round stroke in currentColor.
 */
function Glyph({ size = 20, className = '', children }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" className={`hs-icon${className ? ` ${className}` : ''}`}
      aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export function ChatGlyph(props) {
  return (
    <Glyph {...props}>
      <path d="M4 5.5h12.5v9H9l-3.5 3v-3H4z" />
      <path d="M19.5 9.5H20v9h-1.5v2.5L15.5 18.5H11" />
    </Glyph>
  );
}

export function ReceiptGlyph(props) {
  return (
    <Glyph {...props}>
      <path d="M6 3.5h12v17l-2.2-1.5-1.9 1.5-1.9-1.5-1.9 1.5-1.9-1.5L6 20.5z" />
      <path d="M9 8h6M9 11.5h6M9 15h3.5" />
    </Glyph>
  );
}

/*
 * The Kosten tab's own line icons (K1 trip overview, phase 5a, drawn as in
 * comp v4): the Overzicht's sliders, the bell, undo, the slide's arrow and
 * the Overzicht rows. Decorative: the control around each one is named.
 */
import React from 'react';

const G = ({ size = 20, width = 2.2, children }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>
);

export const SlidersGlyph = (p) => <G {...p}><path d="M4 7h10M4 12h16M4 17h7" /><circle cx="17" cy="7" r="2" /><circle cx="14" cy="17" r="2" /></G>;
export const BellGlyph = (p) => <G {...p}><path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" /></G>;
export const UndoGlyph = (p) => <G width={2.4} {...p}><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></G>;
export const SlideArrowGlyph = (p) => <G width={2.6} {...p}><path d="M5 12h14M13 6l6 6-6 6" /></G>;
export const TickGlyph = (p) => <G width={3} {...p}><path d="m5 12 5 5 9-10" /></G>;
export const UpGlyph = (p) => <G width={2.4} {...p}><path d="M12 19V5M6 11l6-6 6 6" /></G>;
export const DownArrowGlyph = (p) => <G width={2.4} {...p}><path d="M12 5v14M6 13l6 6 6-6" /></G>;
export const ReceiptGlyph = (p) => <G {...p}><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z" /><path d="M9 8h6M9 12h4" /></G>;
export const CalendarGlyph = (p) => <G {...p}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></G>;
export const ShareUpGlyph = (p) => <G {...p}><path d="M12 3v12M7 8l5-5 5 5M5 14v5h14v-5" /></G>;
export const LockSmallGlyph = (p) => <G width={2.6} {...p}><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></G>;
export const CloseGlyph = (p) => <G width={2.8} {...p}><path d="M6 6l12 12M18 6 6 18" /></G>;

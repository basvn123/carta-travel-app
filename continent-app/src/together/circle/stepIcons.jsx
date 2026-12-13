import React from 'react';

/*
 * Five glyphs the round 5 step pages need that the house set lacks (K1,
 * Friends round 5, lane T; comp v13 boards C to F), drawn on HouseIcons'
 * grid: 24 px, a 1.75 stroke, square caps, mitred joins, currentColor,
 * decorative. They live here so the six lanes building round 5 at once do
 * not all edit HouseIcons.jsx; fold them into the set when the round lands.
 *
 *   chat     two speech bubbles: the group's one chat (owner note 67 h, i)
 *   calPlus  a calendar with a plus: add your dates (note 67 j)
 *   wallet   your private limit
 *   flag     "Leidt" on the leading place
 *   heart    an outline heart for a count
 */
function glyph(name, body) {
  function G({ size = 20, className = '' }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.75" strokeLinecap="square" strokeLinejoin="miter"
        className={`hs-icon hs-icon-${name}${className ? ` ${className}` : ''}`}
        aria-hidden="true" focusable="false">
        {body}
      </svg>
    );
  }
  G.displayName = `StepIcon(${name})`;
  return G;
}

export const StepIcon = {
  chat: glyph('chat', <><path d="M3.5 4.5h13v9.5H9l-4 3.5v-3.5H3.5z" /><path d="M19.5 9h1v9.5h-1.5V21l-3.2-2.5H10.5v-2" /></>),
  calPlus: glyph('calPlus', <><path d="M3.5 5.5h17v15h-17z" /><path d="M3.5 10h17" /><path d="M8 3v4.5M16 3v4.5" /><path d="M12 12.5v5.5M9.25 15.25h5.5" /></>),
  wallet: glyph('wallet', <><path d="M3.5 7.5h16v12.5h-16z" /><path d="M3.5 7.5l11.5-4v4" /><path d="M15.5 13.75h1" strokeWidth="2.4" /></>),
  flag: glyph('flag', <><path d="M6 21V3.5" /><path d="M6 4h12l-2.5 4.25L18 12.5H6" /></>),
  heart: glyph('heart', <path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />),
};

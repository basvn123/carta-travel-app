import React from 'react';

/** Ask Viantra's own marks (K1, Explore's final round): one 24 grid, round
 *  ends, the stroke each size was drawn with in the comp. */
const D = {
  clock: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v3.5h3.5M12 8v4.5l3 1.5',
  close: 'M6 6l12 12M18 6L6 18',
  send: 'M12 19V5M6 11l6-6 6 6',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z M9 4v14M15 6v14',
  mark: 'M7 4h10v16l-5-4-5 4z',
  people: 'M9 11.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM3 19c.8-3.4 3.2-5 6-5s5.2 1.6 6 5M16 5.2a3 3 0 0 1 0 5.6M18 14c1.6.6 2.6 2.2 3 5',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  plus: 'M12 6v12M6 12h12',
  bin: 'M5 7h14M10 7V4.5h4V7M7 7l.8 12h8.4L17 7M10.3 10.5v5M13.7 10.5v5',
  filter: 'M4 7h9M17.5 7H20M4 17h2.5M11 17h9M15.2 9.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM8.7 19.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  down: 'M6 9.5l6 6 6-6',
  // A row without a photo stands on its kind's drawing.
  place: 'M7 20V9l5-5 5 5v11M4 20h16M10.5 20v-4h3v4M11 11h2',
  trail: 'M8 4v8l-1.5 3.5V18h11v-1.500c0-2-1.500-2.500-3.500-3L12.500 12V4zM6.500 20.500h11',
  beach: 'M3 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0',
  lake: 'M14.500 8.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4 13l5-4 5 4M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0',
  mountain: 'M3 19l6.500-11 3.500 5.500 2-3L21 19z',
  cycle: 'M6.500 18a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM17.500 18a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM6.500 14.500l3.500-6h5l2.500 6M10 8.500l3 6M14 6h2.500',
};

export function Mark({ d, size = 21, w = 2.1 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={D[d]} />
    </svg>
  );
}

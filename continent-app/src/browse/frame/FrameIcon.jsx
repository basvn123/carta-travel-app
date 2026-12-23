import React from 'react';

/*
 * The page frame's line icons (K1, the approved comp's own drawings): a
 * 24 px grid, round caps, a 2 px line. Decorative: the words beside them, or
 * the button's label, say it.
 */
const PATHS = {
  back: <path d="M15 5l-7 7 7 7" />,
  share: <><path d="M12 15V4M8 7.5L12 4l4 3.5" /><path d="M6 11H5v9h14v-9h-1" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  chev: <path d="M9 6l6 6-6 6" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  dl: <path d="M12 4v11M8 11.5l4 4 4-4M5 19.5h14" />,
  pin: <><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  car: <><path d="M5 16V12l2-5h10l2 5v4M3 16h18M7 19v-3M17 19v-3" /><circle cx="7.5" cy="13" r=".8" /><circle cx="16.5" cy="13" r=".8" /></>,
  bus: <><rect x="4" y="5" width="16" height="12" rx="2.5" /><path d="M4 12h16M8 20v-3M16 20v-3" /></>,
  mountain: <path d="M3 19l6.5-12 4 7 2-3L21 19z" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  sun: <><circle cx="12" cy="12" r="3.8" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  boot: <><path d="M7 4h5v8l6 2.5c1.5.7 2 1.8 2 4.5H7z" /><path d="M7 16h13" /></>,
  friends: <><circle cx="8" cy="9" r="2.6" /><circle cx="16" cy="9" r="2.6" /><path d="M3 19c.6-3 2.6-4.6 5-4.6s4.4 1.6 5 4.6M11 19c.6-3 2.6-4.6 5-4.6s4.4 1.6 5 4.6" /></>,
  length: <path d="M4 17L17 4M4 17v-4M4 17h4M17 4v4M17 4h-4" />,
  climb: <path d="M4 18l6-7 4 3 6-8M20 6v5M20 6h-5" />,
  drop: <path d="M12 4c4 5 6 7.5 6 10.5a6 6 0 0 1-12 0C6 11.5 8 9 12 4z" />,
  wave: <path d="M3 9c3 0 3 2.4 6 2.4S12 9 15 9s3 2.4 6 2.4M3 15c3 0 3 2.4 6 2.4s3-2.4 6-2.4 3 2.4 6 2.4" />,
  swim: <><circle cx="16.5" cy="7.5" r="2" /><path d="M4 13l5-4 5 4M3 17.5c3 0 3 2 6 2s3-2 6-2 3 2 6 2" /></>,
  bed: <><path d="M3 18V8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="1.8" /></>,
  house: <><path d="M4 11l8-6 8 6v8H4z" /><path d="M10 19v-5h4v5" /></>,
  bike: <><circle cx="6" cy="16" r="3.6" /><circle cx="18" cy="16" r="3.6" /><path d="M6 16l4-8h5l3 8M10 8l4 8H6M14 5h2" /></>,
};

export function FrameIcon({ name, size = 22, stroke = 2, className = '' }) {
  if (!PATHS[name]) return null;
  return (
    <svg className={className || undefined} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}

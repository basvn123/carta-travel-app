import React from 'react';

/*
 * The style sheet's line icons (K1, the approved comp's own drawings): a 24 px
 * grid, round caps. Decorative; the control around them says the word.
 */
const PATHS = {
  chev: <path d="M9 6l6 6-6 6" />,
  people: <><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.8-3.4 3.2-5 6-5s5.2 1.6 6 5" /><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14c1.6.6 2.6 2.2 3 5" /></>,
  plus: <path d="M12 6v12M6 12h12" />,
  minus: <path d="M6 12h12" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  sliders: <><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2.2" /><circle cx="10" cy="17" r="2.2" /></>,
  dots: <path d="M6 12h.01M12 12h.01M18 12h.01" />,
  edit: <path d="M5 19h3.5L19 8.5 15.5 5 5 15.5zM13.5 7l3.5 3.5" />,
  copy: <><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" /><path d="M15.5 5.5a2 2 0 0 0-2-1h-6a3 3 0 0 0-3 3v6a2 2 0 0 0 1 2" /></>,
  bin: <path d="M5 7h14M9.5 7V5h5v2M7 7l1 12h8l1-12M10.5 11v4.5M13.5 11v4.5" />,
  receipt: <path d="M6 3.8h12v16.4l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zM9.2 8.4h5.6M9.2 12.4h5.6" />,
  kid: <><circle cx="8" cy="7" r="2.8" /><circle cx="17" cy="10.5" r="2" /><path d="M3 19c.4-4 2-6 5-6s4.6 2 5 6M14 19c.2-2.6 1-4 3-4s3.5 1.4 4 4" /></>,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  cloche: <path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 10V8M10.5 8h3M6 20h12" />,
  bowl: <path d="M3.5 11h17a8.5 8.5 0 0 1-6 8.2V20h-5v-.8a8.5 8.5 0 0 1-6-8.2zM13 11l5-7M9.5 11l2-6" />,
  fries: <path d="M6 10l1.5 10h9L18 10c-3 2-9 2-12 0zM8.5 10.5V5M12 11V3.5M15.5 10.5V5" />,
  pot: <path d="M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM2.5 12.5H5M19 12.5h2.5M8 6.5c0-1.5 1.5-1.5 1.5-3M13 6.5c0-1.5 1.5-1.5 1.5-3" />,
  beer: <path d="M6 8h10v11a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 6 19zM16 10.5h2a2 2 0 0 1 2 2V15a2 2 0 0 1-2 2h-2M6 8a2.5 2.5 0 0 1 2-4 3.5 3.5 0 0 1 6 0 2.5 2.5 0 0 1 2 4M9.5 12v5M12.5 12v5" />,
  cup: <path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v2.5M12 3v2.5" />,
  note: <><circle cx="7.5" cy="17.5" r="2.5" /><circle cx="17" cy="15.5" r="2.5" /><path d="M10 17.5V6l9.5-2v11.5" /></>,
  beach: <path d="M3 9c3 0 3 2.4 6 2.4S12 9 15 9s3 2.4 6 2.4M3 15c3 0 3 2.4 6 2.4s3-2.4 6-2.4 3 2.4 6 2.4" />,
  hiking: <path d="M7 4h5v8l6 2.5c1.5.7 2 1.8 2 4.5H7zM7 16h13" />,
  lakes: <><circle cx="16.5" cy="7.5" r="2" /><path d="M4 13l5-4 5 4M3 17.5c3 0 3 2 6 2s3-2 6-2 3 2 6 2" /></>,
  culture: <path d="M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16" />,
  city: <path d="M6 20V9l6-5 6 5v11M10 20v-5h4v5M9 11h6" />,
  food: <path d="M7 4v7a2 2 0 0 0 2 2v7M5 4v5M9 4v5M17 20V4c-2.5 1-3.5 4-3.5 8H17" />,
  nightlife: <><circle cx="7.5" cy="17.5" r="2.5" /><circle cx="17" cy="15.5" r="2.5" /><path d="M10 17.5V6l9.5-2v11.5" /></>,
  hidden: <path d="M7 5h10l4 5-9 10L3 10zM3 10h18M9.5 10L12 20l2.5-10L12 5z" />,
  cycling: <><circle cx="6" cy="16" r="3.6" /><circle cx="18" cy="16" r="3.6" /><path d="M6 16l4-8h5l3 8M10 8l4 8H6M14 5h2" /></>,
  ski: <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5" />,
  wellness: <path d="M5 19c0-9 5-14 15-14 0 10-5 15-13 14M5 19c2-5 5-8 9-10" />,
  islands: <path d="M4 18c4-3 12-3 16 0M12 16c0-4 .5-6 2-8M14 8c-2-2-4-1.5-5 0M14 8c0-2.5 2-3.5 4-2.5M14 8c2 0 3 1 3 3" />,
  crowds: <><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.8-3.4 3.2-5 6-5s5.2 1.6 6 5" /><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14c1.6.6 2.6 2.2 3 5" /></>,
  transfers: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  heat: <path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zM12 9v7" />,
};

export function Ico({ k, size = 20, w = 2, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w}
      strokeLinecap="round" strokeLinejoin="round" className={className || undefined} aria-hidden="true" focusable="false">
      {PATHS[k]}
    </svg>
  );
}

const roof = (x, w, h, r = 7) => `M${x} 58V${58 - h}l${w / 2}-${r} ${w / 2} ${r}V58z`;
const block = (x, w, h) => `M${x} 58V${58 - h}h${w}V58z`;
const SKYLINES = {
  city: [[block(2, 14, 26), block(30, 15, 42), block(70, 13, 38), block(88, 12, 22)],
    [block(12, 16, 34), 'M41 58V20h4V8h3v12h4v38z', block(54, 14, 28), 'M66 58V36a11 11 0 0 1 22 0v22z']],
  town: [[roof(4, 17, 24), roof(38, 16, 34), roof(80, 16, 22)],
    [roof(16, 17, 19), roof(30, 14, 26), 'M50 58V22h3v-5l5-8 5 8v5h3v36z', roof(66, 17, 26)]],
  village: [[roof(8, 20, 13), roof(72, 20, 15)], [roof(27, 19, 17), 'M50 58V28l5-15 5 15v30z', roof(58, 17, 19)]],
  mix: [[roof(4, 20, 14), block(74, 13, 38)],
    [roof(20, 18, 18), 'M42 58V24h3v-5l5-8 5 8v5h3v34z', block(62, 15, 28), roof(80, 17, 15)]],
};

/** A city, a town, a village or a mix, drawn on one line of ground. */
export function Skyline({ k }) {
  const [back, front] = SKYLINES[k];
  return (
    <svg viewBox="0 0 100 58" preserveAspectRatio="xMidYMax meet" fill="currentColor" aria-hidden="true" focusable="false">
      <path opacity=".5" d={back.join('')} />
      {front.map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

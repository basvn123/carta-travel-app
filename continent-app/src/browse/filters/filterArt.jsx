/*
 * The pictures of the filter pane (K1, the approved comp): the line icons of
 * the fact tiles and the drawn tiles, where one line of ground says the word.
 * Decoration only: the control around a picture names it.
 */
import React from 'react';

const ICONS = {
  quiet: <><path d="M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5.5 19.5c.6-3.3 3.1-5 6.5-5s5.9 1.7 6.5 5"/></>,
  gem: <><path d="M7 5h10l4 5-9 10L3 10zM3 10h18M9.5 10L12 20l2.5-10L12 5z"/></>,
  un: <><path d="M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16"/></>,
  old: <><path d="M5 20V9l3-3 3 3v11M11 20v-8h8v8M8 20v-4M14.5 15.5h1M4 20h16"/></>,
  loop: <><path d="M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4"/></>,
  hut: <><path d="M3 12l9-7 9 7M6 10v9h12v-9M10.5 19v-5h3v5"/></>,
  fall: <><path d="M5 4h14M8 4v11M12 4v9M16 4v11M4 19c2-2 4-2 5.3 0 1.4 2 4 2 5.4 0 1.3-2 3.3-2 5.3 0"/></>,
  view: <><path d="M3 12c2.5-4.3 5.5-6.5 9-6.5s6.5 2.2 9 6.5c-2.5 4.3-5.5 6.5-9 6.5S5.5 16.3 3 12z"/><circle cx="12" cy="12" r="2.8"/></>,
  set: <><path d="M3 17h18M6 13a6 6 0 0 1 12 0M12 3v2.5M4.5 6.5l1.7 1.7M19.5 6.5l-1.7 1.7M8 20.5h8"/></>,
  guard: <><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M6 6l3.5 3.5M18 6l-3.5 3.5M6 18l3.5-3.5M18 18l-3.5-3.5"/></>,
  park: <><rect x="4.5" y="4.5" width="15" height="15" rx="4"/><path d="M10 16V8h3a2.5 2.5 0 0 1 0 5h-3"/></>,
  food: <><path d="M7 4v7a2 2 0 0 0 2 2v7M5 4v5M9 4v5M17 20V4c-2.5 1-3.5 4-3.5 8H17"/></>,
  kayak: <><path d="M3 13c5 3.5 13 3.5 18 0-2 5-16 5-18 0zM8 4l8 7M16 4L8 11"/></>,
  pine: <><path d="M12 3l5 7h-3l4 6H6l4-6H7zM12 16v5"/></>,
  fam: <><circle cx="8" cy="7" r="2.8"/><circle cx="17" cy="10.5" r="2"/><path d="M3 19c.4-4 2-6 5-6s4.6 2 5 6M14 19c.2-2.6 1-4 3-4s3.5 1.4 3.7 4"/></>,
  coast: <><path d="M3 8c4 0 4 4 8 4s3-5 10-5M3 16c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/></>,
  flat: <><path d="M3 15h18M6 11l-3 4 3 4M18 11l3 4-3 4"/></>,
  top: <><path d="M3 19l7-11 4 6 2-3 5 8zM10 8V3l4 1.5L10 6"/></>,
  euro: <><circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.5l2.5 2.5 4.5-6"/></>,
  train: <><rect x="6" y="3" width="12" height="14" rx="3"/><path d="M6 11h12M9 21l1.5-4M15 21l-1.5-4M9.5 14h.1M14.5 14h.1"/></>,
  boot: <><path d="M7 4h5v8l6 2.5c1.5.7 2 1.8 2 4.5H7z"/><path d="M7 16h13"/></>,
  mark: <><path d="M7 4h10v16l-5-4-5 4z"/></>,
  wave: <><path d="M3 9c3 0 3 2.4 6 2.4S12 9 15 9s3 2.4 6 2.4M3 15c3 0 3 2.4 6 2.4s3-2.4 6-2.4 3 2.4 6 2.4"/></>,
  swim: <><circle cx="16.5" cy="7.5" r="2"/><path d="M4 13l5-4 5 4M3 17.5c3 0 3 2 6 2s3-2 6-2 3 2 6 2"/></>,
  peak: <><path d="M3 19l6.5-12 4 7 2-3L21 19z"/></>,
  drop: <><path d="M12 4c4 5 6 7.5 6 10.5a6 6 0 0 1-12 0C6 11.5 8 9 12 4z"/></>,
  close: <><path d="M6 6l12 12M18 6L6 18"/></>,
  down: <><path d="M6 9l6 6 6-6"/></>,
};

export function FilterIcon({ name, size = 22, stroke = 2 }) {
  if (!ICONS[name]) return null;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

const DRAWN = {
  village: <><g opacity=".5"><path d="M8 58V45l10-7 10 7V58z"/><path d="M72 58V43l10-7 10 7V58z"/></g><path d="M27 58V41l9.5-7 9.5 7V58z"/><path d="M50 58V28l5-15 5 15v30z"/><path d="M58 58V39l8.5-7 8.5 7V58z"/></>,
  town: <><g opacity=".5"><path d="M4 58V34l8.5-7 8.5 7V58z"/><path d="M38 58V24l8-7 8 7V58z"/><path d="M80 58V36l8-7 8 7V58z"/></g><path d="M16 58V39l8.5-7 8.5 7V58z"/><path d="M30 58V32l7-7 7 7V58z"/><path d="M50 58V22h3v-5l5-8 5 8v5h3v36z"/><path d="M66 58V32l8.5-7 8.5 7V58z"/></>,
  city: <><g opacity=".5"><path d="M2 58V32h14V58z"/><path d="M30 58V16h15V58z"/><path d="M70 58V20h13V58z"/><path d="M88 58V36h12V58z"/></g><path d="M12 58V24h16V58z"/><path d="M41 58V20h4V8h3v12h4v38z"/><path d="M54 58V30h14V58z"/><path d="M66 58V36a11 11 0 0 1 22 0v22z"/></>,
  easy: <><path opacity=".5" d="M0 58V44c20-8 40 2 60-3s28-4 40 0v17z"/><path d="M0 58v-8c24-5 46 4 100-2v10z"/></>,
  moderate: <><path opacity=".5" d="M0 58V38c16-14 30-10 46 0s34-2 54-6v26z"/><path d="M0 58v-8c18-10 32-12 50-4s30 2 50-2v14z"/></>,
  hard: <><path opacity=".5" d="M0 58V42l24-24 20 18 26-22 30 28v16z"/><path d="M0 58V50l34-24 22 18 14-8 30 16v6z"/></>,
  very_hard: <><path opacity=".5" d="M0 58V40L22 14l16 16 30-24 32 36v16z"/><path d="M0 58V50l22-14 26-28 16 22 10-8 26 28v8z"/></>,
  sand: <><path opacity=".5" d="M0 58V34c26-14 44 4 66-4 14-5 24-4 34 0v28z"/><path d="M0 58V48c30-14 50 2 100-8v18z"/></>,
  pebble: <><g opacity=".5"><ellipse cx="22" cy="40" rx="14" ry="8"/><ellipse cx="54" cy="36" rx="15" ry="9"/><ellipse cx="84" cy="41" rx="12" ry="7"/></g><ellipse cx="8" cy="54" rx="15" ry="8"/><ellipse cx="38" cy="52" rx="13" ry="8"/><ellipse cx="68" cy="53" rx="15" ry="9"/><ellipse cx="96" cy="54" rx="12" ry="8"/></>,
  walk: <><path opacity=".5" d="M0 58V40c20-14 34-18 52-22s30 10 48 18v22z"/><path d="M0 58V52c26-2 36-20 60-22 16 0 24 14 40 18v10z"/></>,
  up: <><path opacity=".5" d="M0 58V46L44 16l20 20 36 14v8z"/><path d="M0 58V54l60-32 40 28v8z"/><path d="M6 34L94 4" stroke="currentColor" strokeWidth="2.5"/><path d="M36 24l1 5h-7a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h16a3 3 0 0 0 3-3v-8a3 3 0 0 0-3-3h-7l-1-5z"/></>,
  climb: <><path opacity=".5" d="M0 58V44l26-20 20 16 54 10v8z"/><path d="M20 58l22-26 8-26 10 14 8 20 20 18z"/></>,
  touring: <><path d="M0 52h100v6H0z"/><g fill="none" stroke="currentColor" strokeWidth="4"><circle cx="50" cy="33" r="17"/><path d="M50 17v32M34 33h32" strokeWidth="2" opacity=".5"/></g></>,
  gravel: <><path d="M0 54h100v4H0z"/><g><circle cx="10" cy="52" r="3"/><circle cx="24" cy="53" r="2"/><circle cx="76" cy="52" r="3"/><circle cx="90" cy="53" r="2.5"/><circle cx="83" cy="49" r="1.8"/><circle cx="16" cy="48" r="1.8"/></g><g fill="none" stroke="currentColor" strokeWidth="6"><circle cx="50" cy="33" r="17"/><path d="M50 17v32M34 33h32" strokeWidth="2" opacity=".5"/></g></>,
  mtb: <><path d="M0 58V50c14 0 16-8 28-8 10 0 12 10 24 10s14-18 28-18c10 0 12 6 20 6v18z"/><g fill="none" stroke="currentColor"><circle cx="46" cy="28" r="17" strokeWidth="7" strokeDasharray="5 2.6"/><path d="M46 12v32M30 28h32" strokeWidth="2" opacity=".5"/></g></>,
};

export function FilterDrawing({ name }) {
  return (
    <svg viewBox="0 0 100 58" preserveAspectRatio="xMidYMax slice" fill="currentColor" aria-hidden="true">{DRAWN[name]}</svg>
  );
}

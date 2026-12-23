/*
 * The front's own icons (K1, the final round's comp): 24 by 24, one stroke,
 * round ends. Size and weight are the comp's, given where each is drawn.
 *
 *   <Ic n="search" size={21} w={2.6} />
 */
import React from 'react';

const P = {
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>,
  sliders: <><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2.2" /><circle cx="10" cy="17" r="2.2" /></>,
  map: <><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" /><path d="M9 4v14M15 6v14" /></>,
  list: <path d="M4 7h16M4 12h16M4 17h10" />,
  down: <path d="M6 9l6 6 6-6" />,
  back: <path d="M15 5l-7 7 7 7" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  mark: <path d="M7 4h10v16l-5-4-5 4z" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  pin: <><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  aim: <><circle cx="12" cy="12" r="5.5" /><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" /></>,
  share: <><path d="M12 15V4M8 7.5L12 3.5l4 4" /><path d="M6 11v8.5h12V11" /></>,
  places: <><path d="M6 20V9l6-5 6 5v11M10 20v-5h4v5M9 11h6" /></>,
  trails: <><path d="M7 4h5v8l6 2.5c1.5.7 2 1.8 2 4.5H7z" /><path d="M7 16h13" /></>,
  beaches: <path d="M3 9c3 0 3 2.4 6 2.4S12 9 15 9s3 2.4 6 2.4M3 15c3 0 3 2.4 6 2.4s3-2.4 6-2.4 3 2.4 6 2.4" />,
  lakes: <><circle cx="16.5" cy="7.5" r="2" /><path d="M4 13l5-4 5 4M3 17.5c3 0 3 2 6 2s3-2 6-2 3 2 6 2" /></>,
  mountains: <path d="M3 19l6.5-12 4 7 2-3L21 19z" />,
  cycling: <><circle cx="6" cy="16" r="3.6" /><circle cx="18" cy="16" r="3.6" /><path d="M6 16l4-8h5l3 8M10 8l4 8H6M14 5h2" /></>,
};

export const Ic = React.memo(function Ic({ n, size = 20, w = 2, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {P[n]}
    </svg>
  );
});

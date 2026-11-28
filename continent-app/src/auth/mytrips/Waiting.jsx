import React from 'react';
import { PlusIcon, TicketIcon } from '../../components/Icons.jsx';

/**
 * The waiting parts of an empty My trips tab (K1 reel level, the approved
 * comp of 2026-11-28; reels.md "An empty state"). The tab keeps its whole
 * frame; the hand-made mark shows in its waiting form (a dashed stroke under
 * the question's last word, a dashed route on the map) and a dashed ghost
 * shows the shape of what comes, never an invented trip, place or price.
 * Every ghost is decorative; its one caption line says what will fill it.
 */

/** The question with a dashed terracotta stroke under its last word. */
export function StrokeTitle({ text, as: H = 'h3', className = '', id }) {
  const words = String(text || '').trim().split(' ');
  const last = words.pop();
  return (
    <H className={`mt-wait-h ${className}`.trim()} id={id}>
      {words.length > 0 && `${words.join(' ')} `}
      <span className="mt-wait-u">
        {last}
        <svg viewBox="0 0 100 14" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d="M2 8 C 26 3, 52 12, 98 6" pathLength="1" />
        </svg>
      </span>
    </H>
  );
}

/** Trips: the shape of the hero card (photo block, two lines, four steps). */
export function GhostTrip({ steps = [] }) {
  return (
    <div className="mt-ghost-card" aria-hidden="true">
      <span className="mt-ghost-ph"><TicketIcon size={30} /></span>
      <span className="mt-ghost-l" />
      <span className="mt-ghost-l is-short" />
      <span className="mt-ghost-steps">{steps.map((s) => <span key={s}>{s}</span>)}</span>
    </div>
  );
}

/** Saved: a 2 x 2 grid of empty photo cards. */
export function GhostGrid() {
  return (
    <div className="mt-ghost-grid" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => <span key={i}><PlusIcon size={22} /></span>)}
    </div>
  );
}

/** Your Europe: one year of slivers, the first one open. */
export function GhostSlivers() {
  return (
    <div className="mt-ghost-sliv" aria-hidden="true">
      <span className="is-open"><PlusIcon size={26} /></span>
      {[0, 1, 2, 3].map((i) => <span key={i} />)}
    </div>
  );
}

/** The one caption under a ghost. */
export function GhostCaption({ children }) {
  return <p className="mt-ghost-cap">{children}</p>;
}

/** Trips on the map: three dashed frames joined by the dashed route. */
export function GhostStops() {
  return (
    <div className="atlas-ghosts" aria-hidden="true">
      <svg className="atlas-ghost-route" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
        <path d="M23 46 C 33 52, 42 50, 50 44 S 66 32, 77 45" />
      </svg>
      {[[23, 48, -4], [50, 42, 3], [77, 47, -2]].map(([x, y, r], i) => (
        <span key={i} className="atlas-ghost-pin" style={{ left: `${x}%`, top: `${y}%`, '--tilt': `${r}deg`, '--t': 160 + i * 120 }}>
          <PlusIcon size={20} />
        </span>
      ))}
    </div>
  );
}

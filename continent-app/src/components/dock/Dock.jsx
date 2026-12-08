import React from 'react';
import { Button } from '../ui/index.js';
import { HouseIcon } from '../HouseIcons.jsx';
import '../../styles/89-dock.css';

/**
 * Dock (G12, explore polish; decision.md "Dock semantics"): the style disc,
 * a fixed slot in the bottom-left corner (89-dock.css, .corner-slot; it
 * never moves on its own, G12 round 2). A tap calls onActivate, which opens
 * the Style Studio, the one place a style is edited (Style Studio, G12).
 *
 * It used to grow a card too, for the Trip dock under the category tabs, with
 * a store of which dock was open. The Trip dock was retired in G12 (Explore
 * top): the trip lives in Settings and the band's chips. K1 (reel tabs v2,
 * final pass) removed the card, its rows and that store once nothing
 * rendered them; the disc keeps the same DOM, name and behaviour.
 */
export function Dock({
  glyph, label, title = '', changed = false, className = '', hidden = false, onActivate,
}) {
  if (hidden) return null;
  return (
    <div className={`dock dock--corner corner-slot corner-slot--left ${className}`.trim()}>
      <Button
        variant="quiet"
        className={`dock-trigger dock-trigger--corner corner-btn${changed ? ' is-changed' : ''}`}
        aria-haspopup="dialog"
        aria-label={label}
        title={title || undefined}
        onClick={onActivate}
      >
        <span className="dock-glyph">{glyph}</span>
        <span className="dock-badge"><HouseIcon.next size={14} className="dock-chev" /></span>
        {changed && <span className="dock-dot" />}
      </Button>
    </div>
  );
}

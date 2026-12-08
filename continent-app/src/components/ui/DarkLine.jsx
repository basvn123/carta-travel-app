import React from 'react';
import { haptic } from '../../lib/haptics.js';
import { HouseIcon } from '../HouseIcons.jsx';

/**
 * The dark line (K1, reel tabs v2, checkpoint E, `mytrips-remove-undo.png`):
 * the app's one way to answer a removal or a change, "Lagos removed" and
 * Undo with its back arrow. My trips, the trip page, the day planner and Costs
 * all render it; each screen only places it (its own class), the look is
 * here and in 04-ui.css. It closes itself after UNDO_MS where it is raised;
 * Escape on Undo closes it at once, so the old close cross is not drawn.
 *
 *   text        what just happened
 *   undoLabel   the word on the button ("Undo")
 *   onUndo      takes it back; no onUndo, no button
 *   onClose     ends the line now (Escape)
 *   undoRef     the button, for the callers that move focus to it
 */
export function DarkLine({ text, undoLabel, onUndo = null, onClose = null, undoRef = null, className = '', ...rest }) {
  const onKeyDown = onClose ? (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    onClose();
  } : undefined;
  const undo = () => { onUndo(); haptic('tick'); };
  return (
    <div className={`dark-line${className ? ` ${className}` : ''}`} role="status" onKeyDown={onKeyDown} {...rest}>
      <span className="dark-line-text">{text}</span>
      {onUndo && (
        <button ref={undoRef} type="button" className="dark-line-undo" onClick={undo}>
          <HouseIcon.undo size={16} />
          <span>{undoLabel}</span>
        </button>
      )}
    </div>
  );
}

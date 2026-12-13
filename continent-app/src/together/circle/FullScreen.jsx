import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { useDialogExit } from '../../lib/motion.js';

/**
 * A task as a whole screen over the step (K1, Friends round 5, lane T;
 * owner note 67 k and l: "every sheet that holds a task is a full screen").
 * The Stand's place (StandPlace.jsx) and Stel een plek voor (StepWhere.jsx)
 * use it: a portal on the sand, a modal dialog with the focus kept inside,
 * Escape closes it (unless `skipEscape` says a menu inside takes the key),
 * and it slides away before it unmounts.
 *
 * `children` is a function of `close`, so a close button leaves the same way.
 */
export function FullScreen({ labelId, className = '', onClose, skipEscape = null, initialFocusRef = null, children }) {
  const panelRef = useRef(null);
  const exit = useDialogExit(onClose);
  useFocusTrap(panelRef, exit.close, { skipEscapeWhen: skipEscape, initialFocusRef });
  return createPortal(
    <div ref={panelRef} className={`f5t-full ${className}${exit.leaving ? ' is-leaving' : ''}`.trim()}
      role="dialog" aria-modal="true" aria-labelledby={labelId}>
      {children(exit.close)}
    </div>,
    document.body,
  );
}

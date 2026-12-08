import React, { useRef } from 'react';
import { SheetShell } from '../../browse/SheetShell.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';

/**
 * A menu as a sheet (K1, reel tabs v2, checkpoint E, `mytrips-saved-states.png`):
 * the booking sheet's frame with one row an action, each a 56 px row with
 * its mark on a 40 px disc. It is a real menu: role menu, arrow keys, Home
 * and End walk the rows; Escape and the cross close it (SheetShell).
 *
 * `children` is the rows, or a function of `close` that returns them.
 */
export function MenuSheet({ title, onClose, labelId = 'mte-menu-title', anchorRef = null, note = '', children }) {
  const box = useRef(null);
  const onKeyDown = (e) => {
    const items = [...(box.current?.querySelectorAll('[role="menuitem"]') || [])];
    if (!items.length) return;
    const at = items.indexOf(document.activeElement);
    const next = e.key === 'ArrowDown' ? items[(at + 1) % items.length]
      : e.key === 'ArrowUp' ? items[(at - 1 + items.length) % items.length]
        : e.key === 'Home' ? items[0] : e.key === 'End' ? items[items.length - 1] : null;
    if (next) { e.preventDefault(); next.focus(); }
  };
  return (
    <SheetShell title={title} onClose={onClose} labelId={labelId} width={420} className="mte-menu-sheet" anchorRef={anchorRef}>
      {/* One quiet line about the thing the menu is for (Friends: what joining a trip does not share). */}
      {note && <p className="mte-menu-note">{note}</p>}
      <div className="mte-menu" role="menu" aria-labelledby={labelId} ref={box} onKeyDown={onKeyDown}>
        {typeof children === 'function' ? children(onClose) : children}
      </div>
    </SheetShell>
  );
}

/** One row of a menu sheet. `danger` is Remove: ink, last, never red. */
export function MenuRow({ icon = null, onClick, danger = false, children, ...rest }) {
  return (
    <Pressable role="menuitem" className={`mte-mrow${danger ? ' is-danger' : ''}`} haptic={danger ? 'confirm' : 'tick'} onClick={onClick} {...rest}>
      {icon && <i aria-hidden="true">{icon}</i>}
      <span>{children}</span>
    </Pressable>
  );
}

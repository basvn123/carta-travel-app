import React from 'react';
import * as Icons from '../../components/Icons.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { Pressable } from '../../components/ui/Pressable.jsx';

/**
 * The answers of a question as tiles on the sand (K1 Plan round 2, comp v4
 * final-01 and 02, owner note 80: "every question screen is designed as a
 * screen, not a form on a card"): two columns, the icon on its own square,
 * the word under it; a chosen tile fills terracotta with a cream tick. A
 * `wide` answer spans the row with its icon beside the word ("Nog niets",
 * "Een grotere groep"). The same radio or checkbox semantics and arrow keys
 * as the kit's ChoiceRows; a tap ticks.
 *
 *   options   [{ value, icon (HouseIcons or Icons name), label, sub?, aria?, disabled? }]
 *   value     the chosen values
 *   multi     several may be on (checkbox) or one (radio)
 *   wide      the values that span the row
 *   cols      2 (the default) or 4 (When's modes, small tiles)
 *   end       a node after the last tile, inside the grid (the booking tile)
 */
export function R2Tiles({ label, options, value = [], multi = false, onPick, wide = [], cols = 2, className = '', end = null }) {
  const role = multi ? 'checkbox' : 'radio';
  const firstOn = options.findIndex((o) => value.includes(o.value));
  const onKeyDown = (e) => {
    if (multi) return;
    const keys = ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'];
    if (!keys.includes(e.key)) return;
    const items = [...e.currentTarget.querySelectorAll('[role="radio"]')];
    const i = items.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
    const next = items[(i + step + items.length) % items.length];
    next.focus();
    next.click();
  };
  return (
    // A radio group or group of buttons, not a list (axe listitem: a role on
    // the <ul> takes its list semantics away from the <li>).
    <div
      role={multi ? 'group' : 'radiogroup'}
      aria-label={label}
      className={`r2-tiles${cols === 4 ? ' is-4' : ''}${className ? ` ${className}` : ''}`}
      onKeyDown={onKeyDown}
    >
      {options.map((o, i) => {
        const on = value.includes(o.value);
        const Glyph = o.icon ? (HouseIcon[o.icon] || Icons[o.icon]) : null;
        const isWide = wide.includes(o.value);
        return (
          <div key={o.value} className={isWide ? 'is-wide' : undefined}>
            <Pressable
              haptic="tick"
              role={role}
              aria-checked={on}
              aria-label={o.aria || undefined}
              tabIndex={multi ? 0 : (on || (firstOn < 0 && i === 0) ? 0 : -1)}
              disabled={o.disabled || undefined}
              className={`r2-tile${isWide ? ' is-wide' : ''}`}
              onClick={() => onPick(o.value)}
            >
              {Glyph && <span className="r2-tile-gl" aria-hidden="true"><Glyph size={cols === 4 ? 20 : 24} /></span>}
              <span className="r2-tile-txt">
                <span className="r2-tile-word">{o.label}</span>
                {o.sub && <span className="r2-tile-sub">{o.sub}</span>}
              </span>
              <span className="r2-tile-tick" aria-hidden="true"><HouseIcon.check size={16} /></span>
            </Pressable>
          </div>
        );
      })}
      {end && <div className="is-wide">{end}</div>}
    </div>
  );
}

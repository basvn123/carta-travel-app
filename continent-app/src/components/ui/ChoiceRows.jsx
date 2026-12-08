import React from 'react';
import * as Icons from '../Icons.jsx';
import { HouseIcon } from '../HouseIcons.jsx';
import { haptic } from '../../lib/haptics.js';

/**
 * ChoiceRows (T654): answer rows for a one-question screen, after the
 * Polarsteps "what kind of trip" sheet: full-width rows, the icon, the label
 * and an optional second line, and a round mark (a square one when several
 * may be picked). Selected is the one selected state: the light tint, the
 * selected ink and the brown edge, with the mark filled, so it never rests
 * on colour alone.
 *
 * K1 (reel tabs v2, checkpoint D1): a tap ticks (lib/haptics.js) and sends
 * a ripple from where the finger landed (.ui-crow-ripple, drawn only where
 * the page styles it; reduced motion draws none).
 *
 *   options   [{ value, icon (a HouseIcons.jsx name, else an Icons.jsx name) | null, label, sub?, disabled?,
 *                aria? (the full name when the label shown is a short one; it holds the label) }]
 *             (T860: a disabled row stays in the list, read but not picked)
 *   value     the selected values (an array, one item for a single pick)
 *   multi     several may be on (checkbox semantics) or one (radio)
 *   onPick(v) the tapped value; the caller decides the next selection
 *   end       a node after the last row, inside the list (the booking row)
 *   tiles     the rows may stand as tiles where the page has the room
 */
export function ChoiceRows({ label, options, value = [], multi = false, onPick, className = '', end = null, tiles = false }) {
  const role = multi ? 'checkbox' : 'radio';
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
  const press = (e, v) => {
    // Where the ripple starts: the tap point, or the row's middle from a key.
    const el = e.currentTarget;
    const box = el.getBoundingClientRect();
    const keyed = !e.clientX && !e.clientY;
    el.style.setProperty('--rip-x', `${keyed ? box.width / 2 : e.clientX - box.left}px`);
    el.style.setProperty('--rip-y', `${keyed ? box.height / 2 : e.clientY - box.top}px`);
    el.removeAttribute('data-rip');
    void el.offsetWidth; // restart the ripple when the same row is tapped twice
    el.setAttribute('data-rip', '');
    haptic('tick');
    onPick(v);
  };
  const firstOn = options.findIndex((o) => value.includes(o.value));
  return (
    <div
      role={multi ? 'group' : 'radiogroup'}
      aria-label={label}
      className={`ui-crows${tiles ? ' is-tiles' : ''} ${className}`.trim()}
      onKeyDown={onKeyDown}
    >
      {options.map((o, i) => {
        const on = value.includes(o.value);
        const Glyph = o.icon ? (HouseIcon[o.icon] || Icons[o.icon]) : null;
        // A radio group is one tab stop: the selected row, else the first.
        const tabIndex = multi ? 0 : (on || (firstOn < 0 && i === 0) ? 0 : -1);
        return (
          <button
            key={o.value}
            type="button"
            role={role}
            aria-checked={on}
            aria-label={o.aria || undefined}
            tabIndex={tabIndex}
            disabled={o.disabled || undefined}
            className={`ui-crow${on ? ' is-on' : ''}${o.sub ? ' has-sub' : ''}`}
            onClick={(e) => press(e, o.value)}
          >
            <span className="ui-crow-ripple" aria-hidden="true" />
            <span className={`ui-crow-mark ${multi ? 'is-box' : 'is-dot'}`} aria-hidden="true" />
            {Glyph && <span className="ui-crow-icon" aria-hidden="true"><Glyph size={22} /></span>}
            <span className="ui-crow-text">
              <span className="ui-crow-label">{o.label}</span>
              {o.sub && <span className="ui-crow-sub">{o.sub}</span>}
            </span>
          </button>
        );
      })}
      {end}
    </div>
  );
}

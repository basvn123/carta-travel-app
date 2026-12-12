import React from 'react';
import { Pressable } from '../../components/ui/Pressable.jsx';
import { HouseIcon } from '../../components/HouseIcons.jsx';
import { InfoIcon } from '../../components/Icons.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { radioGroupKeyDown, useRovingRadios } from '../../components/ui/radioGroup.js';

/*
 * The travel style page's controls (K1 round 4, comp v8): tinted tiles,
 * pills and a radio track on the sand, never on white. A chosen one fills
 * terracotta with cream words and a tick, so the state never rests on
 * colour alone. Every target is at least 44 px; the look is
 * styles/79-style-page.css (stp-*).
 */

/** A group of radios with one tab stop and arrow keys (none picked: the
 *  first is the stop). */
export function RadioGroup({ labelledBy, label, className, children }) {
  const ref = React.useRef(null);
  useRovingRadios(ref);
  return (
    <div ref={ref} role="radiogroup" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label}
      className={className} onKeyDown={radioGroupKeyDown}>
      {children}
    </div>
  );
}

/** A picture tile: the icon over its word (or beside it, `row`), the tick
 *  disc in its corner when chosen. `radio` makes it a radio; otherwise a
 *  toggle (aria-pressed). */
export function Tile({ on, Icon, label, sub = null, onClick, radio = false, disabled = false, tag = null, row = false }) {
  const a11y = radio ? { role: 'radio', 'aria-checked': on } : { 'aria-pressed': on };
  return (
    <Pressable
      className={`stp-tile${row ? ' is-row' : ''}${on ? ' is-on' : ''}`}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
      haptic={disabled ? null : 'tick'}
      {...a11y}
    >
      {Icon && <span className="stp-tile-ic" aria-hidden="true"><Icon size={row ? 22 : 26} /></span>}
      <span className="stp-tile-text">
        <span className="stp-tile-label">{label}</span>
        {sub && <span className="stp-tile-sub">{sub}</span>}
      </span>
      {tag && <span className="stp-tile-tag">{tag}</span>}
      <span className="stp-tick" aria-hidden="true"><HouseIcon.check size={14} /></span>
    </Pressable>
  );
}

/** A pill: a word with an optional icon; a check before the word when on. */
export function Chip({ on, label, Icon = null, onClick, radio = false, disabled = false }) {
  const a11y = radio ? { role: 'radio', 'aria-checked': on } : { 'aria-pressed': on };
  return (
    <Pressable
      className={`stp-chip${on ? ' is-on' : ''}`}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
      haptic={disabled ? null : 'tick'}
      {...a11y}
    >
      {on ? <HouseIcon.check size={16} className="stp-chip-ic" /> : Icon && <Icon size={16} className="stp-chip-ic" />}
      <span>{label}</span>
    </Pressable>
  );
}

/** Two to four exclusive answers on a sand track (Ja and Nee, Rustig,
 *  Beide and Levendig). Unlike the kit's Segmented it holds no answer as
 *  well: then the first item is the tab stop. */
export function Track({ label, labelledBy, options, value, onChange, small = false }) {
  return (
    <RadioGroup label={label} labelledBy={labelledBy} className={`stp-track${small ? ' is-small' : ''}${options.length > 3 ? ' is-many' : ''}`}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} role="radio" aria-checked={on} className={`stp-track-item${on ? ' is-on' : ''}`}
            haptic="tick" onClick={() => { if (!on) onChange(o.value); }}>
            {o.label}
          </Pressable>
        );
      })}
    </RadioGroup>
  );
}

/**
 * A section's heading on the page: the words, an optional quiet note on
 * the right ("max 3", "per persoon, per reis") and an optional info disc
 * that opens the "why we ask" line under it.
 */
export function Head({ id, children, aside = null, why = null, level = 3 }) {
  const { t } = useI18n();
  const [open, setOpen] = React.useState(false);
  const H = `h${level}`;
  return (
    <>
      <div className="stp-head">
        <H className="stp-h" id={id}>{children}</H>
        {aside && <span className="stp-head-aside">{aside}</span>}
        {why && (
          <Pressable className="stp-info" aria-expanded={open} aria-controls={`${id}-why`}
            aria-label={t('studio.whyAsk')} onClick={() => setOpen(!open)}>
            <InfoIcon size={20} />
          </Pressable>
        )}
      </div>
      {why && open && <p className="stp-why" id={`${id}-why`}>{why}</p>}
    </>
  );
}

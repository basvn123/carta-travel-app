import React, { useId, useRef } from 'react';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { radioGroupKeyDown, useRovingRadios } from '../../../components/ui/radioGroup.js';
import { useI18n } from '../../../i18n/index.jsx';
import { Ico } from './SheetIcons.jsx';

/*
 * The style sheet's controls (K1, final round, the approved comp): clay
 * tiles whose picture half lights up and whose word goes terracotta when
 * chosen, a sand track, radio rows, switches and steps. Every target is at
 * least 44 px. styles/99-explore-styles.css.
 */

/** One question: its words, an optional quiet note, its answers. */
export function Sec({ title, aside = null, full = false, id, children }) {
  return (
    <section className={`xs2-sec${full ? ' is-full' : ''}`}>
      <div className="xs2-sec-h"><h3 id={id}>{title}</h3>{aside && <small>{aside}</small>}</div>
      {children}
    </section>
  );
}

/** A group of radios with one tab stop and arrow keys. */
export function Radios({ labelledBy, label, className, children }) {
  const ref = useRef(null);
  useRovingRadios(ref);
  return (
    <div ref={ref} role="radiogroup" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label} className={className} onKeyDown={radioGroupKeyDown}>
      {children}
    </div>
  );
}

/** Clay tiles. items: [{ id, src, label, note, off }]; `multi` makes them toggles. */
export function ClayTiles({ items, value, onPick, labelledBy, cols = '', multi = false }) {
  const tiles = items.map((o) => {
    const on = multi ? value.includes(o.id) : value === o.id;
    const a11y = multi ? { 'aria-pressed': on } : { role: 'radio', 'aria-checked': on };
    return (
      <Pressable key={o.id} className={`xs2-ct${o.off ? ' is-nil' : ''}`} haptic="tick" onClick={() => { if (multi || !on) onPick(o.id); }} {...a11y}>
        <img src={o.src} alt="" decoding="async" draggable="false" />
        <span className="xs2-ct-w">{o.label}</span>
        {o.note != null && <em>{o.note}</em>}
      </Pressable>
    );
  });
  const cls = `xs2-clay${cols ? ` ${cols}` : ''}`;
  return multi ? <div role="group" aria-labelledby={labelledBy} className={cls}>{tiles}</div>
    : <Radios labelledBy={labelledBy} className={cls}>{tiles}</Radios>;
}

/** Two to four answers on a sand track. options: [{ value, label, note, off }]. */
export function Track({ options, value, onChange, label, labelledBy, className = '' }) {
  return (
    <Radios label={label} labelledBy={labelledBy} className={`xs2-track${className ? ` ${className}` : ''}`}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} role="radio" aria-checked={on} className={o.off ? 'is-nil' : undefined} haptic="tick" onClick={() => { if (!on) onChange(o.value); }}>
            <span>{o.label}</span>
            {o.note != null && <em>{o.note}</em>}
          </Pressable>
        );
      })}
    </Radios>
  );
}

/** Full-width radio rows. options: [{ value, label }]. */
export function RadioRows({ options, value, onChange, labelledBy }) {
  return (
    <Radios labelledBy={labelledBy} className="xs2-list">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} role="radio" aria-checked={on} haptic="tick" onClick={() => { if (!on) onChange(o.value); }}>
            <span>{o.label}</span><i aria-hidden="true" />
          </Pressable>
        );
      })}
    </Radios>
  );
}

export function SwitchRow({ on, label, onChange }) {
  return (
    <Pressable className="xs2-switch" role="switch" aria-checked={on} haptic="tick" onClick={() => onChange(!on)}>
      <span>{label}</span><i aria-hidden="true" />
    </Pressable>
  );
}

/** Several answers, each with its line icon or as words alone. */
export function ManyPicks({ options, picked, onToggle, max = Infinity, labelledBy }) {
  const full = picked.length >= max;
  return (
    <div role="group" aria-labelledby={labelledBy} className={`xs2-many${options[0]?.icon ? '' : ' is-words'}`}>
      {options.map((o) => {
        const on = picked.includes(o.value);
        const off = full && !on;
        return (
          <Pressable key={o.value} aria-pressed={on} aria-disabled={off || undefined} className={off ? 'is-nil' : undefined}
            haptic={off ? null : 'tick'} onClick={off ? undefined : () => onToggle(o.value)}>
            {o.icon && <Ico k={o.icon} size={21} w={2} />}
            <span>{o.label}</span>
          </Pressable>
        );
      })}
    </div>
  );
}

/** One count: icon, word, minus, the number, plus. A count can be part of a
 *  whole after a week turned into a day (0.4 dinners); a step lands on the
 *  next whole number that way. */
export function StepRow({ icon, label, note = null, value, min = 0, max, onChange }) {
  const { t, lang } = useI18n();
  const id = useId();
  const down = value > min;
  const up = value < max;
  const text = Number.isInteger(value) ? String(value) : value.toLocaleString(lang, { maximumFractionDigits: 1 });
  return (
    <div className="xs2-step" role="group" aria-labelledby={id}>
      <Ico k={icon} size={23} w={2} />
      <span className="xs2-step-w"><b id={id}>{label}</b>{note && <small>{note}</small>}</span>
      <Pressable aria-label={t('lifestyle.decrease', { label })} aria-disabled={!down || undefined} haptic={down ? 'tick' : null}
        onClick={down ? () => onChange(Math.max(min, Math.ceil(value) - 1)) : undefined}><Ico k="minus" size={19} w={2.8} /></Pressable>
      <output aria-live="polite">{text}</output>
      <Pressable aria-label={t('lifestyle.increase', { label })} aria-disabled={!up || undefined} haptic={up ? 'tick' : null}
        onClick={up ? () => onChange(Math.min(max, Math.floor(value) + 1)) : undefined}><Ico k="plus" size={19} w={2.8} /></Pressable>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { useFitText } from './fitText.js';
import '../../../styles/96-plan-r1-top.css';

/** A big word on the ticket, shrunk to fit its half when it is long. */
function Big({ text, className = '', children = null }) {
  const ref = useRef(null);
  useFitText(ref, text);
  return <span ref={ref} className={`ptk-big ${className}`}>{text}{children}</span>;
}

/** A part of the ticket: a button when it does something, else the same words. */
const Part = React.forwardRef(function Part({ onClick, className, children, ...rest }, ref) {
  if (!onClick) return <span ref={ref} className={className}>{children}</span>;
  return <Pressable ref={ref} className={className} haptic="tick" onClick={onClick} {...rest}>{children}</Pressable>;
});

/**
 * The ticket (K1, Plan round 1, comp v5, owner notes 73 to 76): the start of
 * a plan as one boarding pass. Van and Naar large with a dotted arc between
 * them, the Stijl row with the style's own cover, and "Plan met Viantra" as
 * its stub. It is the Plan flow's own state: Plan home shows it empty
 * (Naar asks "Waar?"), the flow's Tell step (lane F) shows it filling as
 * the words are read. Wanneer stays a question in the flow (note 74).
 *
 *   from, fromCountry      the departure; no `from` shows "Kies" in terracotta;
 *                          a country start passes no fromCountry (home/fromLabel.js)
 *   to, toCountry          the place; no `to` shows only "Waar?" with a caret
 *   styleName, styleCover  the active style's name and a cover node; no
 *                          styleName hides the row
 *   onFrom, onTo, onStyle  taps; a part without one is words, not a button
 *   onGo, goLabel          the stub; no onGo, no stub
 *   styleRef               the Stijl row (focus comes back to it)
 *   styleOpen              the style stack is open (aria-expanded on the row)
 */
export function Ticket({
  from = '', fromCountry = '', to = '', toCountry = '',
  styleName = null, styleCover = null,
  onFrom = null, onTo = null, onStyle = null, onGo = null, goLabel = '',
  styleRef = null, styleOpen = false, className = '',
}) {
  const { t } = useI18n();
  // A place said or picked pops in once (reduced motion: 96-plan-r1-top.css).
  const [popped, setPopped] = useState(false);
  const had = useRef(Boolean(to));
  useEffect(() => {
    if (to && !had.current) setPopped(true);
    had.current = Boolean(to);
  }, [to]);
  return (
    <div className={`ptk${className ? ` ${className}` : ''}`}>
      <div className="ptk-route">
        <Part className="ptk-cell ptk-from" onClick={onFrom} data-tk="from">
          <span className="ptk-k"><HouseIcon.pin size={14} />{t('pf.tk.from')}</span>
          <Big text={from || t('pf.tk.pick')} className={from ? '' : 'is-open'} />
          {fromCountry && <span className="ptk-sub">{fromCountry}</span>}
        </Part>
        <svg className="ptk-arc" viewBox="0 0 64 44" aria-hidden="true" focusable="false">
          <path className="ptk-arc-path" d="M4 38 C 18 4, 46 4, 60 38" />
          <circle className="ptk-arc-from" cx="4" cy="38" r="4" />
          <circle className="ptk-arc-to" cx="60" cy="38" r="4" />
        </svg>
        <Part className="ptk-cell ptk-to" onClick={onTo} data-tk="to">
          <span className="ptk-k">{t('pf.tk.to')}</span>
          {to
            ? <Big text={to} className={popped ? 'is-pop' : ''} />
            : <Big text={t('pf.tk.where')} className="is-open"><span className="ptk-caret" aria-hidden="true" /></Big>}
          {/* Round 1b (note 77 b): an empty Naar says only "Waar?"; a tap
              lands on the flow's first question. */}
          {to && toCountry && <span className="ptk-sub">{toCountry}</span>}
        </Part>
      </div>
      {styleName != null && (
        <Part ref={styleRef} className="ptk-style" onClick={onStyle} data-tk="style"
          aria-haspopup={onStyle ? 'dialog' : undefined} aria-expanded={onStyle ? styleOpen : undefined}>
          <span className="ptk-cover" aria-hidden="true">{styleCover}</span>
          <span className="ptk-style-txt">
            <span className="ptk-k">{t('pf.tk.style')}</span>
            {' '}
            <span className="ptk-v">{styleName}</span>
          </span>
          {onStyle && <HouseIcon.next size={20} className="ptk-chev" />}
        </Part>
      )}
      {onGo && (
        <Pressable className="ptk-go" haptic="tick" onClick={onGo} data-tk="go">
          <span className="ptk-go-txt">{goLabel || t('pf.go')}</span>
          <span className="ptk-go-disc" aria-hidden="true"><HouseIcon.arrow size={22} /></span>
        </Pressable>
      )}
    </div>
  );
}

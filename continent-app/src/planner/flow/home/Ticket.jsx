import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../../i18n/index.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { StyleCover } from '../../../browse/styles/StyleCover.jsx';
import { RouteArc } from '../ticket/FlowTicket.jsx';
import { useFitText } from './fitText.js';
import '../../../styles/99-polish-p.css';

/** A big word on the ticket, shrunk to fit its room when it is long. */
function Big({ text, className = 'ptk-big', min = 16 }) {
  const ref = useRef(null);
  useFitText(ref, text, min);
  return <span ref={ref} className={className}>{text}</span>;
}

/** A part of the ticket: a button when it does something, else the same words. */
const Part = React.forwardRef(function Part({ onClick, className, children, ...rest }, ref) {
  if (!onClick) return <span ref={ref} className={className}>{children}</span>;
  return <Pressable ref={ref} className={className} haptic="tick" onClick={onClick} {...rest}>{children}</Pressable>;
});

/**
 * The ticket (K1, Plan round 1; the all-tabs polish round, owner note 87 b
 * and "the stijl button is AI feel", comp final-00): the start of a plan as
 * one boarding pass. Row 1: Van, a dotted arc, Naar. Row 2 is the travel
 * style itself, a field like the other two: the row is filled with the
 * style's own cover, its backdrop colour as the ground and its objects
 * melting into it at the right, and a chevron says it opens. Then the stub
 * "Plan met Viantra". Plan home shows it empty (Naar asks "Waar?"), the
 * flow's Tell step shows it filling as the words are read, without a stub.
 *
 *   from, fromCountry      the departure; no `from` shows "Kies" in terracotta;
 *                          a country start passes no fromCountry (home/fromLabel.js)
 *   to, toCountry          the place; no `to` shows only "Waar?"
 *   styleName              the active style's name; '' asks "Kies je
 *                          reisstijl"; null hides the row
 *   styleKind              its cover: solo, couple, family, friends or group
 *                          (StyleCover's coverOf)
 *   onFrom, onTo, onStyle  taps; a part without one is words, not a button
 *   onGo, goLabel          the stub; no onGo, no stub
 *   styleRef               the Stijl row (focus comes back to it)
 *   styleOpen              the style stack is open (aria-expanded on the row)
 */
export function Ticket({
  from = '', fromCountry = '', to = '', toCountry = '',
  styleName = null, styleKind = 'solo',
  onFrom = null, onTo = null, onStyle = null, onGo = null, goLabel = '',
  styleRef = null, styleOpen = false, className = '',
}) {
  const { t } = useI18n();
  // A place said or picked pops in once (reduced motion: 99-polish-p.css).
  const [popped, setPopped] = useState(false);
  const had = useRef(Boolean(to));
  useEffect(() => {
    if (to && !had.current) setPopped(true);
    had.current = Boolean(to);
  }, [to]);
  // On Plan home the row holds one word a side; the country is said, not drawn.
  const country = onGo ? 'sr-only' : 'ptk-sub';
  return (
    <div className={`ptk${className ? ` ${className}` : ''}`}>
      <div className="ptk-route">
        <Part className="ptk-cell ptk-from" onClick={onFrom} data-tk="from">
          <span className="ptk-k">{t('pf.tk.from')}</span>
          <Big text={from || t('pf.tk.pick')} className={`ptk-big${from ? '' : ' is-open'}`} />
          {fromCountry && <span className={country}>{fromCountry}</span>}
        </Part>
        <RouteArc className="ptk-arc" />
        <Part className="ptk-cell ptk-to" onClick={onTo} data-tk="to">
          <span className="ptk-k">{t('pf.tk.to')}</span>
          {/* Round 1b (note 77 b): an empty Naar says only "Waar?"; a tap
              lands on the flow's first question. */}
          <Big text={to || t('pf.tk.where')} className={`ptk-big${!to ? ' is-open' : popped ? ' is-pop' : ''}`} />
          {to && toCountry && <span className={country}>{toCountry}</span>}
        </Part>
      </div>
      {styleName != null && (
        <Part ref={styleRef} className={`ptk-style is-${styleKind}`} onClick={onStyle} data-tk="style"
          aria-haspopup={onStyle ? 'dialog' : undefined} aria-expanded={onStyle ? styleOpen : undefined}>
          <span className="ptk-cover" aria-hidden="true"><StyleCover kind={styleKind} /></span>
          <span className="ptk-style-txt">
            <span className="ptk-k">{t('pf.tk.style')}</span>
            {' '}
            <Big text={styleName || t('pf.tk.stylePick')} className="ptk-v" min={15} />
          </span>
          {onStyle && <HouseIcon.next size={22} className="ptk-chev" />}
        </Part>
      )}
      {onGo && (
        <Pressable className="ptk-go" haptic="tick" onClick={onGo} data-tk="go">
          <span className="ptk-go-txt">{goLabel || t('pf.go')}</span>
          <span className="ptk-go-disc" aria-hidden="true"><HouseIcon.arrow size={20} /></span>
        </Pressable>
      )}
    </div>
  );
}

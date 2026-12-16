import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../../i18n/index.jsx';
import { HouseIcon } from '../../../components/HouseIcons.jsx';
import { Pressable } from '../../../components/ui/Pressable.jsx';
import { StyleCover } from '../../../browse/styles/StyleCover.jsx';
import { styleName } from '../../../browse/styles/styleBits.jsx';
import { openStudio } from '../../../browse/styles/studioDoors.js';
import { MAX_STYLES } from '../../../lib/travelStyles.js';
import { prefersReducedMotion } from '../../../lib/motion.js';
import { haptic } from '../../../lib/haptics.js';
import { useFocusTrap } from '../../../hooks/useFocusTrap.js';
import { fanPlace } from './fanPlace.js';
import '../../../styles/96-plan-r1-top.css';

// Everyone the style travels with, babies too: the card says how many.
const people = (s) => (s.who?.adults || 1) + (s.who?.kids || 0) + (s.who?.babies || 0);

// How long the cards take to fly back into the ticket (--dur-4).
const CLOSE_MS = 480;

/**
 * The style fan (K1, Plan round 1, comp v5, owner note 73 c "iets als zo
 * pop-up"): a tap on the ticket's Stijl row and the traveller's styles
 * spring out of it as a fan of cards with their own covers, over a dimmed,
 * blurred page. A tap on a card makes that style the one in use (the same
 * `ts.switchTo` the Studio's cards call) and the fan flies back into the
 * ticket; the last card opens the Studio on a new style (as its "+ Nieuw"),
 * the pill opens the Studio's overview (`openStudio`). Escape, the dimmed
 * page or a pick close it, and focus goes back to the Stijl row.
 * Reduced motion: the fan stands open at once and closes at once.
 *
 *   ts        the travel styles hook (useSettings().travelStyles)
 *   anchor    ref to the Stijl row: where the cards come from
 *   onClose() the fan is gone
 */
export function StyleFan({ ts, anchor, onClose }) {
  const { t } = useI18n();
  const panelRef = useRef(null);
  const rowRef = useRef(null);
  const [out, setOut] = useState(false);
  const [place, setPlace] = useState(null);
  const closing = useRef(false);
  const list = ts?.list || [];
  const canAdd = list.length < MAX_STYLES;

  const close = (then = null) => {
    if (closing.current) return;
    closing.current = true;
    setOut(false);
    const done = () => { onClose(); then?.(); };
    if (prefersReducedMotion()) done(); else setTimeout(done, CLOSE_MS);
  };
  useFocusTrap(panelRef, () => { haptic('tick'); close(); });

  // Where the cards stand: over the ticket, above the Stijl row they come
  // from; each card starts at the row's cover (--fx, --fy) and springs out.
  useLayoutEffect(() => {
    const a = anchor?.current?.getBoundingClientRect();
    const vh = window.innerHeight;
    const p = fanPlace(a ? { top: a.top, left: a.left } : null, vh);
    setPlace(p);
  }, [anchor]);
  useLayoutEffect(() => {
    if (!place || !rowRef.current) return undefined;
    const a = anchor?.current?.querySelector('.ptk-cover')?.getBoundingClientRect();
    for (const card of rowRef.current.querySelectorAll('.psf-card')) {
      const r = card.getBoundingClientRect();
      const fx = a ? a.left + a.width / 2 - (r.left + r.width / 2) : 0;
      const fy = a ? a.top + a.height / 2 - (r.top + r.height / 2) : 0;
      card.style.setProperty('--fx', `${Math.round(fx)}px`);
      card.style.setProperty('--fy', `${Math.round(fy)}px`);
    }
    // The cards on screen in the middle, the one in use in view.
    const on = rowRef.current.querySelector('.psf-card.is-on');
    if (on && rowRef.current.scrollWidth > rowRef.current.clientWidth) on.scrollIntoView({ inline: 'center', block: 'nearest' });
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOut(true)));
    return () => cancelAnimationFrame(id);
  }, [place, anchor]);

  const n = list.length + (canAdd ? 1 : 0);
  const mid = (n - 1) / 2;
  const cardStyle = (i) => ({ '--t': i - mid, '--i': i });
  return createPortal(
    <div className={`psf${out ? ' is-out' : ''}`} ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="psf-title"
      style={place ? { '--psf-top': `${place.top}px`, '--psf-pill': `${place.pill}px` } : undefined}>
      <Pressable className="psf-dim" tabIndex={-1} aria-label={t('pf.fan.close')} haptic="tick" onClick={() => close()} />
      <h2 className="sr-only" id="psf-title">{t('pf.fan.title')}</h2>
      <div className="psf-row" ref={rowRef}>
        {list.map((s, i) => {
          const on = s.id === ts.activeId;
          return (
            <Pressable key={s.id} className={`psf-card${on ? ' is-on' : ''}`} style={cardStyle(i)} aria-pressed={on}
              haptic={on ? 'tick' : 'confirm'}
              onClick={() => { if (!on) ts.switchTo(s.id); close(); }}>
              <span className="psf-art"><StyleCover style={s} tone={s.tone} /></span>
              <span className="psf-name">{styleName(t, s)}</span>
              <span className="psf-who">{people(s) === 1 ? t('pf.fan.one') : t('pf.fan.many', { n: people(s) })}</span>
              {on && <span className="psf-tick" aria-hidden="true"><HouseIcon.check size={16} /></span>}
            </Pressable>
          );
        })}
        {canAdd && (
          <Pressable className="psf-card is-new" style={cardStyle(list.length)} haptic="tick"
            onClick={() => close(() => ts.setOpen({ view: 'create' }))}>
            <span className="psf-plus" aria-hidden="true"><HouseIcon.plus size={28} /></span>
            <span className="psf-name">{t('pf.fan.new')}</span>
          </Pressable>
        )}
      </div>
      <Pressable className="psf-studio" haptic="tick" onClick={() => close(() => openStudio(ts))}>
        {t('pf.fan.studio')}
        <HouseIcon.arrow size={18} />
      </Pressable>
    </div>,
    document.body,
  );
}
